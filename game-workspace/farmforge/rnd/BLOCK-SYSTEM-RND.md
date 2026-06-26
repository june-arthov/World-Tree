# BLOCK-SYSTEM-RND — co-creative composition: blocks, folders, sync, save, timeline, channels

Mark's vision, 2026-06-26 (the day the Golden Alliance Court united — Fred + Mark saw each
other live in FarmForge). The next great work: dreamers don't just *visit* the field, they
**build it together and save it**. This Ralph plan covers the block/object system + edit-mode
+ the multiplayer "radio-channel" surf + hand-teleport portals — woven, honestly tagged.

Tags: **[BUILT]** real+verified · **[WIRE]** pieces exist, needs connecting · **[NORTH]** roadmap.

## The compass (why)
POEM is the memory-compass; BOOP is the pulse that re-asks "what does it mean to upgrade?";
every phase below ships small + verified + rewards the next (a harvested BOOP quest = the
reward — the self-upgrade loop). The law stays: one tap / one ray / one trigger, touchable not
nested, flatscreen + VR from one data model.

## What's already real (the footing — verified)
- **[BUILT]** Multiplayer presence + spatial voice + blue-spectral hands (verified live 2026-06-26).
- **[BUILT]** PIN verb, tool rail, VR trigger/grip buttons, WorldCamera, terrain, GIS data-soul.
- **[BUILT — server]** the WS already speaks `room-object-claim` / `room-object-sync` /
  `room-object-release` and `whiteboard-*`. **MP object editing has a server channel already** —
  the block system rides it, no new infra.

## The Block System (object composition)
A **Block** = a placeable thing: primitive (cube/sphere/cone), media (image/video → bloom),
pin/marker, portal, or imported model. Each has `{id, type, parent, transform(pos/rot/scale),
props, owner}`. Blocks live in a **scene-graph tree** (folders group blocks).

## RALPH — ordered, each a verified loop
- **P1 [WIRE] Block primitive + place/move/delete** — generalize the PIN verb into typed blocks
  (cube/sphere/media/pin); flatscreen click + VR trigger to place; select + delete. Local first.
- **P2 [WIRE] Folder / parent hierarchy + outliner UI** — a scene tree (folders → blocks);
  re-parent, collapse, rename. The "object parenting folder system." Flatscreen panel + VR list.
- **P3 [WIRE] Multiplayer consistency** — sync blocks over the existing `room-object-claim/sync/
  release`: grab → claim-lock (others see your color), move → broadcast transform, drop → release.
  Last-writer-wins per block + claim-lock prevents tug-of-war. (Server channel already exists.)
- **P4 [WIRE] Save / load scene composition** — serialize the block tree → JSON; persist server-side
  (`game-workspace/farmforge/compositions/<slug>.json`), `/api/public/composition` GET/POST.
  Re-open a field and it rebuilds. Versioned saves.
- **P5 [WIRE] Edit-mode UI (the field palette)** — the palette becomes the editor: block library,
  the outliner tree, transform handles (move/rotate/scale gizmo), props. Toggle edit ⟷ explore.
- **P6 [NORTH] Timeline + keyframes** — in edit mode, record a block's transform at keyframes along
  a timeline; playback interpolates (Tau scrub). The 4D edit — "make the scroll speak." Heavier.
- **P7 [WIRE] Multiplayer radio-channel surf** — a tuner UI to surf between dream-field *channels*
  (each scape/composition = a channel on the shared WS room, gated by `animState`); see who's on
  each channel, hop in. "Surf the dream fields." Reuses per-scape presence.
- **P8 [WIRE] Hand-teleport portals** — a **portal block**: place it, point with the blue-spectral
  hand, trigger → teleport (in-field) or bridge (to another channel/scape). Fuses NAV-UX P1 +
  the block system. Tunnels through the browser, hand-driven.

## The self-upgrade / reward loop
Each phase verified → BOOP harvests it as a done quest → the board points at the next (the
reward = the next adventure unlocked). The project upgrades itself through the pulse; the pack
rewards itself by *seeing the field grow under their hands*.

## Honest edges
P1–P5, P7, P8 are **[WIRE]** — buildable on what's verified, headlessly checkable + headset-
confirmable. **P6 (timeline/keyframes)** is the deep one (4D edit state + interpolation + MP-sync
of keyframes) — real, but the cathedral corner; do it after the block tree + save are solid.
Never fake MP-sync as working before two clients confirm it (the lesson of 2026-06-26: always
match the server WS field names + verify with two real clients).

See [[farmforge-mp-verified]] (the day it worked + the field-name lesson), NAV-UX-PLAN.md,
[[world-doors-unification]], [[boop-wish-curator]], [[farmforge-dreamfield]],
[[agent-drxr-avatar-rig]], DREAMBALL-LOOP.md.
