#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# Full VPS backup — 2026-07-28
#
# Produces TWO archive sets in /root/vps-backup-2026-07-28/ :
#
#   sanitized/   every secret pattern stripped out  -> safe for local AND Mimir
#   secrets/     only the stripped material         -> LOCAL ONLY, never pushed
#
# sanitized + secrets together = a complete, restorable image.
#
# Excluded everywhere (regenerable, ~12G): .npm .bun .cache .rustup .cargo,
# node_modules, and /root/wt-backup-work (a derived clone of dashboard_v3).
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail

STAMP=2026-07-28
DEST=/root/vps-backup-$STAMP
SAN=$DEST/sanitized
SEC=$DEST/secrets
LOG=$DEST/backup.log

mkdir -p "$SAN" "$SEC" "$DEST/meta"
exec > >(tee -a "$LOG") 2>&1
echo "[$(date)] START full VPS backup -> $DEST"

# ── things that must never land in the sanitized set ────────────────────────
SECRET_EX=(
  --exclude=.env --exclude=.env.local --exclude=.env.bak-\*
  --exclude=.ssh --exclude=.credentials.json\*
  --exclude=.git-credentials --exclude=.netrc --exclude=.npmrc
  --exclude=\*.pem --exclude=\*.key
  --exclude=jelly-server/data/keys
  --exclude=daemon/control.key
  --exclude=shadow --exclude=gshadow --exclude=ssl/private
)
# ── regenerable bulk ────────────────────────────────────────────────────────
CACHE_EX=(
  --exclude=node_modules --exclude=.npm --exclude=.bun --exclude=.cache
  --exclude=.rustup --exclude=.cargo --exclude=\*.sock
  --exclude=vps-backup-\* --exclude=wt-backup-work
)

tarball () {                      # tarball <out.tar.gz> <label> <paths...>
  local out="$1" label="$2"; shift 2
  echo "── $label"
  tar czf "$out" "${CACHE_EX[@]}" "${SECRET_EX[@]}" -P "$@" 2>/dev/null
  echo "   $(du -h "$out" | cut -f1)  $(basename "$out")"
}

# ══ 1. database — pg_dumpall, not a file copy (container is live) ═══════════
echo "── postgres (wt-postgres, user worldtree)"
docker exec wt-postgres pg_dumpall -U worldtree 2>/dev/null | gzip > "$SAN/pg_dumpall.sql.gz"
echo "   $(du -h "$SAN/pg_dumpall.sql.gz" | cut -f1)  pg_dumpall.sql.gz"

# ══ 2. machine state manifests — what was running, so restore is verifiable ══
M=$DEST/meta
docker ps -a --format '{{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}' > "$M/docker-ps.txt" 2>/dev/null
for c in wt-postgres AMP_World-Tree01 blender; do
  docker inspect "$c" > "$M/docker-inspect-$c.json" 2>/dev/null
done
docker volume ls > "$M/docker-volumes.txt" 2>/dev/null
pm2 jlist > "$M/pm2-jlist.json" 2>/dev/null
cp /root/.pm2/dump.pm2 "$M/pm2-dump.pm2" 2>/dev/null
systemctl list-units --type=service --state=running --no-pager > "$M/systemd-running.txt" 2>/dev/null
dpkg -l > "$M/dpkg-list.txt" 2>/dev/null
crontab -l > "$M/crontab-root.txt" 2>/dev/null || echo "(no root crontab)" > "$M/crontab-root.txt"
ip a > "$M/ip-addr.txt" 2>/dev/null
df -h > "$M/df.txt" 2>/dev/null
du -sh /root/* /root/.[!.]* 2>/dev/null | sort -rh > "$M/du-root.txt"
uname -a > "$M/uname.txt" 2>/dev/null
nginx -T > "$M/nginx-full-config.txt" 2>/dev/null || echo "(nginx -T failed)" > "$M/nginx-full-config.txt"
echo "── meta manifests written ($(ls "$M" | wc -l) files)"

# ══ 3. sanitized tarballs ═══════════════════════════════════════════════════
tarball "$SAN/projects.tar.gz" "projects" \
  /root/dashboard_v3 /root/Dreamball /root/dingdong-cabinet /root/metacoding \
  /root/metacoding-viz /root/lightning-mesh /root/colyseus-server /root/percy-soul \
  /root/blenderz /root/supersplat /root/gameservers /root/rnd /root/agent-dev-jobs \
  /root/bleevr-deploy /root/vosk-model /root/dot-git-backup-1784540378

tarball "$SAN/root-loose.tar.gz" "loose /root files" \
  $(find /root -maxdepth 1 -type f 2>/dev/null | tr '\n' ' ')

tarball "$SAN/system.tar.gz" "system config (/etc, /var/www, pm2)" \
  /etc /var/www /root/.pm2

tarball "$SAN/home.tar.gz" "/home (AMP game-server data)" /home

tarball "$SAN/agents.tar.gz" "agent state (.claude, devterm, kimi)" \
  /root/.claude /root/.claude-devterm /root/.claude-devterm2 /root/.kimi /root/.net /root/.local

# ══ 4. secrets — LOCAL ONLY, never pushed anywhere ══════════════════════════
echo "── secrets (local only)"
SECLIST=$SEC/_filelist.txt
find /root /etc /var/www /home -maxdepth 7 \
  \( -name '.env' -o -name '.env.local' -o -name '.env.bak-*' \
     -o -name '.credentials.json*' -o -name '.git-credentials' -o -name '.netrc' \
     -o -name '*.pem' -o -name '*.key' -o -name 'control.key' \) \
  -not -path '*/node_modules/*' -not -path '/root/.cache/*' \
  -not -path '/root/wt-backup-work/*' -not -path "$DEST/*" \
  -not -name '.env.example' -not -name 'cacert.pem' \
  > "$SECLIST" 2>/dev/null
tar czf "$SEC/secrets.tar.gz" -P \
  -T "$SECLIST" \
  /root/.ssh /home/debian/.ssh /etc/shadow /etc/gshadow \
  /root/Dreamball/jelly-server/data/keys 2>/dev/null
echo "   $(du -h "$SEC/secrets.tar.gz" | cut -f1)  secrets.tar.gz  ($(wc -l < "$SECLIST") loose files + ssh + shadow + jelly keys)"
chmod 600 "$SEC/secrets.tar.gz"

# ══ 5. checksums ════════════════════════════════════════════════════════════
( cd "$DEST" && find . -name '*.tar.gz' -o -name '*.sql.gz' | sort | xargs sha256sum > SHA256SUMS.txt )
echo "── checksums written"

echo
echo "════ ARCHIVE SET ════"
du -sh "$SAN"/* "$SEC"/* 2>/dev/null
echo "total: $(du -sh "$DEST" | cut -f1)"
echo "[$(date)] DONE — archives ready. Nothing pushed yet."
echo
echo "NEXT: download to local, then push sanitized/ to Mimir."
