# Media Multiplayer Consistency — Scoped Plan
**From:** Fable (with Mark)  ·  **For:** Kimi  ·  **Date:** 2026-07-27  ·  **Scape:** forge (`public/forge/index.html`)

## Why
Mark hit two issues in the Forge: transparent PNGs rendering opaque, and an all-device slowdown. **Both are fixed & committed (`9fb67d8`):**
- **perf** — `bloomPass`/`camfxPass` start disabled and toggle on-demand in `tickEffectNodes`, so UnrealBloom's blur pipeline + the camfx fullscreen shader no longer run every frame when off.
- **transparency** — the render loop (L7385) now does `renderer.render(scene,camera)` directly when no post-FX pass is active (preserves PNG alpha + fastest) and `composer.render()` only when bloom/camfx/ssao is on.

Remaining ask: make **all media consistent for every client in a shared room**. This is the plan to finish that **safely** — additive-only, and testable.

## Current state (what I found)
- `MP` module @ ~L3723; `live(obj)` @ ~L3857 throttles (60ms) then calls `update(obj)` → broadcast.
- Remote rebuild @ ~L3784: `__forgeMedia.build({ k, url, name, p, r, s, audio, video }, …)` — media descriptor + transform.
- Durable per-object texture/video/audio **"scene overlay" keyed by netId** (`saveSceneOverlay` ~L4174; `applyMapsToObj` ~L4162 with `_mapsSig`) — re-applies maps on rebuild / late-join.
- Material `opacity`/`transparent` set locally (L1305, L2193, `np-opac` slider) → `MP.live` fires on change.
- Render path now preserves alpha (L7385), so a peer receiving the same material renders transparent PNGs correctly.

**So:** media url/kind/transform + textures already propagate, and there's a durable overlay for late-joiners. The open question is whether **every material FLAG** rides the wire and rebuilds deterministically.

## Gap checklist (confirm each with a 2-client test; fix additively where missing)
1. Material flags in the synced/overlay payload: `transparent`, `opacity`, `blend`/`blending`, `side` (DoubleSide), `alphaTest`.
2. All texture channels via the maps overlay: `map`, `alphaMap`, `normalMap`, `roughnessMap`, `metalnessMap`, `emissiveMap` — including video textures.
3. Chroma-key / `ShaderMaterial` config (`V.chromaColor`, `chromaThresh`, `opacity`) — does keying sync?
4. Splats (`SplatLayer`): `renderMode` / `taste` / `count` from `userData.genesis`.
5. Video/audio: playing state, loop, and (optionally) coarse time sync.
6. Late-joiner: a client that joins AFTER placement receives full media state via snapshot/overlay.

## Safe approach (follow the `sync-grammar` law — additive only)
- Extend the `update`/serialize payload with any MISSING fields, e.g. `mat:{ transparent, opacity, blend, side, alphaTest }`. Old clients ignore unknown fields; new clients read `field ?? default` → backward-compatible, deterministic rebuild.
- Mirror on the rebuild side (`__forgeMedia.build` callback / `applyMapsToObj`) and persist in `saveSceneOverlay` so late-joiners match.
- **No field renames/removals, never change an existing field's meaning.** Additive only.

## Test protocol (the part that can't be done headless)
Two browser windows / devices, same room:
- Place a transparent PNG on A → confirm transparent on B.
- Change opacity / blend / alphaMap on A → confirm identical on B.
- Repeat for a video plane, a chroma-key plane, and a splat.
- Have C join AFTER → confirm C sees all of the above.
Pass = visually-identical media on every client, including late-join.

## Rollout
Backup → additive edit → `bash /root/commit-any.sh <msg> public/forge/index.html` → 2-client verify → done. Revert = restore the backup.

## Status
- Render + perf fixes: **DONE & LIVE** (`9fb67d8`).
- This sync-completeness pass: **READY TO EXECUTE, pending a 2-client test.** Fable will prep the exact additive patch once the test confirms which fields (if any) are actually missing — no blind edits to the live shared world.
