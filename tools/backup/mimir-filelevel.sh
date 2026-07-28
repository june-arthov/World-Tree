#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# Mimir file-level backup — 2026-07-28
#
# Two parts:
#   1. /root/wt-backup.sh   — the proven dashboard_v3 mirror (full git history + LFS)
#   2. this script's tree   — every OTHER project, plus /etc, /var/www, pm2, db, meta
#
# File-level on purpose: git dedupes unchanged files between backups, so the repo
# grows by the delta. Pushing tarballs instead would add ~7G per run forever.
#
# Deliberately NOT here (kept in the verified 7.09G local archive only):
#   /home           2.0G  AMP game-server instance state - high churn binary
#   ~/.claude etc   647M  agent session state - high churn, low restore value
#   caches          ~12G  .npm .bun .cache .rustup .cargo, node_modules
#
# Secrets are excluded too: this pushes to a remote, and the owner chose
# secrets-local-only. secrets.tar.gz lives ONLY on the local machine.
#
# Forgejo will not create a repo on push, so this lands as an orphan branch in
# the existing worldtree-vps-backup repo.
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail

STAMP=2026-07-28
WORK=/root/wt-vps-full-work
BR=vps-full/$STAMP
SRC=/root/vps-backup-2026-07-28
REMOTE=ssh://git@mimir.worldtree.network/june/worldtree-vps-backup.git
LOG=/root/mimir-filelevel.log
exec > >(tee "$LOG") 2>&1
echo "[$(date)] START mimir file-level backup"

export GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=no -o ConnectTimeout=20"

# ══ part 1 — the proven dashboard_v3 mirror ═════════════════════════════════
echo "══ part 1: wt-backup.sh (dashboard_v3, full history + LFS)"
bash /root/wt-backup.sh && echo "   dashboard_v3 pushed" || echo "   !! wt-backup.sh FAILED (see /root/wt-backup.log)"

# ══ part 2 — everything else, as files ══════════════════════════════════════
echo "══ part 2: building $WORK"
rm -rf "$WORK"; mkdir -p "$WORK"/{projects,system,db,meta}

EX=(
  --exclude=node_modules --exclude=.npm --exclude=.bun --exclude=.cache
  --exclude=.rustup --exclude=.cargo --exclude='*.sock'
  --exclude=.env --exclude=.env.local --exclude='.env.bak-*'
  --exclude=.ssh --exclude='.credentials.json*' --exclude=.git-credentials
  --exclude=.netrc --exclude=.npmrc --exclude='*.pem' --exclude='*.key'
  --exclude=jelly-server/data/keys --exclude=shadow --exclude=gshadow
  --exclude=ssl/private
)

# dashboard_v3 is part 1's job; wt-backup-work is a derived clone of it
for p in Dreamball dingdong-cabinet metacoding metacoding-viz lightning-mesh \
         colyseus-server percy-soul blenderz supersplat gameservers rnd \
         agent-dev-jobs bleevr-deploy dot-git-backup-1784540378; do
  [ -e "/root/$p" ] || continue
  echo "── projects/$p"
  rsync -a "${EX[@]}" "/root/$p/" "$WORK/projects/$p/" 2>/dev/null
  # A project that is itself a git repo makes the outer `git add` record a bare
  # gitlink (mode 160000) and drop every file. Hit Dreamball on the 2026-07-28
  # run: 1 index entry instead of 1839 files, 1.2G silently missing. Renaming
  # .git stores the whole repo - history included - as ordinary blobs.
  # Restore with: mv projects/<name>/dot-git projects/<name>/.git
  if [ -d "$WORK/projects/$p/.git" ]; then
    mv "$WORK/projects/$p/.git" "$WORK/projects/$p/dot-git"
    echo "   .git -> dot-git (was a nested repo)"
  fi
done

echo "── system/etc"      ; rsync -a "${EX[@]}" /etc/      "$WORK/system/etc/"     2>/dev/null
echo "── system/var-www"  ; rsync -a "${EX[@]}" /var/www/  "$WORK/system/var-www/" 2>/dev/null
echo "── system/pm2"      ; rsync -a "${EX[@]}" /root/.pm2/ "$WORK/system/pm2/"    2>/dev/null

echo "── db + meta"
zcat "$SRC/sanitized/pg_dumpall.sql.gz" > "$WORK/db/pg_dumpall.sql"
cp -r "$SRC/meta/." "$WORK/meta/" 2>/dev/null
cp "$SRC/SHA256SUMS.txt" "$WORK/meta/local-archive-SHA256SUMS.txt" 2>/dev/null

# belt-and-braces: prove no secret slipped through rsync
echo "── secret leak check"
LEAK=$(find "$WORK" \( -name '.env' -o -name '.env.local' -o -name '.env.bak-*' \
        -o -name '.credentials.json*' -o -name '*.pem' -o -name '*.key' \
        -o -name 'shadow' -o -name '.git-credentials' \) 2>/dev/null | wc -l)
echo "   secret-matching files in tree: $LEAK"
if [ "$LEAK" -ne 0 ]; then
  echo "   !! ABORT - refusing to push a tree containing secrets"
  find "$WORK" \( -name '.env' -o -name '*.key' -o -name '*.pem' \) 2>/dev/null | head
  exit 1
fi

echo "── tree size: $(du -sh "$WORK" | cut -f1)"

# nested repos must never reach the commit as empty pointers
STRAY=$(find "$WORK/projects" -maxdepth 2 -name .git -type d 2>/dev/null | wc -l)
if [ "$STRAY" -ne 0 ]; then
  echo "   !! ABORT - $STRAY nested .git dir(s) would become empty gitlinks"
  find "$WORK/projects" -maxdepth 2 -name .git -type d
  exit 1
fi

# ══ git + LFS ═══════════════════════════════════════════════════════════════
cd "$WORK"
git init -q -b "$BR"
git config user.name  "vps-backup"
git config user.email "vps-backup@dreamballz.local"
git lfs install --local >/dev/null 2>&1
git lfs track "*.glb" "*.gltf" "*.fbx" "*.obj" "*.hdr" "*.exr" "*.mp4" "*.mkv" \
  "*.mov" "*.webm" "*.wav" "*.mp3" "*.ogg" "*.flac" "*.zip" "*.7z" "*.tar" \
  "*.gz" "*.tgz" "*.psd" "*.blend" "*.ktx2" "*.basis" "*.dds" "*.tga" "*.stl" \
  "*.bin" "*.pack" "*.jpg" "*.png" >/dev/null 2>&1
git add .gitattributes 2>/dev/null
git add -A
git commit -q --no-verify -m "vps file-level backup $STAMP

Everything except dashboard_v3 (pushed separately by wt-backup.sh with its full
git history), the AMP instance state under /home, agent session state, and
regenerable caches. Secrets excluded - they exist only in the local archive.

Companion local archive: 7.09G, all 7 SHA256 verified.
See meta/local-archive-SHA256SUMS.txt" || { echo "   nothing to commit"; exit 1; }

echo "── pushing LFS objects"
git remote add mimir "$REMOTE"
git lfs push mimir "$BR" || echo "   !! lfs push had errors"
echo "── pushing branch $BR"
git push mimir "$BR":"$BR" --force || { echo "   !! branch push FAILED"; exit 1; }

echo "── verify"
git ls-remote mimir "refs/heads/$BR"
du -sh "$WORK/.git"
echo "[$(date)] DONE"
