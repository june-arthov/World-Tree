# WORLD-DOORS.md — uniting the scenes + one consistent avatar (hands/heads)

Studied 2026-06-24. How the separate project scenes become one connected world, and
how every player sees every other player's **spectral-blue hands + heads** consistently
across them. Two layers: **navigation** (doorways, shipped) and **protocol** (one avatar
wire-format, the real unification — phased below).

## The scenes (what they actually are — be honest, they are different stacks)
| scene | URL | stack | multiplayer | avatar |
|---|---|---|---|---|
| 🥚 **Eggshell** (HUB) | `/egg` → `/noda/egg/` | three r128 + guest-WS | ✓ guest-WS, `xr` rig | head+eyes+jaw+hands |
| 🥋 **Dojo** | `/dojo/` | three r128 + guest-WS | ✓ guest-WS (same room) | colored balls + head-look |
| 💃 **DingDong Ballroom** | `/dingdong/ballroom.html` | SvelteKit + **Colyseus** | ✓ authoritative (separate) | its own |
| 🔷 **Tetrahexel** | `/scape/tetrahexel/` | three r128 | (none yet) | — |
| 📦 **Sovrian's Box** | dashboard room `sovrians-box-room` | app.js + dashboard-WS (**login**) | ✓ but login-gated | app.js avatar system |
| 🏠 **Landing** | `/` | dashboard SPA | — | — |

**The hard truth:** these are 4 different apps with 3 different multiplayer stacks
(guest-WS / Colyseus / dashboard-WS-with-login). A doorway between them is a *navigation* —
you leave one presence channel and join another. You do NOT automatically see each other
across a ballroom↔egg hop. Uniting them for-real = converging on ONE avatar protocol +
ONE presence channel. That is the work, phased below.

## Layer 1 — World Doors (SHIPPED, commit 6527f1d)
The Eggshell is the **hub**. A back-arc ring of glowing doorways (`WORLDS[]` →
`setWorldDoors()` / `goWorld(url)` in `/noda/egg/index.html`) flies you to each scene;
walk through or point+trigger; fade then `location.href`. `/dojo` HUD has a `🥚 egg`
return link; `/start` is the shared front-door hub. Fixed the `/egg` 404 (alias →
`/noda/egg/`). This makes the worlds *feel* one ring — cheap, works now.

## Layer 2 — ONE avatar protocol (the consistent hands/heads)
**Canonical wire-format** (already live in egg+dojo, rides `player-move.xr`, server
forwards verbatim — no protocol change):
```
player-move { position, rotation:{x:pitch,y:yaw,z}, animState:<scene/scape>, xr:{
  p: pitch,                 // head nod  → peer head.rotation.x
  m: mouthVolume 0..1,      // mic RMS   → peer jaw.position.y (flapping block jaw)
  h: [ handL[], handR[] ]   // each = [[x,y,z]...] offsets from head: wrist + 5 fingertips
}}                          // hand-tracking → 6 pts/hand; controllers → 1 pt/hand
```
Rule that makes presence consistent: **one room = one presence channel**
(`world-tree-dojo`, guest pw `worldtree`); **scene carried in `animState`**; a peer is
rendered only when `peer.animState === myScene`. Walk a door inside the channel → you
stay present and keep seeing the same hands/heads. This is why egg↔dojo already share
presence and ballroom does not.

**To make hands/heads consistent EVERYWHERE**, each scene must (a) speak this `xr` schema,
(b) join the same guest-WS room, (c) render peers with the same rig (head+eyes+jaw+hands).
egg+dojo do; sovrians-box (app.js) uses a different avatar system; ballroom is Colyseus.

## RALPH PLAN — unite the discoveries (ordered, each ships+verifies on a headset)
- **P1 ✓ World Doors + /egg alias** (6527f1d) — the hub ring + return links.
- **P2 — VERIFY presence (the unwalked bath).** Two headsets, both `/egg?v=...`,
  controllers DOWN, read the status HUD: confirm `2 peers · hands✓`. Nothing below
  matters until this is seen once. (Archimedes: show me the bath.)
- **P3 — Shared avatar module.** Extract the egg rig (`ensurePeer`/`movePeer`/`interpPeers`
  + the `xr` schema) into `public/js/world-avatar.js`; have `/dojo` import the SAME module
  so head/jaw/hands render identically. One source of truth for the spectral-blue rig.
- **P4 — Sovrian's Box deep-link + protocol port.** Add `#room/<slug>` auto-join to the SPA
  router (door stops dead-ending at `/#dashboard`); port the `xr` rig into app.js rooms so
  Box players show the same hands/heads. (Box is login-gated — guests still can't enter; note it.)
- **P5 — Tetrahexel presence.** Wire guest-WS + world-avatar into `/scape/tetrahexel/`.
- **P6 — Ballroom bridge (decision, not a quick port).** Colyseus is authoritative + separate.
  Either (a) keep it standalone behind a one-way door, or (b) bridge its presence to the
  guest-WS channel. Likely (a) until scale/consistency demands the migration.
- **P7 — Spatial voice across the channel** (port app.js PannerNode) so the jaw's owner is
  also *heard* from their position — same channel, real binaural presence. Test audio live.
- **P8 — Hand polish:** pinch-gesture select from `XRHand`; edit-mode hand shader (VRPLAY
  `spectral blue hands` when access granted); GLB heads + eye-blink/IK (Dr XR queue).

## OSS references for OpenXR multiplayer (kept lightweight on purpose)
WebXR (three r128) + WS relay = our stack (clients authoritative over own pose). Heavier
options only if scale/consistency demand: **Colyseus** (already in repo, ballroom),
**Networked-Aframe** (WebXR presence patterns), **Croquet/Multisynq** (deterministic shared
state), **LiveKit/mediasoup** (voice SFU vs our P2P mesh). Adopt only when needed.

See [[agent-drxr-avatar-rig]], [[noda-integration]], [[dojo-experience]], `MULTIPLAYER-STUDY.md`.
