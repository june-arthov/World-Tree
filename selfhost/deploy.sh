#!/usr/bin/env bash
# World-Tree OS — one-command self-host deploy (SN4, plan 56). "Fork your own node."
# Runs the PUBLIC metaverse node on YOUR VPS. Does NOT install the devterm root shell or the web/ stack.
set -euo pipefail
cd "$(dirname "$0")"

echo "🌳 World-Tree OS — self-host deploy"

# 1. prereqs
command -v docker >/dev/null || { echo "✗ Docker not found. Install: https://docs.docker.com/engine/install/"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "✗ 'docker compose' v2 not found."; exit 1; }

# 2. env
if [ ! -f .env ]; then
  cp .env.example .env
  echo "→ created .env from .env.example. All keys are OPTIONAL — edit .env to enable AI/auth, or run as-is."
fi

# 3. domain reminder (Caddy auto-TLS)
if grep -q "node.example.com" Caddyfile 2>/dev/null; then
  echo "⚠ Edit selfhost/Caddyfile: replace node.example.com with your domain for auto-HTTPS."
  echo "  (The :443 self-signed fallback still serves before DNS is set.)"
fi

# 4. build + up
echo "→ building + starting (node + caddy)…"
docker compose up -d --build

# 5. health check
echo -n "→ waiting for /api/health "
ok=""
for _ in $(seq 1 30); do
  if docker compose exec -T node wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1; then ok=1; break; fi
  echo -n "."; sleep 2
done
echo
if [ -n "$ok" ]; then
  echo "✅ node healthy. Your World-Tree is live."
  echo "   • with a domain in Caddyfile → https://your-domain"
  echo "   • before DNS → https://<your-vps-ip> (accept the self-signed cert warning)"
  echo "   Then add your node as a mirror on the main node: POST /api/endpoints (owner-auth)."
else
  echo "✗ health check failed. Logs:  docker compose logs node --tail 50"
  exit 1
fi
