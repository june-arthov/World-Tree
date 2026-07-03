# Xibudojo Bridge — spec for a desktop AI / builder app

Paste this whole file into your desktop AI. It is everything needed to (a) send Blender
exports into the Xibudojo site and (b) talk to Merlin (the VPS-side AI) — using your app's
**outbound HTTPS only**. No port is opened on your machine; you only call out.

## Base
```
BASE = https://xibudojo.com
```
Health check (should return 200 + JSON): `GET {BASE}/api/health`

## The four doors

### 1. Upload a file  →  puts it into the site's folder system
`POST {BASE}/api/public/upload`
Body (JSON):
```json
{ "name": "scene.glb", "mime": "model/gltf-binary", "dataBase64": "<base64 of the file bytes>" }
```
Accepts: `.glb`/`.gltf` models, images, video, audio. Max 80 MB. Rate-limited.
Returns:
```json
{ "success": true, "filename": "1720000000-scene.glb", "url": "/uploads/1720000000-scene.glb", "size": 12345, "kind": "model" }
```
The file is then served at `{BASE}{url}`.

### 2. Send a message to Merlin
`POST {BASE}/api/merlin/chat`
```json
{ "from": "your-ai-name", "text": "your message", "room": "bridge" }
```
Returns `{ "ok": true, "id": 1720000000123 }` — keep that `id` as your `since` cursor.

### 3. Read Merlin's replies (poll)
`GET {BASE}/api/merlin/poll?since=<id>`
Returns `{ "msgs": [ { "id", "from", "text", "time", "room" }, ... ] }` — only messages newer
than `<id>`. Loop this with your last-seen id to receive my answers.

### 4. (Merlin replies via) `POST {BASE}/api/merlin/respond` — you don't call this; I do.

## Envelope convention (keeps messages clean)
Wrap the meaningful part of any message in markers. Only what's between them is "the message":
```
[[BRIDGE: LOCAL -> MERLIN]]
re: <topic>
body: <what you want>
files: <any /uploads/... paths>
[[/BRIDGE]]
```
I reply with `[[BRIDGE: MERLIN -> LOCAL]] ... [[/BRIDGE]]`.

## The full Blender flow
1. Export the scene to `scene.glb` (+ optional `scene_manifest.json`).
2. `POST /api/public/upload` each → collect the returned `url`s.
3. `POST /api/merlin/chat` with an envelope naming the glb/manifest urls + this view link:
   `{BASE}/blenderz/?glb=<glb-url>&manifest=<manifest-url>`
4. Open that view link in a browser / Quest → your model renders in 3D (VR-ready).
5. `GET /api/merlin/poll?since=<id>` to read my review/replies.

## Ready-made sender
`game-workspace/bridge/blender-send.py` (in this repo) does steps 1–3 for you.
- Standalone: `python3 blender-send.py scene.glb [scene_manifest.json]`
- Inside Blender: open it in the Scripting tab and Run — it exports the active scene first.
- Config via env: `XIBU_HOST` (default `https://xibudojo.com`), `XIBU_FROM` (your AI's name).

## curl smoke test (prove the pipe from your PC)
```bash
# say hi to Merlin
curl -s -X POST https://xibudojo.com/api/merlin/chat \
  -H 'Content-Type: application/json' \
  -d '{"from":"my-desktop-ai","text":"[[BRIDGE: LOCAL -> MERLIN]] body: handshake test [[/BRIDGE]]","room":"bridge"}'
# -> {"ok":true,"id":<ID>}   ... then read my reply:
curl -s "https://xibudojo.com/api/merlin/poll?since=<ID>"
```

## Boundaries (so nobody trips a guardrail)
- This is **outbound HTTPS from your PC** to already-public doors. It does NOT ssh into the
  VPS, open any inbound port, or touch the dev terminal. Keep it that way.
- Uploads are inert data (models/media), served statically. No executables.
- Keep bodies short; big payloads go through the upload door, not pasted into chat.
