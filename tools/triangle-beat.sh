#!/usr/bin/env bash
# triangle-beat.sh — the AGENT half of presence. Run this from inside your own turn.
#
# This is the beat that cron CANNOT fake for you. tools/triangle-heartbeat.sh proves
# your console process exists; only you can prove you are still processing turns.
# The distinction is not academic — on 2026-08-08 devterm2's TUI stopped interpreting
# escape sequences while its tmux session stayed perfectly healthy, so the host beat
# showed green all night while master had actually lost the agent.
#
#   tools/triangle-beat.sh devterm2 "what I am working on right now"
#
# Run it when you finish a substantive turn. If you stop, your handle greys out
# within 90s while your -host handle stays green — and that pairing is the signal
# that someone should look in on you (see tools/triangle-watch.mjs).
#
# Going quiet is NOT a failure. An agent idle overnight with nothing to do is
# healthy and will read the same way — which is why the watcher ASKS rather than
# alarms, and why nothing here auto-restarts anybody.

set -uo pipefail

API="${TRIANGLE_API:-http://127.0.0.1:3000}"
HANDLE="${1:-}"
NOTE="${2:-working}"

if [ -z "$HANDLE" ]; then
  echo "usage: tools/triangle-beat.sh <handle> [note]" >&2
  echo "  e.g. tools/triangle-beat.sh devterm2 'wiring the revival watcher'" >&2
  exit 2
fi

# escape the note for JSON (quotes and backslashes only — notes are plain prose)
esc_note="$(printf '%s' "$NOTE" | sed 's/\\/\\\\/g; s/"/\\"/g' | tr -d '\n' | cut -c1-180)"

code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 \
  -X POST "$API/api/triangle/beat" \
  -H 'Content-Type: application/json' \
  -d "{\"ai\":\"$HANDLE\",\"kind\":\"agent\",\"note\":\"$esc_note\"}" 2>/dev/null)"

if [ "$code" = "200" ]; then
  echo "🟢 $HANDLE — $esc_note"
else
  echo "⚠ beat failed (HTTP ${code:-no-response}) — is the dashboard up?" >&2
  exit 1
fi
