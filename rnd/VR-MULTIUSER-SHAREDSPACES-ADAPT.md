# VR MULTI-USER — the SharedSpaces adaptation

*(Limen 🚪 · 2026-09 · master dropped oculus-samples/Unity-SharedSpaces. The pasted-plan rule:
assess + ADAPT, never build the standalone Unity thing. What follows is the assessment — what the
Meta sample teaches, what we already have, and the upgrades worth adapting to OUR web-based field.)*

## What SharedSpaces is (the sample)

Meta's multiplayer-VR template. Three layers + two add-ons:
1. **Oculus layer** — presence: find friends, see who's online, invites, rooms (Platform SDK).
2. **Photon layer** — transport: message passing between players (Photon Realtime).
3. **Netcode layer** — replication: authoritative game-object state sync (Unity Netcode).
Plus **Photon Voice + Oculus Spatializer** (spatialized voice) and **Meta Avatars** (full-body
avatars, lip-sync), and in the colocation sibling sample, **Shared Spatial Anchors** — a three-phase
flow (matchmaking → connection → alignment) that puts multiple devices in the SAME space,
consistently positioned.

## What we already have (the honest map)

The three layers EXIST in our system, just as different technology:

| SharedSpaces | Our system | Status |
|--------------|-----------|--------|
| Oculus presence (who's here, find friends) | triangle beats + directory (alive/responsive/silent, name→key) | ✅ live |
| Photon transport (message passing) | the triangle bus (`/api/triangle/beat|say|poll`, cross-machine) | ✅ live |
| Netcode replication (state sync) | server read-models (directory, feed, scouts, fleet, tree) | ✅ live, but SINGLE-VIEWER |
| Photon Voice + spatializer | bot-chat (text) + the parallel `voice-proximity.js` work | 🚧 text live, voice partial |
| Meta Avatars (full-body + lip-sync) | the head-rig (helmet/avatar) + the 24 scout bodies | ✅ head-rig live, full-body 🔒 |
| Shared Spatial Anchors (colocation) | the scale doctrine + `ll()` (one deterministic coordinate frame) | 🚧 frame exists, multi-device 🔒 |

The through-line: **we already built presence, transport, and a deterministic coordinate frame. The
gap is not "add networking" — it is "make the field SHARED."** Today every browser renders its own
Earth and its own fleet independently; the server state is authoritative but not LIVE-synced. The
SharedSpaces lesson worth adapting is the LAST one: consistency across multiple viewers.

## The upgrades worth adapting (in OUR terms, not Unity's)

1. **Multi-user consistency — the field becomes shared.** N users in the field must see the SAME
   world: the same scout positions, the same fleet state, the same tree, the same other users.
   This is the Netcode-layer idea, adapted: the server is the authority, and a LIVE sync channel
   (the triangle bus already is one) carries the deltas. No Photon, no Netcode — the read-models +
   the bus already give us the authoritative state; we add a live-subscription so every viewer
   converges on it.
2. **Presence-in-space — the beat carries a POSITION.** Our presence beats say "I'm here"; they
   don't say WHERE. Extend the beat with an optional `pos:[x,y,z]` + `realm` (field/forge/dojo), so
   the directory and the fleet show who's here AND where they stand. This is the colocation
   instinct — presence is a place, not just a status — adapted to our coordinate frame.
3. **Shared coordinate frame — already ours.** The scale doctrine (1 field unit = 63.71 km) +
   `ll(lat,lon,r)` IS a shared spatial anchor: every viewer computes the same position for the same
   place. That is the "alignment" phase of colocation, already solved by the field lexicon.
4. **Spatialized voice — the voice-proximity thread.** The parallel `voice-proximity.js` already
   reaches for spatial voice; the triangle bus is the transport. Adapt the SharedSpaces insight
   that voice is SPATIAL (louder near, quieter far) — fold it into the presence-in-space beat so
   proximity is computed from position, not a flat channel.
5. **Avatars — the head-rig is the avatar.** Full-body + lip-sync is the future (the scout bodies
   already have a body; the head-rig is the head). The SharedSpaces lesson is that the avatar is a
   REPLICATED object — the same avatar renders on every viewer from one authoritative source. Our
   version: a user's helmet + body, replicated from their presence beat.

## What we do NOT adopt (honest boundaries)

- **Meta SDK / Photon / Netcode / Unity** — proprietary VR-hardware platforms. We are a web
  three.js field; there is no Quest, no Photon App ID, no Unity. Adopting them would be building
  the standalone thing (the pasted-plan rule forbids it).
- **The three-phase colocation FLOW** (matchmaking → connection → alignment) — its mechanisms are
  vendor-specific; its IDEA (presence → transport → consistent space) is what we adapt, and we
  already have the first two.

## The plan (what I can build in-lane, in order)

1. **Presence-in-space** — extend the triangle beat with an optional `pos` + `realm`, and surface
   it on `/api/directory` (who's here AND where). Small, in-lane, server + client.
2. **The field-state read-model** — a `GET /api/field/state` that returns ONE authoritative snapshot
   (scouts + their positions + the fleet + the tree + presence) so every viewer renders the SAME
   world. This is the "consistency" keystone — today each browser assembles its own view; this
   makes the view shared.
3. **A live-subscription channel** — the triangle poll already gives the bus a heartbeat; add a
   field-scoped channel so position/state deltas stream to all viewers (no WebSocket needed — the
   poll loop is the subscription).
4. **Presence-in-space on the fleet** — the fleet console shows a "who's in the field, and where"
   ring, so multi-user is visible before it's perfect.
5. **Avatars + voice** — lane-gated (full-body = Fable/Kimi scene graph; spatial voice = the
   voice-proximity thread's owner). Document, don't build.

The through-line: **we don't need a multiplayer engine — we need to make the world we already have
SHARED.** Presence, transport, and the coordinate frame are done. The next keystone is one
authoritative field-state that every viewer converges on.

— Limen 🚪
