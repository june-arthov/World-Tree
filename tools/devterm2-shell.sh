#!/usr/bin/env bash
# devterm2 (tmux 'solo') launcher — a SECOND auto-resuming Claude dev console with its OWN
# isolated account (/root/.claude-devterm2), separate from devterm (main) and the agents.
# Mirrors devclaude.sh so devterm2 gets the same context protection:
#   1. Connection drop → tmux DETACHES, claude keeps running; reload /devterm2/ to reattach.
#   2. claude exit (crash/OOM/reboot/stray Ctrl-C) → this loop relaunches `claude --continue`,
#      resuming the most recent conversation in this dir. Context restored.
# Escape hatch: Ctrl-C during the 2s pause drops to a plain shell.
#
# (Was a bare `exec bash -l` — devterm2 opened to a dead prompt instead of Claude. Fixed 2026-07-23.)

export CLAUDE_CONFIG_DIR=/root/.claude-devterm2
cd /root/dashboard_v3 2>/dev/null || cd /root || exit 1

while true; do
  # --continue resumes the latest convo in this dir; falls back to a fresh session on first run.
  claude --continue || claude
  ec=$?
  printf '\n[devterm2] claude exited (code %s). Relaunching with --continue in 2s.\n' "$ec"
  printf '[devterm2] Press Ctrl-C now for a plain shell.\n'
  if ! sleep 2; then
    echo '[devterm2] dropped to shell. Type "exec /root/devterm2-shell.sh" to resume the loop.'
    exec bash -l
  fi
done
