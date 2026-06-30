# 🟡 DREAM BALLS — MASTER DEVELOPMENT DOCUMENT
## *Dream Seeds & High Potentials — Browser-Based Multiplayer VR*

> **Ingested 2026-06-30 into R&D.** Source: "Dream Weaver AI" master blueprint (Juna).
> Status: **reference blueprint — adopt CONCEPTS, reconcile to our real stack.** Do NOT fork the
> port-8080 `server.js` in this doc (we already surpass Keystone 0–2/4/5). See the reconciliation
> at the bottom + memory `[[dreamballs-master-keystones]]` for what is net-new vs. redundant, and
> the multiplayer-consistency analysis for the dreamball composer.

---

## REFERENCE GAME: Sky: Children of the Light

| Attribute | Detail |
|-----------|--------|
| Developer | **thatgamecompany** (Journey, Flower) |
| Engine | Custom in-house C++ |
| Dev Time | ~7 years (2012–2019), ~70–80 peak, $20M+ est. |
| Platforms | iOS, Android, Switch, PlayStation, PC |
| Key Missing Feature | No real-time voice (nonverbal emotes/candles) |

## OUR PROJECT: Dream Balls
Persistent multiplayer VR in the browser: real-time spatial voice · inventory chests (Dream Balls)
· item materialization (Dream Seeds) · item transfer (High Potentials) · seamless portals · AI-assisted
terminal dev.

## KEYSTONE ARCHITECTURE (priority order)
`KEYSTONE 0 (Server) → 1 (Space) → 2 (Voice) → 3 (Items) → 4 (Portals)`

### 🔑 KEYSTONE 0 — Dream Ball Server (always-on)
Sky term: Instance Orchestration Layer. Our tech: WebSocket / Node on the VPS. The doc ships a minimal
`ws` server on :8080 with `WELCOME / JOIN_ROOM / POSITION_UPDATE / ITEM_DROP / ITEM_PICKUP /
ROOM_TRANSFER`, `rooms: Map<roomId, Set<peerId>>`, `peers: Map<peerId,{ws,roomId,position}>`, and a
`broadcast(roomId,msg,excludeId)`. *(Reconcile: this is exactly what `server/ws/handler.js` already does
better — do not run a second server.)*

### 🔑 KEYSTONE 1 — Dream Ball Canvas (shared space)
Sky term: Streaming Level. Our tech: Three.js / WebGL / WebXR. Doc uses `importmap` three@0.160 module;
peers are spheres; local player a golden `SphereGeometry` emissive ball; WASD move; per-frame
`POSITION_UPDATE` over ws; camera lerp-follow. Classes: Scene, WebGLRenderer, PerspectiveCamera,
SphereGeometry, MeshStandardMaterial, GridHelper, Raycaster (pickup), Clock (delta-time).

### 🔑 KEYSTONE 2 — Dream Voice (spatial audio)
Sky term: NONE (our innovation). Our tech: WebRTC + Web Audio `PannerNode` (HRTF). Per-peer
`RTCPeerConnection` (stun:google), `ontrack` → `createMediaStreamSource` → `PannerNode`
(panningModel HRTF, distanceModel inverse, refDistance 1, maxDistance 30, rolloffFactor 1) →
destination; `audioCtx.listener` set to the local ball; panner positions updated each frame to
peer-minus-listener. *(We already have this as `lib/voice.js` — the ONE voice contract.)*

### 🔑 KEYSTONE 3 — Dream Seeds (inventory system)  ⟵ THE NET-NEW PART FOR US
Sky term: Cloud Save / Object Spawning. Our tech: IndexedDB + **CRDT event log** + WebSocket sync.
Item types: `3D_MODEL | TEXT_NOTE | MEDIA_LINK | AUDIO_CLIP | URL_BOOKMARK | IMAGE`.
Data model = `{ playerId, inventory:[{ itemId, type, name, data, thumbnail, acquiredAt, source }] }`.

**Transfer protocol (the gold — server-AUTHORITATIVE, single-owner):**
```
DROP:    client→server { ITEM_DROP, itemId, position, rotation }
         server validates item in sender inventory
         server broadcasts { ITEM_SPAWNED, objectId, itemId, position, owner:null }
PICKUP:  client→server { ITEM_PICKUP, objectId }
         server validates object exists + pickupable + player in range
         server transfers object data → new owner inventory
         server broadcasts { ITEM_REMOVED, objectId }
         server→new owner { INVENTORY_UPDATE, inventory:[...] }
```
**CRDT event log (conflict-free):** `Event { id:uuid, type:"ITEM_TRANSFER", from, to, itemId, timestamp }`;
**source of truth = replay all events in timestamp order.** Three.js: Raycaster (look-at item),
GLTFLoader (display model), Group (held item parented to hand).

### 🔑 KEYSTONE 4 — Dream Portals (world transitions)
Sky term: Streaming Level Transition / Server Handoff. Our tech: asset prefetch + room migration +
WebRTC renegotiation. Portal = emissive `TorusGeometry` + trigger volume. Sequence: proximity<5m →
prefetch target assets; enter volume → transfer; `ROOM_TRANSFER` → server migrates peer; fade-to-white
0.5s; load new geometry + reposition to entry; re-establish WebRTC with new room peers; fade-in 0.5s;
**inventory persists across transition (tied to player, not room).**

## TERMINOLOGY DICTIONARY (AI training seed)
- **dream_ball** — player avatar/identity container (Sky: Player Character) → emissive SphereGeometry.
- **dream_seed** — inventory item materializable into the world (Sky: spirit memory) → glTF parented to hand Group.
- **high_potential** — the moment a seed is dropped & available to another player (Sky: shared candle/gift) → ITEM_TRANSFER event in the CRDT log.
- **dream_realm** — a distinct multiplayer space connected by portals (Sky: realm) → THREE.Scene.
- **dream_portal** — seamless threshold between realms (Sky: portal gate) → TorusGeometry + trigger volume.
- **dream_voice** — spatial real-time voice (Sky: NONE) → WebRTC + AudioContext PannerNode (HRTF).

## AI SELF-REFERENCING SYSTEM (Dream Weaver)
An AI daemon in the terminal watching commits / terminal commands / error logs / the terminology dict;
builds a knowledge graph, tags with our terms, finds missing keystones; outputs next-phase code, bug
prediction, architecture suggestions, auto-docs. Seed prompt: *"You are the Dream Weaver… understand the
keystone architecture, terminology dictionary and priority order… generate code for the next keystone,
translate Sky patterns → browser, maintain the CRDT log as source of truth, respond in project terms."*
*(Reconcile: this is our Merlin + POEM + BOOP + Archimedes + the /devterm console — already partly real.)*

## DEVELOPMENT PHASES (doc's own checklist)
0 Server · 1 Canvas · 2 Voice · 3 Seeds · 4 Portals · 5 VR (WebXR + hand tracking) · 6 AI Weaver.

## PROJECT MANTRA
> Dream Balls hold Dream Seeds. Dream Seeds become High Potentials when shared.
> The Dream Weaver guides the keystones. Phase by phase, realm by realm.

## REFERENCES
thatgamecompany.com · thatskygame.com · threejs.org/docs · immersiveweb.dev · webrtc.org ·
MDN PannerNode · crdt.tech · MDN IndexedDB.

---

## ═══ RECONCILIATION TO OUR REAL STACK (the important part) ═══
*(authored alongside ingest — what to take, what to refuse, what's net-new)*

| Keystone | Doc proposes | We already have | Verdict |
|---|---|---|---|
| 0 Server | fresh `ws` on :8080, naive broadcast | `server/ws/handler.js` (join-room/player-move/room-object-sync, **conn caps, per-socket rate-limit, monotonic move-seq, SF3 persistence/replay**) | ✅ **we surpass it — DO NOT fork a 2nd server.** Reuse handler.js. |
| 1 Space | sphere peers, per-frame pos | `net.js` + `avatar.js` + the scapes (throttled `player-move`, interp) | ✅ have it (better: throttled+interpolated). |
| 2 Voice | WebRTC + PannerNode HRTF | `lib/voice.js` — the ONE spatial-voice contract | ✅ have it. |
| 3 Items | **server-authoritative DROP/PICKUP + CRDT event log + player inventory** | broadcast-echo `room-object-sync` (kinds: ball/sky/wish/node/…), **claim/release = visual lock only**, SF3 = LWW persistence | ⚠️ **NET-NEW & the real gap.** See consistency analysis below. |
| 4 Portals | prefetch + room migration + voice continuity | `lib/doors.js` + `portals.js` (PM1) | ✅ mostly; *prefetch + voice-continuity-across-portal* are upgrades worth taking. |
| 5 VR | WebXR + hands | `spectralhands`/`handinput`/`wristpalette` + WebXR | ✅ have it. |
| 6 AI Weaver | codebase-watching dev daemon | Merlin (real Claude API) + POEM + BOOP + Archimedes + /devterm | ◐ partly real; the "watches commits/errors, maintains CRDT log" framing is a useful north-star. |

**Refuse:** the port-8080 `server.js`, the `importmap` three@0.160 module path (we are r128 CDN globals),
running a parallel signaling server. (Same lesson as `[[node-vr-swisscheese]]`/`[[webxr-sandbox-rnd]]`:
engines don't port, concepts do.)

**Take (in priority): the Keystone-3 consistency model** — server-authoritative single-owner transfer +
an event log as source of truth — and **player-owned inventory that persists across portals** (a new axis
vs. our scape-owned objects). This is the spine the **dreamball composer** (`/dreamballforge`) needs to
share/trade composed balls without duplication or lost edits.


## ═══ SHIPPED (safe relative slice, 2026-06-30) ═══
Keystone-3 **server-authoritative single-owner transfer + append-only event log** (`server/ws/transfer-store.js`, `dream-transfer` verb in handler.js — `a40ead6`) + the **Dream Seed / High Potential** client (`lib/dreamseeds.js` in /dreamballforge — `28ead71`): drop a seed, point it to pick up, server arbitrates ONE owner (no dupe), winner gets a player-owned localStorage inventory. Proven by 2-socket race tests. **Owed:** eyes on a screen + the bigger follow-ons (rich inventory UI, true cross-portal carry, event-log replay-on-join).
