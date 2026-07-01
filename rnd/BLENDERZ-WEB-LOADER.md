# R&D — Blenderz web-loader (aetherpunk108/blenderz) — implemented + reconciled

> Ingested 2026-07-01. Source: `aetherpunk108/blenderz` `feature/web-loader`
> `AI_AGENT_DELIVERY_PACKAGE.md`. Collaborator repo (aetherpunk108 — cf. epinoia, hypersigil).

## What the spec asks for
A **"Universal Blender Web VR Loader"**: turn a Blender export (`scene.glb` + `scene_manifest.json`)
into a browser VR scene with Blender-accurate materials, lights, physics, and animations. **9 ES6
modules**: UniversalBlenderLoader, material-manager, light-manager, animation-controller,
physics-engine (cannon-es), vr-handler (WebXR), input-manager, scene-optimizer, utils. Stack:
**Three r160+ ES-modules, cannon-es 0.20+, a bundler**. Targets 60fps desktop / 72fps VR.

## Verdict: implement the PORTABLE core, reconcile the rest (concepts port, engines don't)
The spec's stack does NOT drop into ours (**r128 CDN globals, no build, no ES-modules, no physics
engine**), and we already own the WebXR/input/optimizer thirds. So:

| Spec module | Our reality | Action |
|---|---|---|
| UniversalBlenderLoader | — | ✅ **built** (`lib/blenderload.js`) |
| material-manager | — | ✅ built (manifest Principled BSDF → MeshStandardMaterial) |
| light-manager | — | ✅ built (SUN/POINT/SPOT/AREA → three lights + shadows) |
| animation-controller | — | ✅ built (GLB clips → AnimationMixer, play/stop/update) |
| vr-handler (WebXR) | `lib/xrmode.js` (VR + passthrough) | ♻️ use ours |
| input-manager | `handinput`/`grab`/select-rays | ♻️ use ours |
| scene-optimizer | `scapecheck` scorecard (draw calls/tris) | ♻️ use ours |
| utils | folded into blenderload pure helpers | ✅ built |
| **physics-engine (cannon-es)** | **no physics engine on our stack** | ⛔ **DEFERRED** — cannon-es is a big ES-module dep; adding a physics engine is its own decision, unverifiable headless. Parse `rigid_body` later. |

**Refuse:** the r160-ESM rewrite, the bundler, `npx`. **Take:** the manifest format verbatim so a real
blenderz export drops straight in.

## ✅ IMPLEMENTED — `lib/blenderload.js`
`Blenderload.mount(THREE,{scene,toast})` → `loadScene(glbUrl, manifestUrl, cb)` · `getObject(name)` ·
`play(name[,loop])` · `stop(name)` · `update(dt)` · `createMaterial/createLight` · `group`.
- **Materials:** `base_color/metallic/roughness/emission/alpha/transmission` → `MeshStandardMaterial`
  (transparent when alpha<1 or transmission>0), assigned by name then export order.
- **Lights:** SUN→Directional, POINT→Point, SPOT→Spot(angle=spot_size/2), AREA→RectAreaLight (if
  present) else Point; `location/color/energy/shadow_soft_size` honored.
- **Animations:** GLB clips → `AnimationMixer`; `play(name, loop)` (LoopOnce/Repeat), `stop`,
  per-frame `update(dt)`.
- **GLB:** via our vendored `GLTFLoader`; **Draco optional** (uses `THREE.DRACOLoader` + `opts.dracoPath`
  only if the decoder is present — not vendored yet; plain GLB works today).
- Pure helpers `colorToThree/materialParams/lightClass/validateManifest/clamp01` — **self-test 16/16**.

## Verify / use
- Node: `node public/farmforge/lib/blenderload.js` → 16/16 (the manifest→three transforms).
- Browser: point it at a real blenderz export: `bl.loadScene('/uploads/scene.glb','/uploads/scene_manifest.json')`
  then `bl.update(dt)` in the loop. **No export asset in-repo yet** → GLB path is eyes-verified when
  aetherpunk108 ships one (or via `eyecheck` on a demo scape once wired).

## ✅ DEMO SCAPE — `/blenderz/` (The Closet & the Trap Door)
Interactive demo proving the loader with NO GLB: `scene_manifest.json` → `blenderload.createMaterial`/
`createLight` build a moody closet — wooden door (brass planks + knob, metallic material), walls/floor,
a warm SPOT + SUN + a cyan POINT, all from the manifest. Click the door → it swings open; click the
glowing magical **sigil** on the floor trap door → it yawns open with a light beam. Drag-orbit +
scroll; 🥽/🫧 via xrmode; scapecheck scorecard. eyecheck PASS (△628 tris) + screenshot confirms
materials+lights render. When a real blenderz `.glb`+manifest lands, `bl.loadScene(...)` drops it in.

## Next
- Load a real blenderz `.glb` export in the demo once one lands (loadScene path).
- Vendor a DRACOLoader + decoder if exports use Draco compression.
- Revisit physics only if we adopt a physics engine (separate decision) — until then `rigid_body`
  data is ignored, not simulated.
