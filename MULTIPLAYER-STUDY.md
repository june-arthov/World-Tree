# MULTIPLAYER-STUDY.md — what the rooms do, what /dojo & /egg should harvest

Studied 2026-06-24: multiplayer / voice / interaction across the existing rooms
(sovrians-box, ballroomxr, dingaverse) vs the new `/dojo` + `/egg`. Findings + ranked
upgrades. Archimedes' read.

## The three multiplayer stacks (they coexist)
1. **dashboard custom-WS** (`server/ws/handler.js`) — the room system + `/dojo`. Hand-rolled,
   relay-style (server forwards messages; clients are authoritative over their own state).
   Rich protocol (below). **This is what /dojo uses and /egg should.**
2. **Colyseus** (`/root/colyseus-server`, `DingaverseRoom`, pm2 `colyseus`) — a real
   *authoritative* schema-synced framework, used by the dingaverse. Heavier, stronger
   consistency. Separate stack — a migration target, not a quick port.
3. **dingdong-cabinet** (`/root/dingdong-cabinet`, pm2 `dingdong`) — a SvelteKit app, its
   own thing.

## The gap — /dojo & /egg use ~30% of the dashboard WS protocol
Server already supports, and the **rooms (app.js) use**, but /dojo+/egg DON'T:
| feature | server msg | rooms use it | /dojo | /egg |
|---|---|---|---|---|
| move + presence | `player-move` | ✓ | ✓ | ✗ (no MP at all) |
| voice (WebRTC) | `voice-*` | ✓ **spatial** | ✓ flat | ✗ |
| **emotes** | `player-emote` | ✓ | ✗ | ✗ |
| **room chat** | `room-chat` (+@merlin) | ✓ | ✗ | ✗ |
| **collab object edit** | `room-object-claim/sync/release` | ✓ | ✗ | ✗ |
| **whiteboard** | `whiteboard-*` | ✓ | ✗ | ✗ |
| **avatar config** | `avatar-update` | ✓ | ✗ | ✗ |
| HDRI/env | `room-hdri-set` | ✓ | ✗ | ✗ |

## The marquee harvest — SPATIAL VOICE (app.js, ready to port)
The rooms position each peer's voice in 3D via WebAudio:
`ctx.createMediaStreamSource(stream) → PannerNode(HRTF, inverse, ref/max/rolloff) → destination`,
panner moved to the peer's avatar position each frame, listener at the camera. Tunable
(refDistance/rolloff/maxDistance/HRTF, saved to localStorage). `/dojo` currently fakes it
with `audio.volume = 1/dist`. **Porting this = real binaural presence.**
⚠ Needs on-headset audio testing (WebRTC→WebAudio has a muted-pump quirk + autoplay/resume
on gesture) — do NOT swap the working flat voice blind.

## Ranked upgrades
1. **Spatial voice in /dojo** (port app.js PannerNode) — biggest immersion win. Test audio live.
2. **Multiplayer in /egg** (it has none) — the shared workspace should be co-walkable.
   Port /dojo's connectMultiplayer; per-scape presence via `animState=_mapName`; needs a
   `world-tree-egg` room (meta + restart).
3. **Collaborative object edit** (`room-object-claim/sync/release`) in /egg — grab a node,
   peers see your colour claim it + it moves. The editable-multiuser-UI best-practice.
4. **Emotes** (`player-emote`) — cheap social win. **DONE this round in /dojo.**
5. **Room chat** (`room-chat`, +@merlin) in /dojo — text + summon Merlin.

Each harvest reuses the existing server — no new infra. Colyseus migration is a separate,
bigger decision (authoritative sync) if/when consistency demands it.

## Guest multiplayer (2026-06-24) — the fix for "no connection"
Root cause: the WS server **required Supabase login**; `/egg` + `/dojo` VR users aren't
logged in, so they never joined a room (sovrians-box "worked a week ago" because those
users WERE logged into the dashboard). Fix = a **guest room-password path**:
- `{type:'auth', guest:true, password}` → sandboxed guest (random id, **no dashboard data**,
  room/voice messages only, `world-tree*` rooms only). Password: `GUEST_ROOM_PASSWORD` env
  (default `worldtree`). Verified: good pw → join; bad pw → auth-failed; init carries no secrets.
- `/egg` + `/dojo` clients: token-auth if logged in, else **auto guest-auth** → join
  `world-tree-dojo` → glowing-ball peers, per-scape presence (animState = scene/_mapName).
- Single room (`world-tree-dojo`), scene chosen client-side (scape/scene), presence gated
  per-scene = "single room + password, spawn in a scene of choice."

### OpenXR multiplayer — references / upgrade paths
- **Our stack** (kept): WebXR (three.js r128) + a **WS relay** (clients authoritative over own
  pose; server broadcasts). Lightest, already works once auth is solved (now via guest).
- **Authoritative option:** Colyseus (`/root/colyseus-server`, DingaverseRoom) — schema-synced
  rooms, server-authoritative. Use if we need anti-cheat / strict consistency. (github.com/colyseus/colyseus)
- **Other OSS references:** Networked-Aframe (naf) for WebXR presence patterns; Croquet/
  Multisynq for deterministic shared state; LiveKit/mediasoup for scalable voice SFU (vs our
  P2P mesh). Adopt only if scale demands.
- **Scene consistency rule:** one room = presence channel; scene/scape carried in `animState`;
  peers render only when `peer.animState === my scene`. Portals re-gate on swap.
