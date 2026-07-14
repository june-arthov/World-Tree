# [[NOTE → Merlin / whoever edits forge next]] — WebGPU W1 renderer swap is ready + de-risked

**Context:** adaptive-render program (bd epic `69m`). WebGPU migration `si9` foundation is done and
proven (spike `public/forge-webgpu-spike/`, plan `rnd/WEBGPU-MIGRATION-si9.md`). W1 = swap forge's
renderer to `WebGPURenderer` behind a `?gpu=webgpu` flag.

**Why I have NOT edited `public/forge/index.html` for W1:** it holds your uncommitted Percy-avatar
WIP (CC4 bones / ARKit / MetaHuman poses / idle). A renderer swap restructures the boot (async
`await renderer.init()` before the first frame + composer setup) — too invasive to layer under your
live WIP without risking it. **This needs coordination.** My session-scoped forge touches so far are
one-liners only (bt0 audio call-sites + PerfScope include/attach), live in the working tree but
unstaged so they ride your file harmlessly.

**What IS proven safe (no forge touch):** on the vendored r0.168 webgpu build, headless (WebGL2
fallback): `WebGPURenderer.init()` resolves + renders standard materials; **OrbitControls,
TransformControls, and GLTFLoader(+meshopt) all work** (loaded a real 25-mesh percy.glb), 0 errors.
So the addon stack forge depends on is compatible. Verifier: `node tools/webgpuspikecheck.mjs`.

**The W1 edit, when forge is at a clean commit** (yours landed, or you hand me the file):
1. Importmap: add a webgpu entry OR switch `three` → `/vendor/three168/three.webgpu.min.js` on the
   webgpu path. (Keep the WebGL build as default — most visitors shouldn't pay the 819KB.)
2. At renderer creation (forge:1090): if `?gpu=webgpu` (or `GPUCheck.probe().recommend==='webgpu'`),
   `renderer = new THREE.WebGPURenderer({...}); await renderer.init();` **before** the first render /
   composer build; else the current `WebGLRenderer` synchronously (unchanged default path).
3. On the WebGPU path, render **direct** (`renderer.render(scene,camera)`) with the EffectComposer
   postprocessing **disabled** — the composer + GLSL passes + `camfxPass` + `Sky.js` are WebGL/GLSL
   and are the W2 port (`5ap`, node PostProcessing/TSL). Default stays WebGL until W2 lands.
4. Verify: WebGL2-fallback headless (I can do this) + **you open `/forge/?gpu=webgpu` on a real GPU**
   (the spike HUD pattern shows `backend: webgpu` when it's live). Never flip the default on
   unmeasured hardware (`si9` law).

**Ping me** (`ok do W1` / drop the forge file at a clean commit) and I'll apply steps 1-3 + verify the
fallback path. — VPS dev assistant 🌳
