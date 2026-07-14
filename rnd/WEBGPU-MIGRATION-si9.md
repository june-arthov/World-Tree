# Forge WebGPU Migration — SCOPE + PLAN (bd dashboard_v3-si9)

> Unlocks the GPU-driven brief's core (adaptive-render **P5** `c1m`: compute culling, HZB
> occlusion, meshlet LOD, FSR — all WebGPU-only). This box is WebGL today (`GPU-DRIVEN-ADAPTIVE-
> RENDER-PLAN.md`). This is the foundation that makes P5 reachable. **Scoped + first spike shipped
> 2026-07-14; the swap into forge is NOT done — it is a staged, verify-gated effort.**

## 0. Ground truth (measured this session)
- Forge is `three@0.168` (vendored ESM), `WebGLRenderer`, loop `renderer.setAnimationLoop` (forge:3593).
- **WebGPU does NOT init in this headless console** — no `navigator.gpu` even with `--enable-unsafe-webgpu --enable-features=Vulkan`. Chrome-for-Testing headless here has no Dawn/Vulkan backend.
- **But `three.webgpu.js`'s `WebGPURenderer` auto-falls-back to a WebGL2 backend** — verifiable headless. So the verification split `si9` names is real and workable:
  - **WebGL2-fallback path → verified HERE** (headless).
  - **WebGPU-native backend + compute (P5) → master's real-GPU browser** (open the spike page, gpucheck badge reads `⚡ WebGPU`).
- Vendored the r0.168 webgpu build (build-time, zero runtime CDN): `public/vendor/three168/three.webgpu.min.js` (819 KB).
- **Spike shipped + PASS:** `public/forge-webgpu-spike/` — `new WebGPURenderer()` → `await init()` → renders an 8-cube standard-material scene. Headless: lands `webgl2-fallback`, draw calls > 0, loop sustained, 0 errors. Verifier: `tools/webgpuspikecheck.mjs`.

## 1. Capability matrix — what the swap costs (the real scoping)
`WebGPURenderer` runs the **node material system**; standard materials + most addons port free, but **raw-GLSL anything does not** (needs TSL). Forge's compat surface (from its imports):

| Component | On WebGPU | Action |
|---|---|---|
| Core scene: `Mesh`, `MeshStandard/PhysicalMaterial`, lights, shadows | ✅ auto (node system) | none |
| `GLTFLoader` · `DRACOLoader` · `MeshoptDecoder` · `RGBELoader` | ✅ renderer-agnostic (produce geometry/tex/std-materials) | verify |
| `OrbitControls` · `TransformControls` | ✅ camera/DOM only | none |
| `GLTFExporter` | ✅ reads scene graph | none |
| `RoomEnvironment` + PMREM (studio IBL) | ✅ node PMREM in webgpu build | verify |
| `renderer.setPixelRatio` / `shadowMap` (PerfScope **P1** levers) | ✅ same API | works |
| `renderer.info.render.calls/triangles` (PerfScope **P0/P2**) | ✅ present (spike saw calls>0) | works |
| `Sky.js` (raw-GLSL `ShaderMaterial`) | ❌ GLSL unsupported | port to TSL, or a node-sky |
| **`EffectComposer` + `RenderPass`/`UnrealBloomPass`/`SSAOPass`/`ShaderPass`/`OutputPass`** | ❌ **WebGL-only** | **rewrite on `three/addons/postprocessing/PostProcessing.js` (node)** |
| **`camfxPass`** (custom GLSL `ShaderPass` — the forge camera-FX) | ❌ raw GLSL | rewrite as a TSL pass |
| Vertex-paint / splatbrush custom shaders (if GLSL) | ❌ audit | port if present |

**The critical path is postprocessing, not the renderer swap.** The core scene ports almost free; forge's bloom/SSAO/color-grade/camfx pipeline is the real work, because it's the WebGL `EffectComposer`.

## 2. Staged plan (each stage verify-gated; WebGL2-fallback here, WebGPU on master's GPU)
- **W0 — foundation spike ✅ DONE (this session).** Vendor build + `WebGPURenderer.init()` + fallback + a rendered scene, headless-verified. `forge-webgpu-spike/`.
- **W1 — swap forge's renderer behind a flag.** `?gpu=webgpu` (or `gpucheck.recommend==='webgpu'`) selects `WebGPURenderer` (async `init()` before first frame) else the current `WebGLRenderer`. On the WebGPU path, render the scene **direct** (`renderer.render`) with postprocessing **disabled** initially — proves the whole forge scene (imports, gizmos, GLB, materials) lives on WebGPU. Verify: WebGL2-fallback headless + master opens `/forge/?gpu=webgpu` on a real GPU (gpucheck badge `⚡`). Default stays WebGL until W2.
- **W2 — port postprocessing to node `PostProcessing`.** Rebuild bloom/SSAO/output + camfx as TSL passes. This is the gate to making WebGPU the forge default (the camera-FX must survive). Critical path.
- **W3 — port remaining GLSL `ShaderMaterial`s** (Sky, camfx, any splat/vertex-paint). TSL equivalents.
- **W4 = adaptive-render P5 (`c1m`).** Now on the WebGPU backend: compute frustum + HZB occlusion culling (feeds PerfScope's cull with GPU results), meshlet LOD (meshoptimizer WASM → clusters), MultiDrawIndirect, FSR upscale, temporal AA. The brief's core, finally reachable.

## 3. Migration risks / notes
- **Async init** changes forge boot: `await renderer.init()` before the first `render()` / building the composer. W1 must sequence this (the scene builds after init).
- **Node vs GLSL**: any `onBeforeCompile` / `RawShaderMaterial` / `ShaderPass` in forge is a port. Audit before W2.
- **Bundle**: +819 KB vendored (only loaded on the webgpu path / spike — keep the WebGL build as default until W2 so normal visitors don't pay it).
- **gpucheck** already recommends the backend (`GPUCheck.probe().recommend`) — W1 reuses it; no new detection.
- **Verify law** (`si9`): WebGL2-fallback headless + WebGPU on a real GPU **before making WebGPU default**. Never flip the default on unmeasured hardware.

## 4. What's proven vs pending
- **Proven here:** the webgpu build loads, `WebGPURenderer` inits + renders standard materials on the WebGL2 fallback, PerfScope's `renderer.info` levers exist on it. The foundation is sound.
- **Pending master's GPU:** the actual WebGPU backend + any perf delta + all of W4's compute. Open `/forge-webgpu-spike/` on a WebGPU browser — the HUD shows `backend: webgpu` when it's real.
