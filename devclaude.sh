#!/usr/bin/env bash
# Auto-resuming Claude dev console + Hermes option.
# Runs as the command of tmux session 'main', which ttyd launches.
#
# Two layers of context protection:
#   1. Connection drop (phone network flap, screen lock, tab background):
#      tmux just DETACHES. claude keeps running. Reload /devterm/ to reattach
#      to this exact live session — nothing lost.
#   2. claude process exit (crash, OOM, server reboot, stray Ctrl-C):
#      this loop relaunches `claude --continue`, which resumes the most recent
#      conversation in this directory from ~/.claude/projects. Context restored.
#
# Escape hatch: hit Ctrl-C during the 2s "relaunching" pause to drop to a plain
# shell instead of reopening claude.

cd /root/dashboard_v3 || exit 1

# Isolated Claude config: devterm gets its OWN account, separate from devterm2 + agents.
export CLAUDE_CONFIG_DIR=/root/.claude-devterm

# GLM via CCR router (Anthropic-compatible proxy on :3456)
export ANTHROPIC_BASE_URL=http://127.0.0.1:3456
export ANTHROPIC_AUTH_TOKEN=glm5

while true; do
  echo
  echo "==== devterm — pick agent ===="
  echo "  1) Claude   (--continue, GLM via CCR)   [default]"
  echo "  2) Hermes   (GLM via glm5.app)"
  echo "  3) plain shell"
  echo "------------------------------------------"
  read -t 10 -rp "choice [1]: " choice || choice=1
  choice=${choice:-1}
  case "$choice" in
    2) hermes ;;
    3) echo "[devterm] plain shell. Type: exec /root/dashboard_v3/devclaude.sh  to return to the picker."
       exec bash -l ;;
    *) claude --continue || claude ;;
  esac
  printf '\n[devterm] agent exited (code %s). Back to picker in 2s. Ctrl-C for shell.\n' "$?"
  if ! sleep 2; then
    echo '[devterm] dropped to shell. Type "exec ./devclaude.sh" to resume the loop.'
    exec bash
  fi
done