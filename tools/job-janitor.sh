#!/usr/bin/env bash
# job-janitor.sh — reclaims agent-dev job sandboxes. For each completed job dir idle longer than
# JANITOR_MAX_AGE_DAYS (default 7) that still carries a work/ tree: capture a small git-state
# snapshot (head / status / uncommitted diff, parity with the manual strip), then drop work/ —
# `git worktree remove` for worktree-based sandboxes, `rm -rf` for legacy tar-copy sandboxes.
# task.txt/status/agent.out/change.patch are always preserved. Always runs `git worktree prune`
# at the end. Idempotent; safe to run on a timer.
set -uo pipefail
ROOT=/root/dashboard_v3
JOBS="${JANITOR_JOBS_DIR:-/root/agent-dev-jobs}"
LOG="$ROOT/logs/job-janitor.log"
MAX_AGE_DAYS="${JANITOR_MAX_AGE_DAYS:-7}"
mkdir -p "$ROOT/logs"
log() { echo "[$(date -u +%FT%TZ)] $*" >> "$LOG"; }

[ -d "$JOBS" ] || { log "no jobs dir at $JOBS"; git -C "$ROOT" worktree prune 2>/dev/null; exit 0; }
now=$(date +%s)
reclaimed=0
for d in "$JOBS"/dev-*; do
  [ -d "$d" ] || continue
  work="$d/work"
  [ -e "$work" ] || continue
  # never touch a live job
  [ "$(cat "$d/status" 2>/dev/null)" = running ] && continue
  age_days=$(( ( now - $(stat -c %Y "$d") ) / 86400 ))
  [ "$age_days" -ge "$MAX_AGE_DAYS" ] || continue
  # git-state capture before deletion (same set the manual strip left behind)
  git -C "$work" rev-parse HEAD                 > "$d/work-head.txt"          2>/dev/null
  git -C "$work" status --porcelain             > "$d/work-status.txt"        2>/dev/null
  git -C "$work" add -A 2>/dev/null
  git -C "$work" diff --cached                  > "$d/work-uncommitted.patch" 2>/dev/null
  if [ -f "$work/.git" ]; then
    # worktree sandbox: .git is a gitdir pointer file
    git -C "$ROOT" worktree remove --force "$work" 2>/dev/null || rm -rf "$work"
    log "reclaimed worktree $(basename "$d") (idle ${age_days}d)"
  else
    # legacy tar-copy sandbox: .git is a real directory (or absent)
    rm -rf "$work"
    log "reclaimed legacy copy $(basename "$d") (idle ${age_days}d)"
  fi
  reclaimed=$((reclaimed + 1))
done
git -C "$ROOT" worktree prune 2>/dev/null
log "done — reclaimed $reclaimed sandbox(es) older than ${MAX_AGE_DAYS}d"
