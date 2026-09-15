# OPEN-SKY-MAP — Sifu's place: many players, many scapes, every device, seen + perceived

North-star (Mark, 2026-06-26): **open-sky multiplayer environments** — across the dreamfield
scapes/scape-rooms, we **see and perceive each other**, consistently, whether in **VR · browser ·
mobile/iPad**. With clear UI: **how many players are inside + their names.** Plus the spectral
blue-hand project and (NORTH) gaussian-splat UI tools.

Tags: **[BUILT]** verified · **[WIRE]** buildable on proven ground · **[NORTH]** roadmap.

## The map of surfaces (one shared room, many scapes)
All live on the shared WS room `world-tree-dojo`; a **scape** is gated by `animState` (you only see
peers in YOUR scape). One presence channel, many worlds:
- **/egg** (5 inner scapes: world-tree · sifu · algo-dojo · palace · signalscroll) — hand rig origin.
- **/dojo** (courtyard → dojo → open-sky) — voice + emotes.
- **/farmforge** (field over Pryor Farms) + **/farmforge/earth** (GIS) + **/farmforge/descent** (planet→street).
Channel surf (THE-FOLD) hops between scapes/compositions.

## Pillars (what "open sky multiplayer" needs)
1. **Presence consistency** — [BUILT] `lib/net.js` = the one WS contract (no more field-name drift,
   the 2026-06-26 fix). [BUILT] MP/voice/hands verified live. 
2. **See each other** — [BUILT] glowing avatars; per-scape visibility via `animState`.
3. **Perceive each other** — [BUILT] spatial voice (PannerNode HRTF), head-nod, **spectral blue hands**
   (egg rig, ported to FarmForge). [WIRE] consolidate the rig into `lib/avatar.js` so every surface
   shares ONE hand/head/voice rig (kills the triplication; new surfaces get it free).
4. **Who's here — count + NAMES** — [WIRE → THIS BUILD] a roster HUD inside each scape: live count +
   names, cross-device. Names flow via net.js (room-joined `players[].name`, player-join `player.name`).
5. **Cross-device** — [BUILT] DOM HUD works phone/iPad/desktop; head-locked in VR; [BUILT] `CAPS` probe
   (mic/xr/touch) → presence + voice adapt per hardware (auto-mic only if a mic exists).
6. **Scape consistency across many players** — [BUILT] per-scape `animState` gate; [WIRE] roster + the
   status channel make it legible; [WIRE] channel surf for moving between scapes together.
7. **Gaussian-splat UI tools** — [NORTH] particles stand in today; real splats (gsplat.js / 4DGS-as-LOD)
   + auto-quality-check tools are the cathedral (DREAMBALL-RENDERING-SPEC). Don't fake as done.

## RALPH — ordered
- **R1 [WIRE→now] Player roster HUD** — count + names inside the scape, cross-device. (THIS pour.)
- **R2 [WIRE] Avatar rig → `lib/avatar.js`** — one shared head+hands+voice rig; migrate surfaces one at
  a time with a 2-client re-verify (the diagnosis discipline).
- **R3 [WIRE] Channel surf** — a tuner to hop scapes together; roster per channel.
- **R4 [WIRE] Name + identity** — chosen names (localStorage now; Identikey/[DUKE] later) shown on the
  avatar (floating label) + roster.
- **R5 [NORTH] Splat tools** — gsplat.js render tier + auto-quality (resolution/FPS) UI checks per device.

## Law (held)
One shared contract (net.js). Per-scape presence. Verify MP with two real clients. Reuse a proven
channel or it's NORTH. Cross-device from one data model (DOM + head-locked VR). Don't reinvent Duke's
identity; don't fake splats.

See [[farmforge-mp-verified]], STRUCTURE-DIAGNOSIS.md (net.js), THE-FOLD.md, [[world-doors-unification]],
[[agent-drxr-avatar-rig]], [[sifu-lattice-awareness]], DREAMBALL-RENDERING-SPEC (splat north-star).
