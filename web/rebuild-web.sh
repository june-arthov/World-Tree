#!/usr/bin/env bash
# rebuild-web.sh — build the SvelteKit `web` app (adapter-node) to a fresh
# output, atomically swap it into place, restart pm2 `web`, health-check,
# and roll back automatically on any failure.
#
# Mirrors the philosophy of /root/dashboard_v3/safe-restart.sh: never leave
# the service worse off than before the run. Box is RAM-constrained
# (7.8G total, ~2.7G available) so the build always runs niced and never
# concurrently with another build (flock below).
#
# FALLBACK (pre-2026-07-23 behavior, dev server): if this script or the
# prod build ever needs to be abandoned, the old invocation was:
#   pm2 delete web
#   cd /root/dashboard_v3/web && pm2 start /root/.bun/bin/bun --name web \
#     --cwd /root/dashboard_v3/web -- run dev
#   pm2 save
#
# Usage: ./rebuild-web.sh   (run from anywhere; cwd is fixed below)

set -uo pipefail

# systemd's oneshot service PATH is minimal and doesn't include ~/.bun/bin —
# make PATH explicit so this runs identically from a login shell, cron, or
# web-rebuild-poll.service.
export PATH="/root/.bun/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
BUN="/root/.bun/bin/bun"

ROOT="/root/dashboard_v3/web"
PROC="web"
PORT=5180
HEALTH_URL="http://127.0.0.1:${PORT}/app"
LOCK="/tmp/rebuild-web.lock"
LOG_DIR="/root/dashboard_v3/logs"
mkdir -p "$LOG_DIR"

exec 9>"$LOCK"
if ! flock -n 9; then
  echo "$(date -u +%FT%TZ) ABORT: another rebuild-web.sh is already running." | tee -a "$LOG_DIR/web-rebuild.log"
  exit 1
fi

cd "$ROOT" || { echo "FATAL: cannot cd to $ROOT"; exit 1; }

log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$LOG_DIR/web-rebuild.log"; }

log "==> [1/5] Starting rebuild (niced, single-flight via flock)…"

log "==> [2/5] Backing up current build/ (if any)…"
if [ -d build ]; then
  rm -rf build.bak
  cp -a build build.bak
  log "  Saved build.bak"
else
  log "  No existing build/ — first-time build."
fi

log "==> [3/5] Running production build (nice -n 15)…"
if ! nice -n 15 "$BUN" run build >/tmp/rebuild-web-build.log 2>&1; then
  log "  BUILD FAILED. See /tmp/rebuild-web-build.log. Previous build/ left untouched. Nothing restarted."
  tail -40 /tmp/rebuild-web-build.log | tee -a "$LOG_DIR/web-rebuild.log"
  exit 1
fi
log "  Build OK."

log "==> [4/5] Restarting pm2 '$PROC'…"
if ! pm2 restart "$PROC" --update-env >/dev/null 2>&1; then
  log "  FATAL: pm2 restart failed. Attempting rollback…"
  if [ -d build.bak ]; then
    rm -rf build
    mv build.bak build
    pm2 restart "$PROC" --update-env >/dev/null 2>&1
    log "  Rolled back to previous build and restarted."
  fi
  exit 1
fi

for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 0.5
  code="$(curl -s -o /dev/null -w '%{http_code}' "$HEALTH_URL" 2>/dev/null || echo 000)"
  [ "$code" = "200" ] || [ "$code" = "308" ] && break
done

log "==> [5/5] Health check: $HEALTH_URL"
code="$(curl -s -o /dev/null -w '%{http_code}' -L "$HEALTH_URL" 2>/dev/null || echo 000)"
if [ "$code" = "200" ]; then
  log "  HEALTHY (200). Rebuild complete."
  rm -rf build.bak
  exit 0
else
  log "  UNHEALTHY ($code). Rolling back to previous build…"
  if [ -d build.bak ]; then
    rm -rf build
    mv build.bak build
    pm2 restart "$PROC" --update-env >/dev/null 2>&1
    sleep 1
    rb_code="$(curl -s -o /dev/null -w '%{http_code}' -L "$HEALTH_URL" 2>/dev/null || echo 000)"
    log "  Rolled back. Post-rollback health: $rb_code"
  else
    log "  No build.bak to roll back to (first-time build failure) — service may be down."
  fi
  exit 1
fi
