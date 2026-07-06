# Coolest Web VR UI — R&D + the /vrlab flagship

> Mark: "make it awesome — learn, RND, upgrade it all, so we can build the coolest web VR UI systems ever."
> A July-2026 web search of best-in-class WebXR UI, reconciled to what we already have, + a flagship scape
> (`/vrlab`) that composes our whole interaction stack into one gorgeous, headset-testable experience.

## What the field says is state-of-the-art (2026)
- **Four pillars: depth · presence · context · embodiment.** ([Ripplix spatial-UI 2026](https://www.ripplix.com/blog/spatial-ui-2026-practical-xr-guide))
- **Multimodal input** — hands, gaze, controllers, voice — makes XR flexible + reliable. Don't force one.
- **Spatial panels** at a *comfortable reading distance* (use depth/Z, not flat layering) for layered info +
  persistent tools + multi-window.
- **Laser + reticle**: fire a ray from the controller/hand + show a cursor on the target so intent is legible.
  ([three.js VR](https://threejsresources.com/vr), [WebXR inputs](https://medium.com/@darktears/adding-support-for-vr-inputs-with-webxr-and-three-js-235b40beb6f0))
- **Wrist-anchored UI** — attach menus to the hand's wrist pivot (X right, Y up).
- **Micro-interactions** communicate intent/depth/state; reusable *motion* systems > reusable visuals.
- **Comfort is non-negotiable: <20 ms motion-to-photon or sim-sickness.** Perf is a UX feature.
- Reference libs: NikLever **CanvasUI**, Meta **Immersive Web SDK** (hand-tracking boilerplate).

## The uncanny result: our stack ALREADY implements the 2026 best practices
| Best practice | Our lib (already built, plans 51–55) |
|---|---|
| laser + reticle + select | `xrpointer.js` (universal laser/reticle/select + poke) |
| spatial panels | `xrmenu.js` (3D grid panel, buttons registered to the pointer) |
| wrist gestures | `hand-indicators.js` (pinch=select / fist=grab / point=aim) |
| controller legibility | `controller-indicators.js` (glow-on-press + labels) |
| multimodal input | controllers + `handinput.js` (hands) + `voice.js` (spatial voice) + gaze via pointer |
| embodiment | `avatar.js` (peer head/hands) + `spectralhands.js` |
| novel locomotion | `hand-thrust.js` (Superman swim-fly, charge-accel) |
| perf-as-UX | `scapecheck.js` (tris/draws scorecard) + `eyecheck` |
So the gap was never the *systems* — it was that they were never composed + headset-verified in one place.

## The flagship — `public/vrlab/index.html` (`/vrlab`)
Composes the ENTIRE stack (no new engine — reuse) inside DingDong's gorgeous **World-Tree tower**
(`/dingdong/wtm-scene/tower/*`, loaded progressively 00-skybox→07-crystals):
- r128 WebGL + `xrmode` VR/MR entry (WebGL = headset-safe, unlike DingDong's WebGPU).
- **Multimodal**: desktop WASD/drag · VR thumbstick · **grip/squeeze → spatial hand-menu** (`xrmenu`) ·
  **point + trigger/pinch → select** (`xrpointer` laser+reticle) · **both hands open+forward → swim-fly**
  (`hand-thrust`) · **spatial voice** · spectral hands + controller/hand indicators.
- **Live multiplayer** via `net.js`+`avatar.js` in room `world-tree-worlds` (guest-allowed), animState `vrlab`
  → shares presence with `/worlds` etc (cross-scape).
- `scapecheck` scorecard on-screen (the <20ms/perf discipline).

## Next R&D upgrades (ranked)
1. **Headset-verify /vrlab** (Mark) — finally exercises plans 51–55 in one place; note what feels off.
2. **Curved panels** — bend `xrmenu` to a cylinder at comfortable radius (the 2026 curved-panel pattern).
3. **Reticle polish** — hover-grow + haptic tick on the pointer cursor (micro-interaction legibility).
4. **Wrist-anchored menu** — anchor `xrmenu` to the left wrist (not world-space) per the wrist-pivot pattern.
5. **Comfort pass** — vignette on locomotion, snap-turn option, measure motion-to-photon via scapecheck.
Bounds: reuse the libs (no 5th of anything); r128 WebGL for headset-safe XR; verify on device before claiming.
