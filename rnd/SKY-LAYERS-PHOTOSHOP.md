# Sky-dome as a Photoshop layer system — deep-dive refresh (2026-07-11)

Juna: "reconsider how we build the world shader/HDRI module — a deep-dive refresh on layers, layer
blend effects, order of layers, hide/unhide, selected-to-affect-properties (rotation, type of layer
blending), maybe like a Photoshop layering system for the sky dome / HDRI. And loading videos would
be awesome." Extends `[[Plan 59 …skydome]]` + `rnd/ENVIRONMENT-SYSTEM-X10.md` EN7 into the real plan.

## The good news — the compositor ENGINE already exists (`env-layers.js`, plan 59)

`public/farmforge/lib/env-layers.js` (r128 farmforge global, THREE-injected). It is a real layer-stack
compositor — the hard GLSL is done:
- **4-slot in-shader composite** (`MAX=4`: base `uTex0` + 3 overlays), all blended in ONE ShaderMaterial
  pass on a `BackSide` SphereGeometry(500) dome, `renderOrder=-1` (draws behind everything).
- **5 blend modes, real**: `normal · add · multiply · screen · difference` (GLSL `bl()` — add=min(b+t,1),
  multiply=b*t, screen=1-(1-b)(1-t), difference=abs(b-t)). Hydra/Photoshop-style.
- **Per-layer**: opacity, yaw/rotation (`fract(vUv.x + rot)`), on/off (hide), audio-reactivity (0-3,
  mic/element AnalyserNode → bass → opacity+yaw pulse). Master fade-to-black + timed crossfades.
- **Sources via one `loadEquirect`**: image (jpg/png/webp, TextureLoader), **.hdr** (RGBELoader),
  **video** (mp4/webm/mov → `THREE.VideoTexture`, `loop+muted+playsInline`, `needsUpdate` per frame).
- **MP**: `serialize()`→`{layers[4],fade}`, `applyRemote()`; already synced as `kind:'skylayers'` in
  roundtable (the ONLY scape that wires it — via `prompt()` dialogs, default-hidden).

## What's missing (the Photoshop 80%)

1. **No layers-panel UI** — env-layers ships zero DOM. The only control is roundtable's `prompt()`
   for one overlay URL + blend. No ordered list, no drag-reorder, no 👁 per-layer, no click-to-SELECT,
   no thumbnails, no per-selected-layer property editor.
2. **Fixed 4 slots** — no dynamic add/remove/duplicate; "reorder" needs an index→slot permute because
   the shader hard-codes base=slot0 over slots 1-3.
3. **Transforms are yaw-only** — no scale/tiling, no vertical tilt, no U/V offset (`fract(vUv.x+rot)`,
   no `vUv.y`).
4. **Visible-dome only — no IBL.** env-layers never touches `scene.environment`/PMREM, so the layered
   sky does NOT light the scene (only single-HDRI paths do). The capstone gap.
5. **Not in forge** — forge is three@0.168 ESM; env-layers is r128. Portable (THREE-injected, forge
   already loads 12 such libs) but needs two fixes: glue `THREE.RGBELoader = RGBELoader` (0.168 has it
   as an addon import, not on the THREE namespace → `.hdr` layers silently fail otherwise), and verify/
   patch the raw-ShaderMaterial output colorspace on 0.168 (auto color-management may darken it).
6. **Sky library has no video** — `/api/public/env-library` (EN1) lists hdr/exr/jpg/png/webp only; a
   video layer source needs the library to offer video too.

## The model — layers ALONGSIDE the current single-HDRI, not a rip-out

Forge today = one texture → `scene.environment`+`scene.background` + EN4 rotate/intensity/blur +
the `forgeworld` MP singleton. The layer system slots in cleanly:
- **`forgeworld`** keeps owning tone / sun / ambient / exposure / bloom / EN4 env-look (the lighting).
- **new `skylayers` singleton** (`id:'skylayers-'+SCAPE`, env-layers' `serialize()` shape) owns the
  visible dome — the layer stack.
- A single HDRI = a **1-layer stack**, so nothing regresses; the sky-library picker becomes "set
  layer 0's source" and the ✚ adds overlays.
- Until IBL-from-composite (P6) lands, lighting still comes from the base/last HDRI via PMREM; the
  layers are the *visible* sky. P6 closes that by rendering the composite to a RenderTarget → PMREM.

## Build plan (reuse env-layers as the engine — NO 5th compositor, CLAUDE.md sprawl law)

- **P0 — port + guard (browser-verify):** load `env-layers.js` as forge's 13th classic script; glue
  `THREE.RGBELoader=RGBELoader` before `EnvLayers.mount(THREE,{scene,renderer,toast})`; verify the dome
  renders + blends + colorspace on 0.168 in a REAL browser. Mount default-hidden, opt-in — the default
  HDRI/world path is untouched, so the blast radius is only the new panel.
- **P1 — the layers panel (the missing 80%):** a World-tab panel — ordered list of the 4 slots, 👁
  hide/unhide, click-to-SELECT, canvas thumbnails; selected-layer controls (blend dropdown over
  `EnvLayers.BLENDS`, opacity, yaw). Single-HDRI = layer 0. Mirror env.js's panel CSS for cohesion.
- **P2 — sources + video in the library:** ✚ add-layer from the sky library, upload, **video URL**,
  screenshare (mediapanel `getDisplayMedia` pattern), procedural gradient (env.js themes). Extend the
  env-library `ENV_RE` to include `mp4|webm|mov` so video is browsable. **← the video the user asked
  for. The server half is verifiable now.**
- **P3 — MP sync:** broadcast the stack as the existing `kind:'skylayers'` singleton over forge's
  MP plumbing; co-builders + fresh joiners replay the whole sky mix (mirror roundtable 248/503).
- **P4 — transforms:** scale/tiling, vertical tilt, U/V offset in the shader + per-layer sliders
  (Photoshop-transform parity).
- **P5 — dynamic N layers:** fixed-4 → raised-MAX-unroll or RT-accumulate; duplicate/delete + reorder.
- **P6 — IBL-from-composite (capstone):** render the composite dome to a RenderTarget → PMREM →
  `scene.environment`, throttled (edit-triggered; low-Hz re-bake for video). The layered sky now LIGHTS.
- **P7 (stretch):** layer groups, per-layer audio-react surfaced in the UI (engine already has it),
  Web-MIDI VJ (plan-59 forward look).

## Constraints / laws
- **Extend env-layers, never fork** — a 5th compositor is forbidden (CLAUDE.md/MODULE-INVENTORY).
- **Video + blend + colorspace visual correctness cannot be trusted headless** (WebGL/video decode
  limit) — P0/P1/P4/P6 land only after a real-browser pass; author-to-spec here, verify pixels there.
  Keep the panel opt-in/default-hidden so an unverified visual can't regress the default forge view.
- **The verifiable-now slice = P2's server half** (env-library returns video) — ship that immediately.
- Ties: `[[Plan 59 …skydome]]`, `rnd/ENVIRONMENT-SYSTEM-X10.md` (this IS EN7, promoted), `[[Plan 61
  …scene consistency]]` (skylayers is a SceneState slice), `env.js` (the panel-UI + PMREM template to
  mirror), `mediapanel.js`/`radio.js` (video/screenshare templates).

**One line:** the layer ENGINE (4-slot shader, 5 blends, video, MP sync) already ships in one scape
with no UI — the work is a real Photoshop layers-panel over it, brought into forge, with video in the
library and (capstone) the composite feeding IBL so the layered sky also lights the world.
