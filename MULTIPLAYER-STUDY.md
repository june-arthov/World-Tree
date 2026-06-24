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
