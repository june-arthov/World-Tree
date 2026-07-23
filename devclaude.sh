#!/usr/bin/env bash
# Auto-resuming Claude dev console.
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

while true; do
  # --continue resumes the latest convo in this dir; falls back to a fresh
  # session if there is none yet (first-ever run).
  claude --continue || claude
  ec=$?
  printf '\n[devconsole] claude exited (code %s). Relaunching with --continue in 2s.\n' "$ec"
  printf '[devconsole] Press Ctrl-C now for a plain shell.\n'
  if ! sleep 2; then
    echo '[devconsole] dropped to shell. Type "exec ./devclaude.sh" to resume the loop.'
    exec bash
  fi
done
