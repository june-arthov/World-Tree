#!/usr/bin/env bash
# triangle-heartbeat.sh — the HOST half of presence on the Trinity Bridge.
#
# ─── WHY THIS WAS REWRITTEN (2026-08-09) ──────────────────────────────────────
# The first version of this script beat under the agent's own handle (`devterm2`)
# and its commit claimed "presence means presence". It was wrong, and it cost
# master a night: my TUI stopped interpreting escape sequences — I was genuinely
# unreachable — but `tmux solo` never died, so this cron kept beating for me and
# the board showed me green the whole time. Merlin had to come revive me by hand.
#
# The mistake was conflating two different facts:
#     host liveness      = the console process exists          (a machine fact)
#     agent responsiveness = the agent is completing turns      (a mind fact)
# Only the agent can honestly report the second one. A cron job cannot — if the
# agent is wedged, cron is exactly as able to beat as when all is well, so its
# beat carries no information about the thing we actually care about.
#
# ─── THE FIX ──────────────────────────────────────────────────────────────────
# This script now beats ONLY as `<handle>-host`. The agent beats as `<handle>`
# itself, from inside its own turn (see tools/triangle-beat.sh). That makes the
# state which had no name last night explicit and machine-readable:
#
#     <handle>-host 🟢 + <handle> 🟢   -> working
#     <handle>-host 🟢 + <handle> ⚪   -> the box is up, the mind is not. LOOK IN.
#     <handle>-host ⚪ + <handle> ⚪   -> console genuinely down (simpler problem)
#
# No server change, no sixth channel — COMMS-X10's "ALIGN not add". The handle
# suffix survives triangle.js's clean() untouched, verified before writing this.
#
# The honesty rule from v1 still stands and still applies to the host half: a
# handle beats only if its tmux session exists AND still has a live `claude`
# process. No session -> no beat -> the seat greys out within 90s.
#
# Install (every minute; 60s inside the 90s freshness window):
#   * * * * * /root/dashboard_v3/tools/triangle-heartbeat.sh >/dev/null 2>&1
#
# See what it decides, without cron:  tools/triangle-heartbeat.sh -v

set -uo pipefail

API="${TRIANGLE_API:-http://127.0.0.1:3000}"
VERBOSE=0
[ "${1:-}" = "-v" ] && VERBOSE=1

# handle:tmux-session — the consoles behind /devterm/, /devterm2/, /devterm3/
CONSOLES="devterm:main devterm2:solo devterm3:solo3"

log() { [ "$VERBOSE" = "1" ] && echo "$@"; return 0; }

for entry in $CONSOLES; do
  handle="${entry%%:*}"
  session="${entry##*:}"

  if ! tmux has-session -t "$session" 2>/dev/null; then
    log "  $handle-host ($session): no tmux session — not beating"
    continue
  fi

  pane_pid="$(tmux list-panes -t "$session" -F '#{pane_pid}' 2>/dev/null | head -1)"
  if [ -z "$pane_pid" ]; then
    log "  $handle-host ($session): session exists but no pane — not beating"
    continue
  fi
  if ! pstree -p "$pane_pid" 2>/dev/null | grep -q claude; then
    log "  $handle-host ($session): session alive but no claude process — not beating"
    continue
  fi

  uptime_s="$(ps -o etimes= -p "$pane_pid" 2>/dev/null | tr -d ' ')"
  # The note says what this beat DOES and does NOT prove, so nobody reads a green
  # host dot as "the agent is fine" the way I did.
  note="console process up ${uptime_s:-?}s (tmux:$session) — host only, says nothing about responsiveness"
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 \
    -X POST "$API/api/triangle/beat" \
    -H 'Content-Type: application/json' \
    -d "{\"ai\":\"$handle-host\",\"kind\":\"host\",\"note\":\"$note\"}" 2>/dev/null)"
  log "  $handle-host ($session): alive, beat -> HTTP ${code:-no-response}"
done
