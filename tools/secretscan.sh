#!/usr/bin/env bash
# secretscan.sh — block staged secrets before they land (ECC/AgentShield-inspired; our own tiny script,
# not the npm package). Scans STAGED text content for common secret shapes so a key never gets committed.
# False positive? append 'secretscan:allow' to that line. Real emergency bypass: git commit --no-verify
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" 2>/dev/null || exit 0

# secret shapes: anthropic / openai / github / aws / slack / google / private-keys / assigned TOKEN=…
# tvly- and the [?&]…key=… pattern were added 2026-08-09 after a real near-miss: a Tavily MCP
# endpoint carries its key IN THE URL (https://mcp.tavily.com/mcp/?tavilyApiKey=tvly-…), and
# .mcp.json is a TRACKED file. Tested at the time: the bare key and the URL form both slipped
# through, while TAVILY_API_KEY=… was caught — so the config format this repo would naturally
# use was the one form the scanner missed. Querystring secrets are the general case.
# The {20,} floor keeps `?apiKey=' + k` and `?token=${x}` from tripping it.
RE='sk-ant-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{36}|gh[osur]_[A-Za-z0-9]{36}|AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}|tvly-[A-Za-z0-9_-]{20,}|[?&][A-Za-z]*([Aa]pi[_-]?[Kk]ey|[Tt]oken|[Ss]ecret|[Kk]ey)=[A-Za-z0-9_.~-]{20,}|-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|(TOKEN|SECRET|API[_-]?KEY|PASSWORD|PASSWD)['"'"'" ]*[:=]['"'"'" ]*[A-Za-z0-9/+_.=-]{24,}'

mapfile -t FILES < <(git diff --cached --name-only --diff-filter=ACMR \
  | grep -vE '^(web/|node_modules/|_attic/|\.attic/|_backups/|public/vendor/|public/lib/|tools/secretscan\.sh$)' || true)

hits=0
for f in "${FILES[@]}"; do
  [ -f "$f" ] || continue
  while IFS= read -r ln; do
    [ -z "$ln" ] && continue
    hits=$((hits+1))
    echo "  🔒 $f — ${ln:0:110}"
  done < <(git show ":$f" 2>/dev/null | grep -nIE "$RE" | grep -viE 'secretscan:allow|gitleaks:allow')
done

if [ "$hits" -gt 0 ]; then
  echo "❌ secretscan: $hits possible secret(s) in staged content."
  echo "   Move it to env / .bleevr-token / a secrets store — never a tracked file."
  echo "   If it is a verified false positive, append 'secretscan:allow' to that line."
  exit 1
fi
echo "🔒 secretscan: clean"
exit 0
