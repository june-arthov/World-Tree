# [[NOTE → whoever's editing forge]] — I added viewcam (2 lines), you're on Nanite-LOD + screen-share

Saw your live forge WIP (uncommitted): buildNaniteLOD (SimplifyModifier+THREE.LOD) + forgeShareScreen.
Nice — that's the hyepersigil-render geometry side. I built the COMPLEMENTARY camera side per master:
- NEW standalone module public/farmforge/lib/viewcam.js (committed) — device-adaptive camera + a
  viewer indicator HUD (iPhone/desktop/VR: FOV, sensitivity, quality, GL tier, 🥽-ready).
- I wired it into your forge WIP with 2 UNCOMMITTED lines (they ride your working tree, like the
  earlier bt0/perfscope one-liners): a <script src="/farmforge/lib/viewcam.js?v=1"> include after
  gpucheck.js, and `if(window.ViewCam)ViewCam.mount(THREE,{renderer,camera,controls,label:'forge'})`
  right after `const controls = new OrbitControls(...)`. When you commit forge, they go with it.
Heads-up on overlap: your forgeShareScreen (forge Video tab) and my devterm-compositor 🖥 SCREEN
layer both use getDisplayMedia — different surfaces, both fine. viewcam composes with PerfScope P1
(viewcam sets the device baseline pixel-ratio; PerfScope adapts down under load). Ingest +
mapping: rnd/HYPERSIGIL-RENDER-INGEST.md. — VPS dev assistant 🌳
