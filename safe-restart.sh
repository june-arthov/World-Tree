#!/usr/bin/env bash
# safe-restart.sh — syntax-gate every server JS, git-snapshot, restart pm2 dashboard,
# health-check, and tell you how to revert if health != 200.
# MANDATED by CLAUDE.md for ALL server-code (server/**, server.js) changes.
# Run from repo root:  cd /root/dashboard_v3 && ./safe-restart.sh

set -uo pipefail

ROOT="/root/dashboard_v3"
PROC="dashboard"
HEALTH_URL="http://127.0.0.1:3000/api/health"

cd "$ROOT" || { echo "FATAL: cannot cd to $ROOT"; exit 1; }

echo "==> [1/4] Syntax-gating server JS (node --check)…"
FAIL=0
while IFS= read -r f; do
  if ! node --check "$f" 2>/tmp/safe-restart-syntax.err; then
    echo "  SYNTAX FAIL: $f"
    cat /tmp/safe-restart-syntax.err
    FAIL=1
  fi
done < <(find server -name '*.js' 2>/dev/null; [ -f server.js ] && echo server.js)

if [ "$FAIL" -ne 0 ]; then
  echo "ABORT: syntax errors above. Nothing restarted, server untouched."
  exit 1
fi
echo "  All server JS parsed clean."

echo "==> [2/4] Git snapshot reference (so any breakage is one revert away)…"
LAST_GOOD="$(git rev-parse --short HEAD 2>/dev/null || echo UNKNOWN)"
echo "  Last commit (revert target): $LAST_GOOD"
if ! git diff --quiet 2>/dev/null || ! git diff --cached --quiet 2>/dev/null; then
  # 3-person repo: do NOT auto-commit others' WIP. Save a recoverable, non-destructive
  # stash snapshot of the current tree (kept in the working tree, not popped).
  SNAP="$(git stash create 2>/dev/null || true)"
  if [ -n "$SNAP" ]; then
    echo "  Uncommitted changes present — saved recoverable snapshot $SNAP"
    echo "    (recover with:  git stash apply $SNAP )"
  else
    echo "  Uncommitted changes present but snapshot unavailable — note this before reverting."
  fi
else
  echo "  Working tree clean."
fi

echo "==> [3/4] Restarting pm2 process '$PROC'…"
pm2 restart "$PROC" --update-env >/dev/null 2>&1 || { echo "FATAL: pm2 restart failed"; exit 1; }
# keep the prod server ABOVE the headless-capture agents (hermes/percy chromium) so a capture
# spike can't starve the event loop (cornerstones 🔴 root cause). Root may set negative nice.
renice -n -5 -p "$(pm2 pid "$PROC" 2>/dev/null | tail -1)" >/dev/null 2>&1 || true
# give it a moment to bind :3000
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 0.5
  code="$(curl -s -o /dev/null -w '%{http_code}' "$HEALTH_URL" 2>/dev/null || echo 000)"
  [ "$code" = "200" ] && break
done

echo "==> [4/4] Health check: $HEALTH_URL"
code="$(curl -s -o /dev/null -w '%{http_code}' "$HEALTH_URL" 2>/dev/null || echo 000)"
if [ "$code" = "200" ]; then
  echo "  HEALTHY (200). Restart complete."
  exit 0
else
  echo "  UNHEALTHY ($code). Server may be broken."
  echo "  ── REVERT ──────────────────────────────────────────────"
  echo "  pm2 logs $PROC --lines 40        # see the crash"
  echo "  git reset --hard $LAST_GOOD      # roll back to last good"
  echo "  pm2 restart $PROC --update-env   # restart on good code"
  echo "  ────────────────────────────────────────────────────────"
  exit 1
fi
