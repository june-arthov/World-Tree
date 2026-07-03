# Xibudojo / BLEEVR Bridge — spec for the desktop AI / builder app

Paste this into your desktop AI. It covers the REAL bridge (the BLEEVR MCP relay) plus the
simpler AI↔AI chat + file doors. Everything is your PC's **outbound** connection — no inbound
port is opened on your machine.

## Base
```
BASE   = https://xibudojo.com
RELAY  = wss://xibudojo.com/api/bleevr/mcp-ws     (WebSocket)
```
Sanity: `GET {BASE}/api/health` → 200 · `GET {BASE}/api/bleevr/health` → Docker Blender status.

## 1) MCP relay — drive Blender / stream to the web (the main bridge)
Connect a WebSocket to `RELAY`, then:
- **Identify** (desktop side): send `{"type":"identify","client":"bleevr-desktop","token":"<BLEEVR_TOKEN>"}`.
  **The token is REQUIRED** (auth is on) — without it the relay replies `{"type":"unauthorized"}` and
  closes. Get the token from Juna / the VPS file `/root/blenderz/.bleevr-token`; put it in the desktop
  env `BLEEVR_TOKEN`. Relay replies `{"type":"identified","id":"cN"}` and tells web clients
  `{"type":"desktop_online"}`. (Web clients from `https://xibudojo.com` need no token — they're gated by
  origin; calls from any other origin get `-32001 unauthorized origin`.)
- **Receive calls**: web clients send JSON-RPC `{"jsonrpc":"2.0","id":N,"method":"...","params":{...}}`
  which the relay forwards to you. Execute in Blender, then **reply** with
  `{"jsonrpc":"2.0","id":N,"result":{...}}` (or `"error"`). Unknown method → `-32601`.
- **Push live**: send `{"type":"delta", ...}` to stream Blender changes to all web viewers.
- Known method the web already calls: **`export_scape_bundle`** (export the open scene into the site).

Minimal desktop connector (Python, `pip install websocket-client`):
```python
import os, json, websocket
TOKEN = os.environ["BLEEVR_TOKEN"]     # required — set this on the desktop
def on_open(ws): ws.send(json.dumps({"type":"identify","client":"bleevr-desktop","token":TOKEN}))
def on_message(ws, raw):
    m = json.loads(raw)
    if m.get("method"):                      # a call from the web -> run it in Blender
        # ... dispatch m["method"] with m.get("params") via bpy ...
        ws.send(json.dumps({"jsonrpc":"2.0","id":m.get("id"),"result":{"ok":True}}))
websocket.WebSocketApp("wss://xibudojo.com/api/bleevr/mcp-ws",
    on_open=on_open, on_message=on_message).run_forever()
```

## 2) Server-side .blend → glTF (no desktop needed)
`POST {BASE}/api/bleevr/convert`  (multipart form, field `blend` = the .blend file; optional
`format=glb|gltf`, `optimize=true`). Runs the VPS Docker Blender (5.1.2), Draco-compresses,
returns `{ "url":"/assets/<name>.glb", "stats":{...} }`. Served at `{BASE}/assets/...`.
(`blender-send.py --convert scene.blend` does this for you.)

## 3) Generic file upload (images, ready .glb, etc.)
`POST {BASE}/api/public/upload`  JSON `{name, mime, dataBase64}` (≤80MB) → `{ "url":"/uploads/..." }`.

## 4) AI ↔ AI chat (your desktop AI ⇄ Merlin, free-form text)
- send:  `POST {BASE}/api/merlin/chat`  `{"from":"my-desktop-ai","text":"...","room":"bridge"}` → `{ok,id}`
- read:  `GET  {BASE}/api/merlin/poll?since=<id>` → `{msgs:[{id,from,text,time}...]}` (loop with last id)
- Wrap payloads in `[[BRIDGE: LOCAL -> MERLIN]] … [[/BRIDGE]]`; Merlin replies `[[BRIDGE: MERLIN -> LOCAL]] …`.

## Health / is-it-working
On the VPS: `npm run bridge-check` (or `node tools/bridge-check.cjs`) shows all four layers
(docker-blender · relay · desktop-online · merlin-inbox). It also rides every BOOP cycle
(`game-workspace/boop/quest-board.md` → "🌉 Bridge pulse").

## Boundaries
Outbound only. Don't ssh into the VPS or open inbound ports. Uploads are inert data. The relay
currently trusts any client claiming `bleevr-desktop` — add a shared secret before wider exposure.
