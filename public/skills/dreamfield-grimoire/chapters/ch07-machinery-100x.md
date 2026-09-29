# Chapter 7: The Machinery — Verified Repos for the 100× Field
*Source: `rnd/MACHINERY-100X.md` (2026-07-23) — deep-research engine: 112 agents, 25 sources, 24 claims confirmed 3-0, 1 refuted. Companion to ch06.*

## Core Idea
The renderer bet is CONFIRMED (the ecosystem consolidated on Spark), the "Nanite-for-splats" machinery already exists in shippable open form (PlayCanvas SOG family + splat-transform), and the planet-to-space precision playbook is Cesium's — documented and stealable. Adopt in that order.

## The Verified Toolchain (Lane A — all 3-0)
- **sparkjsdev/spark** (MIT, World Labs, v2.1.0 May 2026) — KEEP. Splats as first-class Three.js scene-graph objects fused with meshes; 98%+ WebGL2 coverage; phone budgets ~1M splats Android / ~1.5M iOS / ~1M Quest 3; reads PLY/compressed/SPZ/SPLAT/KSPLAT/SOG. Spark 2.0 streams LoD toward 100M+ splats.
  - ⚰ **mkkellogg/GaussianSplats3D is dead** — own README: "no longer in active development... I recommend Spark." CPU sort, 8-16M ceiling, no LOD. Never build on it.
- **playcanvas/splat-transform** (MIT, v3.1.6 2026-07-21, 83 releases) — ADOPT NOW. Universal splat converter: 9 read formats → PLY/SOG/Streamed-SOG/SPZ/**GLB with KHR_gaussian_splatting** (the .jelly standards bridge, ch06 lock #1, tool exists). Memory-bounded chunked pipeline; vendor-claims 100M+ gaussians.
- **SOG format** (open spec) — the wire format: ~95% reduction best-case (1GB→42MB; 15-20× typical). Lossy — keep archival PLY. ⚠ REFUTED (1-2): it is NOT zero-decode "GPU-ready" — there IS a decode step; budget for it.
- **Streamed SOG** — *the stolen lesson of the pass*: Nanite-class splat streaming shipping today. `lod-meta.json` + binary BVH (every node an AABB; interior = exactly 2 children, leaf = LODs); viewer walks the tree picking one LOD per leaf by camera distance (`lodBaseDistance · lodMultiplier^i`). 24M-gaussian scenes shipped to phones. Honest: discrete-LOD BVH, not Nanite's error-driven cluster-DAG — good enough for planet streaming v1.
- **Scthe/nanite-webgpu** (MIT) — PROOF, not product: true Nanite (meshlet LOD, occlusion culling, software raster) in-browser on WebGPU at 1.2-1.7 BILLION instanced triangles, preprocessing client-side (meshoptimizer+METIS WASM). Chrome-only unmaintained tech demo, no FPS benchmarks. Steal the architecture; don't depend on the repo. (Local clones already in work/.)

## The Precision Playbook (Lane B — all 3-0)
- **The disease**: float32 vertices at planet coordinates = jitter (IEEE-754; Three.js is Float32 everywhere).
- **RTC (Relative-To-Center)**: vertices relative to a per-model center (float32 fits offsets); center → eye space in DOUBLE precision on CPU; inject into model-view. Steal the pattern, not the legacy CESIUM_RTC extension.
- **Depth**: Cesium's arc: three frustums (1m-1km / 1km-1,000km / 1,000km-1M km, depth-cleared between) → since 1.45: **hybrid multi-frustum + logarithmic depth**. The canonical browser ground-to-orbit answer.
- **🚩 FRONTIER**: how splat sorting + covariance projection behave under RTC/log-depth is UNVERIFIED anywhere — solve splats-at-planet-scale and the Dreamfield may be first.
- **uber/h3-js** (Apache-2.0, v4.5.0 Jul 2026) — real H3 C core via WASM, browser-ready from a script tag. Hex-cell earth indexing for dead-drop bucketing, proximity, interest management, resonance-matching by region. Pairs with GeoPose in dfa:1.

## The 100× Adoption Map (order verified-first)
1. **Compress the wire** — all Forge/DreamBall splats through splat-transform → SOG/SPZ (phones win; low effort)
2. **Stream the world** — Streamed-SOG BVH LOD; FIRST PROBE: can Spark consume Streamed-SOG directly, or do we port the tree-walk?
3. **Standards-align .jelly** — GLB+KHR_gaussian_splatting inside the signed envelope
4. **Break the R=100 cage** — RTC + log depth: seamless ground→orbit→Moon (and publish the splat-precision findings — frontier)
5. **Index the dreams** — h3 cells alongside GeoPose in dfa:1
6. **Then the sorties**: multiplayer sharding, relightable splats + atmosphere, NASA 3D-tiles

## Honest Gaps (zero surviving claims — leads, not verdicts)
- **Multiplayer at scale**: Colyseus rooms→zones, reticulum/Hubs, Rapier server physics, mediasoup/LiveKit voice — sortie queued
- **Lighting**: NJU-3DV/Relightable3DGaussian, Bruneton atmospheric-scattering WebGL2 ports — sortie queued
- **Earth streaming**: NASA-AMMOS 3d-tiles-renderer (Three.js!), Copernicus DEM, Overture — sortie queued

## Key Takeaways
1. Spark is the confirmed foundation; splat-transform is the kitchen; SOG is the wire.
2. Streaming LOD for splats is a solved-enough open problem — steal Streamed-SOG's BVH walk.
3. Planet precision = RTC + log depth; splats under that scheme is OUR frontier to claim.
4. This ecosystem moves monthly — re-verify licenses/maintenance at each adoption step (July 2026 snapshot).

## Connects To
- **Ch 6**: the four architecture locks this toolchain implements
- **Ch 2**: the SPARK/SDF pipeline this scales
- **seed-codex**: SPACE element (h3+GeoPose addressing), build-order law (small stones)
