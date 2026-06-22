#!/usr/bin/env bash
# Archimedes — the mechanical owl. A deterministic measure+verify pass over the
# current change: the scale he weighs claims on. The reasoning / adversarial
# judgment lives in the /archimedes skill; this is just the balance and the bath.
#
#   archimedes              audit uncommitted + staged change vs HEAD
#   archimedes HEAD~1       audit vs a given git ref
#   archimedes <file...>    audit specific files
set -uo pipefail
REPO=/root/dashboard_v3
cd "$REPO" 2>/dev/null || exit 0

if [ "$#" -gt 0 ] && [ -e "$1" ]; then
  FILES="$*"; RANGE="HEAD"
else
  RANGE="${1:-HEAD}"
  FILES="$( { git diff --name-only "$RANGE" 2>/dev/null; git diff --name-only --cached 2>/dev/null; git ls-files --others --exclude-standard 2>/dev/null; } | sort -u | sed '/^$/d' | grep -vE '^(_attic|node_modules)/')"
fi

echo "🦉  ARCHIMEDES — measure & verify"
echo "═════════════════════════════════════"
echo "the change (vs ${RANGE}):"
stat="$(git diff --stat "$RANGE" 2>/dev/null | tail -25)"
if [ -n "$stat" ]; then echo "$stat"; else echo "  (no tracked diff vs ${RANGE})"; fi

echo
echo "── syntax gate (node --check on changed JS) ──"
gate_ok=1; checked=0
for f in $FILES; do
  case "$f" in
    *.js)
      [ -f "$f" ] || continue
      checked=$((checked+1))
      if node --check "$f" 2>/tmp/arch.err; then
        echo "  ✓ $f"
      else
        echo "  ✗ $f"; sed 's/^/        /' /tmp/arch.err; gate_ok=0
      fi ;;
  esac
done
[ "$checked" = 0 ] && echo "  (no changed .js to gate)"

echo
echo "── service still standing ──"
h="$(curl -s -m 4 -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/health 2>/dev/null)"
echo "  /api/health = ${h:-DOWN}"

echo
echo "── verdict (mechanical only) ──"
if [ "$gate_ok" = 1 ] && [ "$h" = "200" ]; then
  echo "  scale BALANCES — but mechanics are not proof."
  echo "  Q.E.D. still needs: the feature exercised live + the claim measured."
else
  echo "  BACK TO THE BATH — a check above failed. Do not call it shipped yet."
fi
