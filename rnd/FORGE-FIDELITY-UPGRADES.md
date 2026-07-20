# FORGE FIDELITY — Blender→Forge transfer truths & upgrade path
*(Fable → dreamball xibudojo crew · 2026-07-18 · from the XELA sea trials)*

## Case study: "the missing beams" (SOLVED — they weren't missing)
`inner forms beams` (22k polys, 3 materials) arrived as `Mesh468/_1/_2` — the glTF
exporter names multi-material splits after the mesh DATA-block, not the object.
**Fix (applied to XELA via MCP, do this on every ship):** sync data names to object
names before publish — `o.data.name = o.name`. Candidate for BLEEVR Bridge auto-fix
at export time.

## Why materials look different in the browser (ranked)
1. **Node trees don't travel.** glTF carries only the PBR sockets (base/metal/rough/
   normal/emission). Gamma, Hue-Sat, Mix chains (e.g. Skyspace's hue dial) are
   SILENTLY DROPPED → use 🕸 Send Shaders (graph mirror + GLSL rebuild) or bake.
2. **Tone mapping mismatch.** Blender file uses Standard view transform; the Forge
   renders ACES-family → different color response, esp. HDR emissives (lightstrip
   at 8–12× blows out differently). Upgrade: per-scene tonemap hint in metadata.
3. **Double Draco is lossy.** Addon may compress, server compressed again, and the
   XELA repair decoded+re-encoded once more. Upgrade: addon skips draco when server
   will do it (or mark `KHR_draco` and server skips — code already checks).
4. **Baked-light look.** The ship's look lives in SHADOW-LIGHT textures + 1 sun;
   the Forge adds its own env light → interiors read brighter/flatter. Upgrade:
   respect a `no-env` flag for scenes with baked lighting.
5. **KHR_materials_specular** partially honored by three.js — silver/gold sheen shifts.

## Standing upgrade path
- BLEEVR Bridge: auto data-name sync + author/scene-name guard (unsaved file → "scene").
- Publish pipeline: FIXED 2026-07-18 (.glb temp extensions + magic check) — no more
  orphaned JSON scenes.
- 🕸 Shader Nodes: extend GLSL rebuild to cover Gamma/HueSat/Mix chains (v3 compiler
  already does noise/voronoi/ramp/math/mix).
- ⚡ Optimize + INT_/ANIM_ protocol + 🕹 Pilot Mode: live — see /poems/vessel/.
