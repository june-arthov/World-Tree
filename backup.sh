#!/bin/bash
# World-Tree OS backup: room scenes + dashboard data + .env. Keeps last 7.
set -e
BASE=/root/dashboard_v3
DEST=$BASE/game-workspace/backups
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p "$DEST"
tar -czf "$DEST/wt-backup-$STAMP.tar.gz" \
  -C "$BASE" game-workspace/rooms data .env 2>/dev/null || \
tar -czf "$DEST/wt-backup-$STAMP.tar.gz" -C "$BASE" game-workspace/rooms data
# prune: keep newest 7 tarballs
ls -1t "$DEST"/wt-backup-*.tar.gz 2>/dev/null | tail -n +8 | xargs -r rm -f
echo "backup done: wt-backup-$STAMP.tar.gz"
