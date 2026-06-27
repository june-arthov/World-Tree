#!/usr/bin/env bash
# cornerstones.sh — "does the foundation hold?" — one command, run before/after every upgrade.
# Combines the tested stacks into a single green/red verdict (plan 15 SL1):
#   1) lib self-tests (the net contract + coords/field/camera/scapecheck) — 44
#   2) communication round-trips against the live server — comm-tests 9/9
#   3) health check (/api/health = 200)
# Exit 0 only if ALL hold. Use: bash tools/cornerstones.sh
set -u
cd "$(dirname "$0")/.." || exit 2
ROOT="$(pwd)"
FAIL=0

echo "═══ CORNERSTONES — does the foundation hold? ═══"

echo; echo "▸ 1/3  lib self-tests (net contract + libs)"
if node public/farmforge/lib/selftest.js; then echo "  ✅ libs green"; else echo "  ❌ libs FAILED"; FAIL=1; fi

echo; echo "▸ 2/3  communication round-trips (live server)"
if node tools/comm-tests.js; then echo "  ✅ comm green"; else echo "  ❌ comm FAILED"; FAIL=1; fi

echo; echo "▸ 3/3  health check"
CODE=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/health || echo 000)
if [ "$CODE" = "200" ]; then echo "  ✅ /api/health 200"; else echo "  ❌ /api/health $CODE"; FAIL=1; fi

echo
if [ "$FAIL" -eq 0 ]; then echo "🟢 ALL CORNERSTONES HOLD — safe to build on."; else echo "🔴 a cornerstone is down — fix before building (see above)."; fi
exit $FAIL
