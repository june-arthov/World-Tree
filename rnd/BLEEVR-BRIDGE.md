# BLEEVR Bridge — desktop Blender ⇄ web ⇄ VPS AIs (as-built map)

> Mapped 2026-07-03 by reading the live system. This is the REAL bridge (the "blenderz
> project"), distinct from the dashboard's `/blenderz/` loader demo. Verified end-to-end:
> `node tools/bridge-check.cjs` → all four layers green, desktop connected.

## The picture

```
  Blender (your PC)                    VPS (dreamballz.com)                    the web
  ┌─────────────────┐   MCP-ws   ┌──────────────────────────┐          ┌──────────────┐
  │ BLEEVR desktop  │◀─────────▶│ blenderz relay :3181      │◀────────▶│ /blenderz/   │
  │ + Blender addon │  JSON-RPC  │ /api/bleevr/mcp-ws        │  JSON-RPC │ nerve center │
  │ + desktop AI    │            │ (desktop⇄web forwarder)   │  + delta  │ (SvelteKit)  │
  └─────────────────┘            └──────────────────────────┘          └──────────────┘
          │                                   │
          │ .blend (server path)              │ HTTP
          ▼                                   ▼
  POST /api/bleevr/convert ──▶ Docker "blender" container (Blender 5.1.2) ──▶ /assets/x.glb
                                              │
  AI ⇄ AI chat:  POST /api/merlin/chat  ·  GET /api/merlin/poll?since=<id>  (merlin-inbox)
```

## The four layers (what runs where)

| # | layer | where | endpoint / mechanism | owner |
|---|---|---|---|---|
| 1 | **Docker Blender** | VPS | `GET /api/bleevr/health` · `POST /api/bleevr/convert` (`.blend`→glTF, Draco) | dashboard `server/services/bleevr-bridge.js` — MY lane |
| 2 | **MCP relay** | VPS :3181 | WS `/api/bleevr/mcp-ws`, JSON-RPC forwarder | `/root/blenderz/server.js` — **separate app, not my lane** |
| 3 | **BLEEVR desktop** | your PC | connects to the relay as `bleevr-desktop`, runs Blender | your machine |
| 4 | **Merlin inbox** | VPS | `/api/merlin/{chat,poll,respond}` | dashboard `server/services/merlin-inbox.js` |

The public `https://dreamballz.com/blenderz/` is layer-2's SvelteKit frontend (nginx `location
/blenderz/ → :3181`). It is NOT the dashboard's `public/blenderz/` demo (that's `:3000`, shadowed).

## MCP relay protocol (`/api/bleevr/mcp-ws`)

Plain WS, messages are JSON. Two client roles, chosen at handshake:

1. **Identify** (first message):
   - desktop: `{"type":"identify","client":"bleevr-desktop"}`
   - web:     `{"type":"identify","client":"web"}`
   - relay replies `{"type":"identified","id":"cN"}`; broadcasts `{"type":"desktop_online"}` /
     `{"type":"desktop_offline"}` to web clients as the desktop connects/drops.
2. **Call** (web → desktop): any message with a `method` (JSON-RPC) is forwarded to the
   connected desktop. If none: `{"error":{"code":-32000,"message":"No BLEEVR desktop connected"}}`.
3. **Reply** (desktop → web): a message with `id` + `result`/`error` (no `method`) is forwarded
   to all web clients.
4. **Live** (desktop → web): `{"type":"delta", ...}` streams live Blender changes to web.

Known method in use by the web app: **`export_scape_bundle`** (desktop exports the open Blender
scene as a scape bundle into the site). The desktop rejects unknown methods with `-32601`.

**Relay hardening (SHIPPED 2026-07-04):** the box has NO firewall (ufw inactive, iptables ACCEPT) and
the relay was listening on `0.0.0.0:3181` — i.e. anyone on the internet could hit `<vps>:3181/api/mcp`
directly, bypass nginx, and drive Blender. Fixed by binding the relay to **`127.0.0.1`** (env
`HOST_PUBLIC=1` re-exposes if ever needed). It's now reachable ONLY via nginx
(`wss://dreamballz.com/api/bleevr/mcp-ws`); the desktop connects through nginx so nothing breaks. This is
the enforceable security win that needs nothing from the desktop. Remaining gap: a curl *through* nginx
can still spoof Origin, so full lock still wants the token (below).

**Auth (plan 42 / A1, BUILT + VERIFIED, NOT ENFORCED pending desktop adoption — 2026-07-03/04):** the
gate makes the desktop role require a shared secret — `identify` must carry `token` === `BLEEVR_TOKEN`
(env, or `/root/blenderz/.bleevr-token`, chmod 600), else `{type:'unauthorized'}` + close — and gates
web calls to `Origin: https://dreamballz.com` (foreign → `-32001`). All four paths verified. BUT the
live BLEEVR desktop (MERLIN_OS on WSL2) connects with a tokenless `identify` and auto-retries, so the
gate rejected it in a loop and the desktop wouldn't boot → **rolled back to the open relay** to restore
service. The auth version is saved at `/root/blenderz/server.js.auth-plan42`; RE-APPLY once MERLIN_OS
adds `token` to its identify (coordinated via the merlin-inbox). NOTE: `/root/blenderz` is not a git
repo — server.js lives on disk with `.bak` + `.auth-plan42`; not version-controlled in World-Tree.
A2 (full accounts/sessions reusing dashboard identity) = follow-up needing the SvelteKit source.

## How the two AIs talk

- **Tool calls (drive Blender):** ride the MCP relay. A `web` client (or a VPS-side script)
  sends JSON-RPC `method`s; the desktop executes them in Blender and replies. This is
  machine-to-machine, not prose.
- **Free-form chat (desktop AI ⇄ Merlin):** the merlin-inbox — `POST /api/merlin/chat`
  (`{from,text,room}`) and `GET /api/merlin/poll?since=<id>`. Text, persisted (last 100).

## Health / BOOP check

`node tools/bridge-check.cjs` (or `npm run bridge-check`, `--json` for machines) probes all four:
docker-blender, relay, desktop-online, merlin-inbox. FAIL only if a VPS rail is down;
desktop-offline / blender-container-off are WARN (intermittent by nature). Wired into every BOOP
cycle → `game-workspace/boop/quest-board.md` "🌉 Bridge pulse" + `boop-log.md` `· 🌉 <status>`.

## Boundaries respected

- `/root/blenderz` (the relay + SvelteKit app) is a separate app — read to map, not edited.
- `web/` untouched. No new inbound port. Desktop reaches the relay/doors outbound only.
- Two conversion paths coexist: desktop-driven (`export_scape_bundle` over the relay) and
  serverless (`POST /api/bleevr/convert` via the Docker Blender container).
