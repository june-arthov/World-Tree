#!/usr/bin/env bash
# slopcheck.sh — project-wide "is there slop?" sweep. Run before committing a batch.
# Catches the classes that bit us: syntax slop, stale ?v= (cache mismatch), the typeof-null
# engine-global bug, stray non-ASCII garbage in code, leaked inline-JS parse errors.
# Exit 0 only if clean. Use: bash tools/slopcheck.sh
set -u
cd "$(dirname "$0")/.." || exit 2
FAIL=0
echo "═══ SLOPCHECK ═══"

echo; echo "▸ 1  syntax-gate server + libs (node --check)"
ERR=0
for f in server/index.js $(find server -name '*.js' ! -name '*.bak*' 2>/dev/null) public/farmforge/lib/*.js public/devterm-mobile.js tools/comm-tests.js; do
  [ -f "$f" ] || continue
  case "$f" in */vendor/*) continue;; esac
  node --check "$f" 2>/dev/null || { echo "  ❌ $f"; ERR=1; }
done
[ $ERR -eq 0 ] && echo "  ✅ all JS parses" || FAIL=1

echo; echo "▸ 2  lib self-tests"
node public/farmforge/lib/selftest.js >/dev/null 2>&1 && echo "  ✅ lib selftest green" || { echo "  ❌ lib selftest FAILED"; FAIL=1; }

echo; echo "▸ 3  scape inline-JS parses"
ERR=0
for f in public/ballroom/index.html public/dreamballforge/index.html public/farmforge/index.html public/ballroomdevterm/index.html public/lobby/index.html public/webvrx/index.html public/door/index.html; do
  [ -f "$f" ] || continue
  node -e '
    const fs=require("fs");const h=fs.readFileSync(process.argv[1],"utf8");
    const m=h.match(/<script>[\s\S]*?<\/script>/g)||[];          // inline only (skip src= + type=module)
    let js=m.map(s=>s.replace(/<\/?script[^>]*>/g,"")).join("\n;\n");
    new Function(js);
  ' "$f" 2>/dev/null || { echo "  ❌ $f"; ERR=1; }
done
[ $ERR -eq 0 ] && echo "  ✅ all scape inline JS parses" || FAIL=1

echo; echo "▸ 4  lib version consistency (stale ?v= = cache mismatch)"
DUP=$(grep -rhoE '/farmforge/lib/[a-z]+\.js\?v=[0-9]+' public/*/index.html | sort -u \
  | sed -E 's@.*/([a-z]+)\.js\?v=([0-9]+)@\1 \2@' | awk '{c[$1]++} END{for(k in c) if(c[k]>1) print k}')
if [ -z "$DUP" ]; then echo "  ✅ every lib at one version"; else echo "  ❌ multiple versions: $DUP"; FAIL=1; fi

echo; echo "▸ 5  typeof-null engine-global bug — NEW code (libs + scapes) must be 0 (CLAUDE.md #1)"
# only the DANGEROUS bare form counts (the '&& builder' truthy-guard form is sanctioned)
NEWBUG=$(grep -rnE "typeof (builderScene|builderCamera|builderRenderer) *!== *['\"]undefined" public/farmforge/lib public/ballroom public/dreamballforge public/ballroomdevterm public/lobby public/webvrx public/door 2>/dev/null | grep -vE "&& *builder" | wc -l)
[ "$NEWBUG" -eq 0 ] && echo "  ✅ new code clean" || { echo "  ❌ $NEWBUG in new code:"; grep -rnE "typeof (builderScene|builderCamera|builderRenderer) *!== *['\"]undefined" public/farmforge/lib public/ballroom public/dreamballforge public/ballroomdevterm 2>/dev/null | grep -vE "&& *builder"; FAIL=1; }
# legacy sprawl = known debt (MODULE-INVENTORY), report only. DANGEROUS = bare block guard with
# no truthy follow-up: exclude the safe forms — '&& builder' (guard), 'builderX.' / '?' / '!==null'
# (ternary resolvers that yield null safely). What's left is the real 'block runs on null' bug.
LEGACY=$(grep -rnE "typeof (builderScene|builderCamera|builderRenderer) *!== *['\"]undefined" public/js 2>/dev/null | grep -vE "&& *builder|builder[A-Za-z]+\.|\?|!== *null|!==null" | wc -l)
echo "  ℹ legacy public/js TRULY-dangerous bare-typeof: $LEGACY (known sprawl debt — separate lane)"

echo; echo "▸ 6  stray non-ASCII in lib code (catches Cyrillic/fullwidth typos; emoji in strings OK)"
ERR=0
for f in public/farmforge/lib/*.js; do
  case "$f" in */vendor/*) continue;; esac
  # flag non-ASCII that is NOT inside a quote/comment is hard in bash; instead flag known-bad lookalikes
  if grep -nP "[\x{0400}-\x{04FF}\x{FF00}-\x{FFEF}]" "$f" >/dev/null 2>&1; then echo "  ⚠ $f has Cyrillic/fullwidth chars — verify"; ERR=1; fi
done
[ $ERR -eq 0 ] && echo "  ✅ no Cyrillic/fullwidth lookalikes in libs" || FAIL=1

echo
if [ $FAIL -eq 0 ]; then echo "🟢 NO SLOP — clean."; else echo "🔴 slop found — fix above."; fi
exit $FAIL
