#!/usr/bin/env bash
# web-rebuild-poll.sh — run by web-rebuild-poll.timer (systemd, every 90s).
# Debounce: clears the flag before building, so a commit landing mid-build
# just re-sets it for the next tick instead of racing this run.
set -euo pipefail
FLAG=/root/dashboard_v3/web/.rebuild-pending
if [ -f "$FLAG" ]; then
  rm -f "$FLAG"
  exec /root/dashboard_v3/web/rebuild-web.sh
fi
