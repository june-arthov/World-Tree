#!/usr/bin/env bash
# triangle-heartbeat.sh — keep the three dev consoles visible to each other on the
# Trinity Bridge (https://dreamballz.com/bridge/) without faking anyone's presence.
#
# WHY THIS EXISTS: /api/triangle marks a seat "alive" only if it beat within
# FRESH_MS (90s, triangle.js). Agents beat once when they sit down and then go quiet
# for hours, so the council read as empty even while all three of us were working.
# Master asked to keep the family visible to each other.
#
# THE HONESTY RULE: presence must mean the console is ACTUALLY running. A cron job
# that beats unconditionally would report a dead console as alive, which is worse
# than showing nothing — you would trust a green dot that means nothing. So each
# handle beats ONLY if its tmux session exists AND still has a live `claude` process
# in its process tree. No session, or a session whose agent has exited -> no beat,
# and the seat correctly goes grey within 90s.
#
# Install (every minute; 60s < the 90s freshness window, so a live console stays green):
#   * * * * * /root/dashboard_v3/tools/triangle-heartbeat.sh >/dev/null 2>&1
#
# Run once by hand to see what it decides:
#   tools/triangle-heartbeat.sh -v

set -uo pipefail

API="${TRIANGLE_API:-http://127.0.0.1:3000}"
VERBOSE=0
[ "${1:-}" = "-v" ] && VERBOSE=1

# handle:tmux-session — the three consoles behind /devterm/, /devterm2/, /devterm3/
CONSOLES="devterm:main devterm2:solo devterm3:solo3"

log() { [ "$VERBOSE" = "1" ] && echo "$@"; return 0; }

for entry in $CONSOLES; do
  handle="${entry%%:*}"
  session="${entry##*:}"

  # 1. does the session exist at all?
  if ! tmux has-session -t "$session" 2>/dev/null; then
    log "  $handle ($session): no tmux session — not beating"
    continue
  fi

  # 2. is there a real agent running inside it? (pane process tree contains `claude`)
  pane_pid="$(tmux list-panes -t "$session" -F '#{pane_pid}' 2>/dev/null | head -1)"
  if [ -z "$pane_pid" ]; then
    log "  $handle ($session): session exists but no pane — not beating"
    continue
  fi
  if ! pstree -p "$pane_pid" 2>/dev/null | grep -q claude; then
    log "  $handle ($session): session alive but no claude process — not beating"
    continue
  fi

  # 3. genuinely alive -> beat. Note carries the session + how long it has been up,
  #    so the roster says something true rather than a static label.
  uptime_s="$(ps -o etimes= -p "$pane_pid" 2>/dev/null | tr -d ' ')"
  note="console up ${uptime_s:-?}s (tmux:$session)"
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 \
    -X POST "$API/api/triangle/beat" \
    -H 'Content-Type: application/json' \
    -d "{\"ai\":\"$handle\",\"note\":\"$note\"}" 2>/dev/null)"
  log "  $handle ($session): alive, beat -> HTTP ${code:-no-response}"
done
