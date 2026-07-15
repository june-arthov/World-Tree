# LODForge — reinventing the Forge's Nanite/LOD pipeline (bd dashboard_v3-ejy)

## The problem (what "Nanite-LOD" was)
The Forge shipped a `buildNaniteLOD()` that, on every model load, built a `THREE.LOD` by running
`THREE.SimplifyModifier` **synchronously, twice per mesh** (50% + 20% triangles). Three defects:

1. **Main-thread stall.** SimplifyModifier is a CPU quadric-collapse run on the render thread →
   the tab froze for seconds while a model loaded. On a phone, unusable.
2. **It dropped attributes.** SimplifyModifier is *position-only*. It discards UVs and skin
   weights → textured meshes lost their mapping (garbage texturing at distance) and **rigged
   avatars (Percy/CC4) deformed wrong** at every LOD level. A correctness bug wearing a perf costume.
3. **No cache, wrong thresholds.** Regenerated every load; swapped levels at hardcoded distances
   (25/60 world units) that map to wildly different *pixel* coverage on a phone vs a 4K monitor.

True UE5 Nanite (virtualized micropolygon geometry, software rasterizer, GPU cluster culling) is
**not possible on WebGL** and only experimental on WebGPU. "Nanite" here must mean an honest,
shippable LOD + culling pipeline built from what the Forge has.

## The reinvention (what LODForge is)
`public/forge/lib/lodforge.js` + `lodforge.worker.js`, WebGL r168:

| Axis | Old | LODForge |
|---|---|---|
| simplifier | THREE.SimplifyModifier (position-only) | **meshoptimizer WASM, index-only** — rewrites only the index buffer, so every vertex attribute (UV, normal, **skinWeight**, morph) stays byte-valid |
| thread | main (stall) | **Web Worker** — full-res shows instantly; coarse levels attach when the worker returns |
| persistence | regenerated each load | **IndexedDB cache** keyed by strided geometry hash — generated once |
| level selection | hardcoded distance | **screen-space pixel error** — swap distance = f(world geometric error, viewport height, FOV, pixel budget); recomputed on resize/FOV, THREE.LOD does the cheap per-frame compare |
| safety | corrupts skinned/textured | **fails safe** — worker error / offline / no-index / <800-tri → original full-res mesh; SkinnedMesh left full-res in v1 (strictly better than corrupting it) |

### Screen-space-error math (Nanite's core idea, adapted)
`k = viewportHeightPx / (2·tan(fov/2))` = pixels-per-world-unit at distance 1.
On-screen error of a level at distance `d` is `worldError·k/d`. Solving for the pixel budget `P`
gives the swap distance `d = worldError·k/P`. meshopt returns each level's normalized error;
`getScale(positions)` converts it to world units. Result: a level swaps in exactly when its
geometric error would cost more than `P` pixels — correct on any device/resolution.

## Proof
- node core self-test: SSE linear-in-error + inverse-in-budget; geometry hash stable + shape-sensitive.
- LIVE headless (Chrome-for-Testing, real Worker+IndexedDB+WASM), 32,512-tri UV sphere: 4 levels
  off-thread (32512→16256→6502→2600, monotonic), UV+normal on every level, SSE distances ascending.
- LIVE in-forge (real forge THREE + render loop): boots clean; a scene of **44 meshes → LODs built
  off-thread, 1,314 sub-threshold meshes skipped, 529,945 tris saved**, `update()` loop error-free, 0 errors.

## Roadmap — the deep track continues
- **P-next (WebGL, cheap wins):**
  - `simplifyWithAttributes` (normals/UV weights) for the coarse levels → no UV-seam cracks up close.
  - **SkinnedMesh LOD** — index-only IS skin-safe (weights ride the vertices); needs the level clones
    to share the skeleton + bindMatrix. Unlocks LOD on avatars.
  - **BatchedMesh / InstancedMesh** — collapse many static scene meshes into few draw calls (the
    other half of the cost; SKILL.md Phase 2).
  - Wire `LODForge.stats()` into PerfScope's observation so **Dr XR/Percy can perceive** the LOD
    budget (add a `PerfScope.note` sink).
- **P5 (WebGPU, the real reinvention — bd si9):** move the Forge to `WebGPURenderer`, then a true
  **meshlet/cluster** pipeline: cluster the mesh into ~128-tri meshlets, build a cluster DAG, select
  clusters by screen-space error in a **compute shader**, GPU-driven frustum + occlusion (HZB) cull,
  multi-draw-indirect. That is the genuine Nanite shape, and it only exists once compute shaders do.

## Files
- `public/forge/lib/lodforge.js` — main module (build/update/stats/config + pure testable core).
- `public/forge/lib/lodforge.worker.js` — module worker running the meshopt simplifier.
- `public/vendor/three168/addons/libs/meshopt_simplifier.module.js` — vendored (MIT, meshoptimizer 0.20).
- Wired in `public/forge/index.html`: `buildNaniteLOD()` delegates to `LODForge.build()` (legacy
  SimplifyModifier remains only as the absent-LODForge fallback); `LODForge.update(camera,renderer)`
  in the setAnimationLoop. (This wiring rides another agent's uncommitted forge WIP — see
  `game-workspace/bridge/to-merlin/`.)
