#!/usr/bin/env bash
# POEM — Persistent Orientation & Episodic Memory for the Xibudojo dev console.
#
# The context kernel: keeps a session oriented across phone drops, crashes and
# fresh starts. Pairs with the tmux/--continue live-session persistence
# (devclaude.sh) and the cross-session fact files in
# ~/.claude/projects/-root-dashboard-v3/memory/.
#
# Subcommands:
#   poem            (default) print a session-orientation snapshot
#   poem snapshot   same as default
#   poem log "msg"  append a timestamped, commit-stamped line to the journal
#   poem recent [n] print the last n journal lines (default 10)
#   poem journal    print the path of the journal file
#   poem crystallize [name|--force]  distill memory notes into verse (the memory-poem layer)
#   poem recite [name|all]           read a memory poem back
#
# `poem log` is the breadcrumb: drop one before risky work or when wrapping up,
# so the next session (which auto-prints this via the SessionStart hook) knows
# exactly where things stand even if this session died mid-task.

set -uo pipefail

REPO=/root/dashboard_v3
MEM=/root/.claude/projects/-root-dashboard-v3/memory
JOURNAL="$MEM/SESSION-LOG.md"
cd "$REPO" 2>/dev/null || exit 0

_head() { git rev-parse --short HEAD 2>/dev/null || echo '-------'; }

case "${1:-snapshot}" in
  log)
    shift
    msg="$*"
    if [ -z "$msg" ]; then echo 'usage: poem log "what happened"'; exit 1; fi
    mkdir -p "$MEM"
    [ -f "$JOURNAL" ] || printf '# SESSION-LOG — episodic journal (newest at bottom)\n\n' > "$JOURNAL"
    printf -- '- **%s** `%s` — %s\n' "$(date '+%Y-%m-%d %H:%M')" "$(_head)" "$msg" >> "$JOURNAL"
    echo "logged → SESSION-LOG.md"
    ;;

  recent)
    n="${2:-10}"
    grep -E '^- ' "$JOURNAL" 2>/dev/null | tail -n "$n" || echo "(no journal yet)"
    ;;

  journal)
    echo "$JOURNAL"
    ;;

  crystallize)
    shift
    cd "$REPO/poem-connectome" && node crystallize.js "$@"
    ;;

  recite)
    shift
    target="${1:-all}"
    VAULT="$REPO/poem-vault/memory"
    [ -d "$VAULT" ] || { echo '(no memory poems yet — run: poem crystallize)'; exit 0; }
    if [ "$target" = "all" ]; then
      for f in "$VAULT"/*.poem.md; do
        [ -e "$f" ] || continue
        echo "──── $(basename "$f" .poem.md | tr '-' ' ') ────"
        awk 'BEGIN{c=0} /^---[[:space:]]*$/{c++; next} c>=2{print}' "$f"
        echo
      done
    else
      f="$VAULT/$target.poem.md"
      [ -f "$f" ] || { echo "no poem for '$target'"; exit 1; }
      awk 'BEGIN{c=0} /^---[[:space:]]*$/{c++; next} c>=2{print}' "$f"
    fi
    ;;

  snapshot|*)
    echo "════════ POEM · session orientation ════════"
    echo "repo:   $REPO"
    echo "branch: $(git branch --show-current 2>/dev/null)    HEAD: $(git log --oneline -1 2>/dev/null)"
    ahead="$(git rev-list --count @{u}..HEAD 2>/dev/null)"
    [ -n "${ahead:-}" ] && [ "$ahead" != "0" ] && echo "unpushed: $ahead commit(s) ahead of origin"

    dirty="$(git status --porcelain 2>/dev/null)"
    if [ -n "$dirty" ]; then
      echo "── uncommitted (first 12) ──"
      echo "$dirty" | head -12
      extra="$(echo "$dirty" | wc -l)"
      [ "$extra" -gt 12 ] && echo "  …and $((extra-12)) more"
    else
      echo "working tree: clean"
    fi

    health="$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/health 2>/dev/null)"
    pm2stat="$(pm2 jlist 2>/dev/null | python3 -c 'import sys,json
try:
    d=json.load(sys.stdin); p=[x for x in d if x.get("name")=="dashboard"]
    e=p[0]["pm2_env"] if p else None
    print(e["status"]+" restarts="+str(e["restart_time"]) if e else "not-found")
except Exception:
    print("?")' 2>/dev/null)"
    echo "service: /api/health=${health:-DOWN}   pm2 dashboard=${pm2stat:-?}"

    echo "── recent journal ──"
    if [ -f "$JOURNAL" ]; then grep -E '^- ' "$JOURNAL" 2>/dev/null | tail -n 8; else echo "(empty — start with: poem log \"…\")"; fi

    echo "─────────────────────────────────────────────"
    echo "checkpoint:  poem log \"what you did / what's next\"   |   safety: ./safe-restart.sh for server/** changes"
    ;;
esac
