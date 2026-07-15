# IVE — FABLE UPGRADES, Round 2 (beyond the P1–P5 list)

**Owner:** Dr XR 🩺 · **Critic:** Archimedes 🦉 · **Parent doc:** `INFINITE-VOXEL-ENGINE-IVE.md`

The master plan already banks these fable moves: P1 ReSTIR reservoir GI · P2 feedback-driven prefetch + compressed bricks · P3 analytic ray-Gaussian integration + shared-weight latent material atlas · P4 cone-traced neural-SDF LOD + analytic MLP-gradient normals · P5 online-adapting NRC fed by ReSTIR. **Nothing below repeats those.** These are the *next* twelve — ranked best-first by (impact × feasibility × uniqueness-to-our-pipeline). The recurring theme: because IVE holds **SVO + Gaussians + neural nets + a path tracer in ONE address space**, each subsystem can be reused as infrastructure for the others. Separate engines (a splat viewer, a voxel tracer, a denoiser) physically cannot do most of these. That's the moat.

Every idea states: technique · why it beats SOTA/Euclideon · implementation sketch (which pass) · **Impact / Feasibility, each 1–5**. WebGPU ground rules assumed throughout: no bindless, but we have storage buffers, atomics, indirect dispatch, `mapAsync` readback, optional subgroups, timestamp queries. All achievable in a browser tab today.

---

## 1. HASH-CONSED WORLD — Sparse Voxel DAG + latent-material split

**Technique.** Merge identical SVO subtrees into a directed acyclic graph (SVDAG, Kämpe et al. 2013): every unique subtree is stored once and referenced everywhere it recurs. Crucially, our P3 latent-material design makes this *far* more effective than classic SVDAGs — geometry dedupes aggressively **because materials aren't stored in the tree** (they live in the separate 8-byte-latent atlas), so two brick walls with different paint are still *one* geometry node.

**Why it wins.** 20–500× memory reduction on real scenes is the published result; classic SVDAGs lose most of it once you attach colors (attributes break the sharing). We already externalized attributes for P3 — the sharing survives. Euclideon's whole pitch was "unlimited detail from disk"; a DAG'd + latent-split world of the same visual density fits in *VRAM*, which converts their disk-streaming advantage into our resident-set advantage. It also multiplies P2: every brick-cache slot now serves every instance of that subtree simultaneously.

**Sketch.** Zero shader-side redesign — the P1 traversal loop already follows child pointers; a DAG is just pointers that happen to converge. Work is in the **Python baker**: bottom-up hash-consing (hash each node's child-pointer tuple, dedupe via dict) at bake time. One traversal caveat: node index no longer implies world position, so position must be accumulated during descent (ESVO already does this) and anything keyed "per node instance" (see ideas 2 and 6) must key on `(node, path-hash)` instead of node id. Ship a HUD dial: unique-nodes / total-references = live compression ratio.

**Impact 5 · Feasibility 5.** The single highest-leverage, lowest-risk upgrade on this page. Do it in Phase 2.

---

## 2. THE TREE IS THE LIGHT CACHE — radiance mips in interior SVO nodes

**Technique.** Store a small radiance/irradiance record (RGB9E5 + dominant-direction cosine lobe, or 4-coeff SH) in *interior* SVO nodes, filtered up the hierarchy like a 3D mipmap. Secondary rays for **rough** surfaces then don't path-trace at all — they cone-trace the tree (VXGI, Crassin 2011), sampling prefiltered radiance at the mip level matching the cone footprint, while sharp specular keeps the real ray path.

**Why it wins.** VXGI's historical cost was *voxelizing the scene every frame* — we skip it entirely because **the scene already is the voxel structure**. The GI acceleration structure is free, always exact, and always in sync with edits. No other engine class gets this: mesh engines pay the voxelization tax, splat engines have no hierarchy to prefilter. Combined with P1 ReSTIR (sharp paths) this gives a roughness-routed hybrid: cheap noiseless diffuse/rough GI from the tree, reservoir-resampled paths only where mirrors demand it — the P5 NRC then only has to learn the residual, shrinking the bleeding-edge risk of the whole plan.

**Sketch.** Three passes. (a) *Inject*: after primary hits, scatter direct lighting into hit-leaf radiance slots (atomic add + count). (b) *Filter-up*: one compute dispatch per tree level, child-average into parents — this is exactly the P2 brick-mip machinery reused. (c) *Shade*: in the bounce shader, `if (roughness > τ) coneTraceTree() else pathTrace()`. Temporal EMA on the radiance slots gives stability for free. Under idea 1's DAG, radiance can't live on shared nodes (different instances see different light) — store it in a side-table keyed by path-hash, sized by the brick cache, LRU'd like bricks.

**Impact 5 · Feasibility 4.** Second-biggest win; the injection/filter passes are well-trodden compute.

---

## 3. SUB-VOXEL BITMASK MICRO-TRAVERSAL — 4× geometric resolution for 8 bytes

**Technique.** Every leaf voxel carries a 64-bit occupancy bitmask = its own 4×4×4 micro-grid. The traversal, on entering a leaf, runs a 3D-DDA over bits: one `u64` (or 2×`u32`) register, no memory reads, occupancy test = shift+mask. Effectively quadruples linear resolution — 64× more voxels — for 8 bytes per leaf.

**Why it wins.** This is the trick modern voxel tracers (Teardown-class) use to look far denser than their memory budget, and it directly attacks Euclideon's core claim (raw point density) with a 64:1 storage ratio they never had. It compounds through the whole plan: shadow rays popcount bits along the segment for cheap soft contact shadows; P4's neural-SDF gets a hard prior ("micro-detail may only exist inside set bits"), bounding its march; the bitmask *is* the finest LOD of idea 2's occupancy pyramid.

**Sketch.** Baker emits the mask per leaf (already has the source density). In WGSL, extend the P1 leaf-hit branch with a bounded (≤ ~12 iterations across a 4³ cell) DDA over bit indices; normals from the face of bit entry. No new passes, no new bindings beyond widening the leaf struct.

**Impact 4 · Feasibility 5.** Cheapest visible-density multiplier available. Do it in Phase 1–2.

---

## 4. TILE BEAM PRE-PASS — start every ray where the coarse world says to

**Technique.** Before per-pixel traversal, trace **one conservative beam per 8×8 tile** against only the top ~6 SVO levels, recording a guaranteed-safe entry depth `t_min` (and a fully-occluded flag). The full-res pass loads its tile's `t_min` and starts traversal there, skipping all coarse empty-space stepping.

**Why it wins.** This is the beam optimization from the original ESVO paper (Laine & Karras 2010) — routinely 30–50% traversal time removed, and *nobody in the WebGPU voxel scene bothers to implement it*. It's a superpower specifically at IVE's target scale: city scenes are mostly sky and street canyons, exactly the workloads where rays waste half their steps in coarse empty space. Sky tiles terminate at cost ≈ 1/64th of a pixel ray.

**Sketch.** One tiny compute pass (dispatch = tile count) writing `t_min` to a screen-tiles storage buffer; ray-gen reads it. The beam is just the P1 traversal with a fatter ray (tile frustum bounds → conservative node rejection) and an early depth-stop. ~60 lines of WGSL. Also becomes the natural home for idea 7's per-tile ray budgets.

**Impact 4 · Feasibility 5.** An afternoon of work for a double-digit frame-time cut. Phase 1.

---

## 5. SUBTREE → SPLAT COLLAPSE — the far field renders as Gaussians

**Technique.** At bake time (Python, EM/moment-matching fit), approximate every SVO subtree at each coarse level by 1–8 anisotropic Gaussians with fitted color/opacity, stored *in the interior node*. At render time, when a cone's footprint exceeds the node size, the ray **stops descending and analytically integrates the node's Gaussians** (the exact P3 machinery) instead of traversing deeper.

**Why it wins.** This creates a *continuous LOD spectrum across representations* — crisp voxels near, correctly filtered soft splats far, one tree, no popping, no impostor atlas. Distant geometry gets prefiltered anti-aliasing that point/voxel engines (Euclideon included — their far field is still discrete traversal, hence their signature shimmer) fundamentally cannot produce, and the far field costs O(pixels), not O(depth). Only possible in an engine where splat evaluation already lives inside the voxel traversal loop — which after P3, ours does.

**Sketch.** Baker: per interior node, fit ≤8 Gaussians to the subtree's density (moment matching is fine; EM if quality demands). WGSL: in traversal, `if (nodeExtent < conePixelFootprint * k) return integrateNodeGaussians(ray, node)`. Reuses P3's analytic integrator verbatim; the P2 stochastic-LOD TAA blend hides the switch level. Interacts cleanly with idea 1: fitted Gaussians describe *shape*, which is shared under the DAG.

**Impact 5 · Feasibility 4.** The "infinite draw distance that actually looks good" feature. Phase 3, right after the analytic integrator lands.

---

## 6. SHADE-ONCE VOXEL CACHE — texel-space shading without needing UVs

**Technique.** Decouple shading rate from frame rate: shade into a persistent world-space cache keyed by voxel id (+ path-hash under the DAG), not into pixels. Each frame, primary visibility resolves hit-voxel ids; a compaction pass finds ids whose cache entries are missing or stale (aged out, light changed, view-dependence threshold exceeded) and **only those** run the P3 neural-material MLP + lighting. Everyone else reuses last frame's shaded radiance.

**Why it wins.** Texel-space shading (Oxide/Nitrous-style) has always been throttled by one problem — meshes need a UV parametrization. **Voxels are their own parametrization**; the SVO hands us stable, unique, hierarchical shading keys for free. Result: neural-material cost stops scaling with resolution × frame-rate and starts scaling with *newly visible surface per frame* — typically 5–10% of pixels under normal camera motion. That's the difference between "tiny MLP per pixel per frame, feasible" and "P4/P5-sized nets, still feasible." It also stabilizes ReSTIR and the NRC (their inputs stop flickering).

**Sketch.** Passes: visibility (already exists) → hash-map lookup (open-addressing storage buffer keyed by voxel id, atomics for insert) → stream-compact misses (subgroup ballot + atomic append) → indirect-dispatch shade of just the miss list → gather into the frame. View-dependent terms (specular) split out and stay per-pixel; the cache holds the diffuse/latent-decoded part. Cache pressure managed with the same LRU discipline as P2 bricks.

**Impact 5 · Feasibility 3.** The hash-map + compaction plumbing is real engineering, but every piece is proven WebGPU compute. Phase 3–4 boundary.

---

## 7. VARIANCE-STEERED RAY BUDGETS — spend samples only where the image is unsure

**Technique.** Track per-tile luminance variance (from the P1 reservoirs and the TAA history — both already estimate it implicitly). Each frame, a scheduler pass converts variance into a per-tile ray budget (1–8 secondary rays), stream-compacts extra-ray requests into a work queue, and fires them via **indirect dispatch** — converged tiles pay ~0 extra, noisy tiles get the samples.

**Why it wins.** Uniform spp is the silent tax on every real-time path tracer: most of the screen converges in a frame or two while penumbras and glossy contact regions starve. Adaptive allocation typically buys 2–4× effective sample efficiency at fixed cost. Nobody else's inputs are this good: ReSTIR reservoir confidence (P1) and NRC prediction error (P5) are *exactly* variance oracles, sitting in buffers we already own. Also the natural hook for WebXR foveation later — fovea tiles simply get a budget multiplier.

**Sketch.** Small compute chain appended after TAA: variance reduce (8×8 tile) → budget map → compact ray requests (atomic append) → `dispatchWorkgroupsIndirect` on the bounce kernel. Rides on idea 4's tile buffer. HUD: rays/frame vs. uniform-equivalent, so Archimedes can see the win as a number.

**Impact 4 · Feasibility 4.** Standard-issue GPU-driven scheduling; the novelty is how good our oracles are. Phase 2–3.

---

## 8. RESERVOIRS THAT LIVE IN THE WORLD — SVO-anchored ReSTIR

**Technique.** Move (a copy of) the P1 ReSTIR reservoirs out of screen space into the SVO: each cached leaf/brick region keeps a small reservoir set of high-value light paths for surfaces in that cell. Screen-space reservoirs seed from and merge back into the world-space set each frame.

**Why it wins.** Screen-space ReSTIR's Achilles heel is that its knowledge dies with the pixel — camera cuts, disocclusions, and fast motion reset convergence exactly when the eye is most sensitive. World-anchored reservoirs persist: walk around a pillar and the far side *already knows* its dominant light paths. Beyond graphics, this is IVE's one unfair multiplayer trick: reservoirs keyed to world cells are **shareable state** — in a Xibudojo room, every client's path tracer can seed from lighting knowledge the room accumulated collectively (a few KB of reservoirs piggybacking the existing object-sync channel). No screen-space method can even express that.

**Sketch.** Extend the P2 brick-cache entry with N reservoir slots (light sample, target-pdf weight, M-count). In the bounce/shade pass: read world reservoir → RIS-merge with the pixel's canonical samples → write back with M-capping (bias control per the GRIS framing, Lin et al. 2022). No new passes — two extra buffer ops inside existing kernels. Eviction: reservoirs die with their brick, which is correct (unlit = unvisited).

**Impact 4 · Feasibility 3.** M-capping/bias discipline needs care (Archimedes will demand an A/B against screen-space-only), but the plumbing is modest. Phase 3, after P1 ReSTIR is measured-solid.

---

## 9. LATENT BRICKS — neural decompression on cache fill

**Technique.** Extend P2's compressed bricks to their logical extreme: store cold/streamed bricks as ~64–128-byte **latent codes**, and run a small decoder MLP as a compute pass that regenerates the full brick (occupancy + material latents + idea-3 bitmasks) into the pool *once, at cache-fill time*. The hot path traces plain decoded bricks — zero per-ray neural cost.

**Why it wins.** Palette/BC-class compression (already planned) plateaus around 4–8×; learned volumetric compression reaches 30–100× on structured content. At those ratios a city district travels over the network in megabytes — this is Euclideon's "stream unlimited detail from disk" claim, except over the *internet*, into a *browser tab*. The strategic unlock is amortization: because decode happens per cache-fill (tens of bricks/frame) rather than per ray (millions/frame), we can afford a decoder 100× bigger than any per-ray MLP in the plan — and it reuses the exact WGSL matmul/subgroup kernels P3 already builds.

**Sketch.** Python: per-brick autoencoder (shared decoder weights shipped once, ~100KB; per-brick latents streamed). Runtime: P2's fill path gains one indirect-dispatched decode pass over the frame's miss list before bricks are marked resident. Guardrail: lossy geometry is unacceptable up close, so latent bricks are for *distant/newly-streamed* LOD tiers; near-field bricks stream exact on promotion — the P2 LOD ladder already expresses this.

**Impact 5 · Feasibility 3.** Training pipeline is the long pole; runtime side is genuinely easy. Phase 4 era, alongside the other trained assets.

---

## 10. ONE NET TO FINISH THE FRAME — joint upscale + denoise conditioned on material latents

**Technique.** Render at 50–67% resolution and let a single small network do denoise + upscale + anti-alias **jointly** (DLSS-shaped, tiny), replacing P5's separate denoiser + TAA chain at the top tier. Its conditioning input is where we cheat: alongside the usual depth/normal/motion G-buffer, feed the P3 **8-byte material latent** and hit-voxel id per pixel.

**Why it wins.** Every external denoiser/upscaler must *infer* what a surface is from noisy RGB. Ours is *told* — the latent code literally is a learned description of the material generating those pixels, and the voxel id gives exact temporal correspondence (no motion-vector guessing at disocclusions). That conditioning advantage is unavailable to any engine whose materials aren't already latent codes — i.e., all of them. Rendering 2.25–4× fewer primary rays then pays for every neural pass in the pipeline combined.

**Sketch.** PyTorch training on our own P1–P3 renders (noisy-half-res + G-buffer + latents → clean-full-res); export weights to the P5 WGSL inference kernels (same matmul infra, one more consumer). Runtime: one compute pass replacing the P5 denoiser slot, behind the tier ladder — Mid/Low tiers keep plain TAA. This is a *scope reshaping* of P5, not an addition on top: same risk class, more leverage per trained weight.

**Impact 4 · Feasibility 3.** Bleeding-edge like P5, but each ingredient (tiny UNet in compute, our own training data, existing inference kernels) is a slice we planned to prove anyway.

---

## 11. SPLAT-PATCHED REPROJECTION — last frame's world, re-rendered from this frame's camera

**Technique.** Keep last frame's shaded primary hits as an on-GPU point set (position + radiance — effectively a transient splat cloud, isotropic Gaussians). Each frame, first **forward-splat that cloud from the new camera** (the P3 splat rasterization path), yielding a nearly complete image plus a hole mask; only the holes (disocclusions + moved objects) trace fresh primary rays.

**Why it wins.** Classic image-space reprojection stretches and smears at every silhouette because it warps a 2D grid; forward-splatting actual 3D points handles parallax correctly. Under normal motion, holes are 5–15% of pixels — primary-ray cost drops proportionally, and *worst-case* frame time flattens (fast camera = more holes = more rays, gracefully). Requires a real splat renderer and a path tracer in the same engine, which after P3 we uniquely have. Stacks multiplicatively with idea 6 (this reuses *visibility*, that reuses *shading*).

**Sketch.** Persist a hit-point buffer from the primary pass (pos, radiance, voxel id). New pass order: splat-scatter with soft z-test (atomic min on packed depth-radiance, standard WebGPU 3DGS practice) → hole-mask compaction → indirect-dispatch primary rays for holes only → merge. Voxel ids let the merge reject stale points (voxel edited/moved since shading). Tier-gated: any hint of ghosting on Low tier, fall back to full primary trace.

**Impact 4 · Feasibility 3.** The atomic-scatter splatting path is proven in browser 3DGS viewers; the risk is temporal artifacts, hence the hard fallback. Phase 3+.

---

## 12. EMISSIVE GAUSSIANS AS ANALYTIC AREA LIGHTS — NEE for free from P3 math

**Technique.** Let Gaussian leaves carry emission. The P3 analytic ray-Gaussian integral, run in reverse, gives a closed-form approximation of a Gaussian's radiant contribution and a solid-angle importance-sampling recipe toward it — so every glowing splat becomes a properly sampled **area light** for next-event estimation, feeding ReSTIR's candidate pool.

**Why it wins.** Area lights are where naive path tracers drown in noise, and "fuzzy glowing volume" (fire, plasma, hologram, spell effects — this is a dojo-metaverse, master's world runs on glowing things) is the worst case: no surface to sample. A Gaussian emitter has an *analytic* form for exactly this, making soft fuzzy lighting nearly noise-free at 1 spp where mesh engines need dozens of samples. The reuse chain is the elegance: one integral, written once for P3 geometry, powers direct light sampling (here), far-field LOD (idea 5), and hole-filling (idea 11).

**Sketch.** Extend the Gaussian leaf struct with an emission RGB. Build a small light list (compute cull of emissive leaves in/near frustum, atomic append). In the NEE step of the bounce shader: sample the Gaussian's projected solid angle analytically, evaluate transmittance along the shadow ray with the existing traversal, feed the sample as a ReSTIR candidate. No new passes beyond the light-list cull.

**Impact 3 · Feasibility 4.** Narrower than the ideas above, but almost pure reuse — a classic "second product of math we already paid for."

---

## Honorable mentions (real, smaller, do-anyway)
- **Spatiotemporal blue noise everywhere** (Wolfe et al.): one 128³ STBN texture drives every stochastic decision (LOD dither, reservoir taps, ray jitter). Perceptual noise floor drops a visible notch for ~zero cost. Fold into Phase 1.
- **Timestamp-query auto-tiering**: use `timestamp-query` to measure each pass live and let the tier ladder *self-adjust* per device instead of trusting `gpucheck.js` heuristics. Fold into the PerfScope HUD.

## Archimedes' ledger (ranking rationale, one line each)
| # | Idea | Impact | Feas. | Why this rank |
|---|------|:-:|:-:|---|
| 1 | Hash-consed world (SVDAG + latent split) | 5 | 5 | Biggest number (memory ×20–500) for least risk; P3 design already paid its cost. |
| 2 | Tree-as-light-cache (radiance mips) | 5 | 4 | Free acceleration structure kills VXGI's tax; de-risks P5. |
| 3 | Sub-voxel bitmasks | 4 | 5 | 64× density per 8 bytes; register-resident; days of work. |
| 4 | Tile beam pre-pass | 4 | 5 | 30–50% traversal cut, ~60 lines, in the original ESVO paper all along. |
| 5 | Subtree→splat collapse | 5 | 4 | Filtered infinite draw distance; Euclideon shimmer is unfixable in their rep. |
| 6 | Shade-once voxel cache | 5 | 3 | Breaks shading-cost × resolution × fps coupling; voxels solve texel-space's UV problem. |
| 7 | Variance-steered budgets | 4 | 4 | 2–4× sample efficiency; our variance oracles already exist as buffers. |
| 8 | World-space ReSTIR | 4 | 3 | Survives disocclusion; only method that can share GI across players. |
| 9 | Latent bricks | 5 | 3 | 30–100× streaming compression; decode amortized at cache-fill, not per ray. |
| 10 | Joint upscale+denoise on latents | 4 | 3 | Conditioning no other engine can feed its network; reshapes P5 rather than adding risk. |
| 11 | Splat-patched reprojection | 4 | 3 | Trace only disocclusions; needs splats+PT in one engine — we're the only ones with both. |
| 12 | Emissive Gaussian area lights | 3 | 4 | Near-free reuse of P3 math; noise-free fuzzy lights for a glowing world. |

**Sequencing note.** 1+3+4 slot into Phases 1–2 and compound everything after them. 2, 5, 7 ride Phase 3. 6, 8, 11, 12 are Phase 3–4 leverage. 9, 10 join the Phase 4–5 trained-asset wave. Nothing here blocks the master plan; everything here multiplies it. Each idea lands as its own bd child under the `IVE` epic and closes only on a measured, running demo — profile it or it didn't get faster. Whoo.
