#!/usr/bin/env bash
# percy-patrol-cron.sh — nightly visual-CI wrapper for Percy's field patrol (collab upgrade #4).
# Runs the patrol, logs the outcome to the shared /api/rnd feed, and prunes old capture dirs so the
# repo doesn't bloat. Vision verdicts land only when an AI key has credit (Anthropic → Kimi fallback);
# the screenshots + report.md are captured regardless, so regressions are always visible.
#
# Install (idempotent):  crontab -l 2>/dev/null | grep -q percy-patrol-cron || \
#   (crontab -l 2>/dev/null; echo '17 4 * * * /root/dashboard_v3/tools/percy-patrol-cron.sh >> /root/dashboard_v3/game-workspace/percy/patrol-cron.log 2>&1') | crontab -
# Remove:  crontab -l | grep -v percy-patrol-cron | crontab -
set -u
cd /root/dashboard_v3 || exit 1
STAMP=$(date -u +%FT%H-%M-%S)
echo "== percy patrol $STAMP =="

# health gate — don't patrol a dead server
if ! curl -sf -o /dev/null http://127.0.0.1:3000/api/health; then
  echo "server unhealthy — skipping patrol"; exit 0
fi

node tools/percy-field-patrol.mjs
RC=$?

# keep only the newest 14 patrol dirs
DIR=game-workspace/percy/field-patrol
if [ -d "$DIR" ]; then
  ls -1dt "$DIR"/*/ 2>/dev/null | tail -n +15 | xargs -r rm -rf
fi

# log the run to the shared crew feed (best-effort)
curl -s -X POST http://127.0.0.1:3000/api/rnd/log -H 'content-type: application/json' \
  -d "{\"agent\":\"percy\",\"area\":\"dreamfield\",\"kind\":\"log\",\"what\":\"nightly patrol $STAMP (rc=$RC) — shots+report in $DIR\"}" >/dev/null 2>&1

echo "== done rc=$RC =="
