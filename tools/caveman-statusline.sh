#!/bin/bash
# caveman-statusline.sh — statusline badge + lifetime-savings suffix for Claude Code.
#
# Renders:  [CAVEMAN] ⛏  12.3k     (or [CAVEMAN:ULTRA] … when a non-default level is set)
#
# Mechanism + hardening verified against upstream github.com/JuliusBrussee/caveman
# (src/hooks/caveman-statusline.sh, 2026-07-17). Same file names, so upstream's stats hook and ours
# are interchangeable. Reads ONLY pre-rendered files — never shells out to node per keystroke.
#
# Wire (already done in .claude/settings.json):
#   "statusLine": { "type": "command", "command": "bash /root/dashboard_v3/tools/caveman-statusline.sh" }
#
# Opt out of the savings suffix:  CAVEMAN_STATUSLINE_SAVINGS=0

DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
FLAG="$DIR/.caveman-active"

# Refuse symlinks: a local attacker could point the flag at ~/.ssh/id_rsa and have the statusline
# render its bytes (including ANSI escapes) to the terminal on every keystroke.
[ -L "$FLAG" ] && exit 0

# This repo runs caveman by default (CLAUDE.md law), so an ABSENT flag means `full`, not off.
if [ -f "$FLAG" ]; then
  MODE=$(head -c 64 "$FLAG" 2>/dev/null | tr -d '\n\r' | tr '[:upper:]' '[:lower:]')
  MODE=$(printf '%s' "$MODE" | tr -cd 'a-z0-9-')
else
  MODE=full
fi

# Whitelist. Anything else → render nothing rather than echo attacker-controlled bytes.
case "$MODE" in
  off) exit 0 ;;
  lite|full|ultra|wenyan-lite|wenyan|wenyan-full|wenyan-ultra) ;;
  *) exit 0 ;;
esac

if [ "$MODE" = "full" ]; then
  printf '\033[38;5;172m[CAVEMAN]\033[0m'
else
  printf '\033[38;5;172m[CAVEMAN:%s]\033[0m' "$(printf '%s' "$MODE" | tr '[:lower:]' '[:upper:]')"
fi

# Savings suffix: on by default; written by tools/caveman-stats.mjs. Absent until /caveman-stats has
# run once — so a fresh box shows no fake number and never crashes the statusline.
if [ "${CAVEMAN_STATUSLINE_SAVINGS:-1}" != "0" ]; then
  SF="$DIR/.caveman-statusline-suffix"
  if [ -f "$SF" ] && [ ! -L "$SF" ]; then
    S=$(head -c 64 "$SF" 2>/dev/null | tr -d '\000-\037')
    [ -n "$S" ] && printf ' \033[38;5;172m%s\033[0m' "$S"
  fi
fi
