# 🌳 Fork your own World-Tree node (self-host kit — SN4)

Run your OWN World-Tree OS metaverse node on your OWN VPS. This is the sovereign half of plan 56: a node
anyone can run means **no single chokepoint** — block one, the tree still grows on a hundred others.

## What this runs (and what it deliberately does NOT)
- ✅ The **public metaverse node**: `server.js` + `server/**` + `public/**` — rooms, multiplayer WS, WebRTC
  voice signalling, GLB scapes, the whole browser client.
- ❌ **NOT** the `devterm` (that's a root shell behind ttyd on the prod box — it is not part of the app and
  is not shipped here). ❌ **NOT** the `web/` SvelteKit stack. ❌ **NOT** any host nginx/systemd.

So you get the metaverse, not the prod box's admin surfaces. Good — that's the point.

## Quick start
```bash
git clone <this repo>
cd <repo>/selfhost
./deploy.sh          # installs nothing on the host except containers; creates .env; builds; health-checks
```
That's it. `deploy.sh` copies `.env.example → .env` (every key optional — it runs with none of them),
builds the image, starts `node` + `caddy` (auto-TLS), and waits for `/api/health`.

- **With a domain:** edit `Caddyfile`, replace `node.example.com` with yours → Caddy fetches a Let's Encrypt
  cert automatically → `https://your-domain`.
- **Before DNS:** the `:443` self-signed fallback serves immediately → `https://<your-vps-ip>` (accept the
  cert warning — this is the same "direct IP" manual fallback the client's SN3 failover offers).

## Configure (optional)
Everything in `.env` is optional and degrades gracefully:
| key | enables | blank = |
|---|---|---|
| `ANTHROPIC_API_KEY` | real Merlin AI | Merlin canned/offline |
| `LLM_BASE_URL`/`LLM_KEY`/`LLM_MODEL` | sovereign brain (DeepSeek etc.) | no brain |
| `SUPABASE_*` | accounts/login | guest-only |
| `TURN_HOST`/`TURN_SECRET` | reliable voice behind strict NAT | P2P only |
| `GUEST_ROOM_PASSWORD` | guest phrase (default `worldtree`) | — |

## Join the mesh (SN3 failover)
Once your node is up, register it as a **mirror** on the main node so blocked visitors fail over to yours:
```bash
curl -X POST https://xibudojo.com/api/endpoints \
  -H "Authorization: Bearer <owner-token>" -H "Content-Type: application/json" \
  -d '{"primary":"https://xibudojo.com","mirrors":["https://your-domain"]}'
```
Then add your host to the `ALLOWLIST` in `public/farmforge/lib/failover.js` (auto-failover only trusts
allow-listed hosts — a served manifest can never redirect visitors to an untrusted host). Full federation
(auto-discovery + presence sync) is SN6.

## Security (self-hoster's responsibility)
- Keep your owner password strong: `/api/terminal/execute` runs shell **as the container user** and is
  **owner-auth-gated** — never expose it unauthenticated, never run the container as root on the host.
- Never commit your `.env`. Put the node behind Caddy's TLS (or your own) — no plaintext.
- This is defensive anti-censorship + self-ownership (OONI/Tor/IPFS lineage), not evasion for harm. Respect
  your local law.

## Ops
```bash
docker compose logs node --tail 50     # app logs
docker compose restart node            # restart
docker compose pull && ./deploy.sh     # update
docker compose down                    # stop (volumes wt-data/wt-workspace persist)
```
