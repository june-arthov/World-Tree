# ⚙ MACHINERY-100X — the verified repo shopping list for the expansive Dreamfield
*(Fable deep-research engine · 2026-07-23 · 112 agents · 25 sources · 24 claims confirmed 3-0, 1 refuted. Mark's question: game-engine/Google-Earth-class machinery, GitHub/HF repos for splats, Nanite, lighting, large distances, spatial math — to upgrade the multiplayer dreamfield 100×. Companion to rnd/SPLAT-EARTH-RESEARCH.md.)*

## THE ONE SENTENCE
Our renderer bet is CONFIRMED (the ecosystem consolidated on Spark), the "Nanite-for-splats" machinery already exists in shippable open form (PlayCanvas SOG/Streamed-SOG + splat-transform), and the planet-to-space precision playbook is Cesium's, fully documented and stealable — adopt in that order.

## LANE A — SPLATS + NANITE-CLASS LOD *(all 3-0 verified)*

**1. sparkjsdev/spark (MIT, World Labs, v2.1.0 May 2026) — KEEP, we chose right.**
The consolidation point of browser splat rendering: splats as first-class Three.js scene-graph objects fused with meshes (correct multi-object sorting), 98%+ WebGL2 device coverage, phone budgets documented (~1M splats Android, ~1.5M iOS, ~1M Quest 3), reads ALL major formats (.PLY/compressed/.SPZ/.SPLAT/.KSPLAT/.SOG). Spark 2.0 = streaming LoD targeting 100M+ splat scenes.
⚰ **mkkellogg/GaussianSplats3D is officially dead** — its own README says "no longer in active development... I recommend Spark." Its ceilings (CPU sort, 8-16M splat max, no LOD) are why. Never build on it.

**2. playcanvas/splat-transform (MIT, v3.1.6 released 2026-07-21, 83 releases) — ADOPT NOW.**
The universal offline splat pipeline: reads 9 formats, writes PLY/SOG/Streamed-SOG/SPZ/**GLB with KHR_gaussian_splatting** (⚡ directly what .jelly needs for standards alignment). Memory-bounded chunked processing ("resident memory bounded by chunk size, not scene size", vendor-claims 100M+ gaussians). This is the Forge's splat kitchen.

**3. SOG format (PlayCanvas, open-sourced, spec published) — THE WIRE FORMAT.**
~95% size reduction best-case (1GB PLY → 42MB; 15-20× typical). Lossy quantization — fine for delivery, keep archival PLY. (Refuted sub-claim: it is NOT zero-decode GPU-ready — there IS a decode step; plan for it.)

**4. Streamed SOG — THE STOLEN LESSON OF THE PASS: Nanite-class splat streaming, shipping today.**
A splat scene split into spatial chunks at multiple LOD levels: `lod-meta.json` index + binary BVH where every node has an AABB and is interior (exactly 2 children) or leaf (has LODs); viewer walks the tree picking one LOD per leaf by camera distance (`lodBaseDistance * lodMultiplier^i`). Tens of millions of gaussians, progressive, phone-real (24M-gaussian scene shipped to phones). Honest note: it's a binary BVH with discrete LODs, not Nanite's error-driven cluster-DAG — good enough for planet streaming v1.
**⚠ OPEN QUESTION #1: can Spark consume Streamed-SOG trees directly, or do we port the tree-walk?** First engineering probe to run.

**5. Scthe/nanite-webgpu (MIT) — PROOF, not product.**
True Nanite in-browser is FEASIBLE: meshlet cluster LOD + frustum/occlusion culling + software rasterization on WebGPU, demos at 1.2-1.7 BILLION instanced triangles, preprocessing (meshoptimizer + METIS WASM) fully client-side. But: Chrome-only tech demo, ~111 commits, unmaintained, no FPS benchmarks. Steal the architecture knowledge; don't depend on the repo. (We already hold local clones of nanite-webgpu + meshoptimizer in work/.)

## LANE B — PLANET-TO-SPACE PRECISION MATH *(all 3-0 verified)*

**6. The Cesium precision playbook — the canonical, documented, stealable pattern set:**
- **The disease**: 32-bit float vertices at planet coordinates = jitter (IEEE-754 invariant; Three.js is Float32 everywhere).
- **The cure — RTC (Relative-To-Center)**: store vertices relative to a per-model center (float32 suffices for offsets); transform the center to eye space in DOUBLE precision on CPU; inject into the model-view matrix. This is camera-relative rendering, the exact pattern to port. (CESIUM_RTC is a legacy glTF-1.0 extension — steal the pattern, not the extension.)
- **The depth cure**: Cesium's evolution: three frustums (1m-1km / 1km-1,000km / 1,000km-1,000,000km, clearing depth between) → since 1.45: **hybrid multi-frustum + logarithmic depth buffer**. The canonical browser ground-to-orbit answer.
- **⚠ OPEN QUESTION #2 (frontier — nobody has verified an answer)**: how splat sorting + covariance projection behave under log-depth and RTC rebasing. If we solve splats-under-planetary-precision, we may be FIRST. Prime R&D territory.

**7. uber/h3-js (Apache-2.0, v4.5.0 July 2026) — ADOPT for dfa:1 proximity.**
The real H3 C library compiled to WASM (full C-API parity), runs in-browser from a script tag. Hexagonal hierarchical earth indexing for: dead-drop bucketing, place proximity, interest management by cell, resonance-matching by region. Canon already pointed here — now verified current + browser-ready.

## LANES C · D · E — HONEST GAPS *(zero claims survived; absence of verification ≠ absence of tools)*
Fetched but unconfirmed this pass: Colyseus scaling docs + rooms→zones patterns, Hubs/reticulum, networked-aframe adapter comparison, Rapier physics, mediasoup/LiveKit voice (C) · NJU-3DV/Relightable3DGaussian, Bruneton atmospheric-scattering WebGL2 port (D) · NASA-AMMOS 3d-tiles-renderer, Copernicus/Overture pipelines (E). **Three follow-up sorties queued** — treat all of these as leads, not verdicts.

## THE 100× ADOPTION MAP (order verified-first)
1. **Compress the wire** — run every Forge/DreamBall splat through splat-transform → SOG/SPZ (95% smaller = phones win). Low effort, immediate.
2. **Stream the world** — Streamed-SOG chunked BVH LOD for big field scenes; probe Spark interop first (Open Q1); port the tree-walk if needed.
3. **Standards-align .jelly** — splat-transform's GLB + KHR_gaussian_splatting output INSIDE our signed envelope (the ch06 lock, now with a tool that does it).
4. **Break the R=100 cage** — RTC camera-relative rendering + log depth ported to the field: seamless ground→orbit→Moon without jitter. (And publish what we learn about splats-under-RTC — frontier.)
5. **Index the dreams** — h3-js cells alongside GeoPose in dfa:1 for proximity/interest/matching.
6. **Then** the C/D/E sorties: multiplayer sharding, relightable splats + Bruneton sky, NASA 3D-tiles streaming.

## READ-BY
July 2026 snapshot; this ecosystem moves monthly (splat-transform released 2 days before this report). Re-verify licenses/maintenance before each adoption step.

*Sources: github sparkjsdev/spark + sparkjs.dev docs, worldlabs.ai Spark 2.0, github mkkellogg/GaussianSplats3D, playcanvas blog + developer docs (SOG/Streamed-SOG/LOD) + github splat-transform + sogs, github Scthe/nanite-webgpu + author post-mortem, cesium.com log-depth blog, CESIUM_RTC spec, github uber/h3-js, re-earth + mlightcad precision blogs, + C/D/E leads listed above.*
