# Project Infinite Voxel Engine (IVE) — master R&D plan

**Owner:** Dr XR 🩺 (rendering R&D) · **Critic:** Archimedes 🦉 (feasibility/measurement) · **Builder:** the sandbox dev-agent (fable) + master.
**Thesis:** a browser-only WebGPU "Unlimited Detail" engine that fuses **SVO raycasting + 3D Gaussian-splat hybrid geometry + neural materials + procedural neural-SDF micro-detail + a neural radiance cache path-tracer** into ONE unified pipeline. Beat Euclideon's original by x10 by merging techniques it never had, and go a further "fable tier" beyond the briefing's own x10 moves.

## Reality grounding (Archimedes speaks first)
- **Greenfield + isolated.** IVE lives in `public/ive/` as self-contained WebGPU (`navigator.gpu`, WGSL). It does NOT touch the WebGL forge (three r0.168) or `web/`. Zero deps. No boundary risk.
- **Shares direction, not code, with the forge WebGPU track** (bd `si9`/`60u`/`5ap`/`6wd`, epic `69m`). Reuse `public/farmforge/lib/gpucheck.js` for capability/tier detection.
- **Honest feasibility ladder** (do NOT pretend these are equal):
  - **Phase 1–2 (SVO raycast + virtualized streaming): SHIPPABLE now.** Well-trodden (webgpu-svo, GigaVoxels, NanoVDB). This is the real, deliverable core.
  - **Phase 3 (3DGS hybrid + neural materials): AMBITIOUS but real.** Tiny MLPs in WGSL are feasible; 3DGS-in-SVO is novel integration work.
  - **Phase 4 (procedural neural-SDF micro-detail): RESEARCH-FRONTIER.** Instant-NGP-style hash-grid + MLP marched per-ray is heavy; needs aggressive budget gating.
  - **Phase 5 (neural radiance cache + CNN denoiser in WGSL): BLEEDING EDGE.** A real-time NRC + learned denoiser as compute shaders in a browser is a genuine research result, not a weekend. Plan it; prove a slice; don't promise the moon on a deadline.
- **Every phase ships as its own runnable `index.html` + Python prep + README.** A phase is DONE only when it runs in a WebGPU browser at a measured frame rate — Archimedes: "profile it or it didn't get faster."

## Unified architecture (the spine all phases extend)
```
                          ┌────────────────────────────────────────────────┐
  camera ─► ray gen ─►    │  SVO / NanoVDB traversal (compute)              │
                          │   leaf types: 0 solid · 1 gaussian · 2 proc-SDF │
                          │   virtualized brick cache ← indirection table   │
                          └───────────────┬────────────────────────────────┘
                                          │ hit (pos, normal, leaf-desc)
                     ┌────────────────────┼─────────────────────┐
              neural material MLP    gaussian blend        proc micro-SDF march
                     └────────────────────┼─────────────────────┘
                                   path-trace bounce(s) ─► noisy radiance
                                          │
                              Neural Radiance Cache + CNN denoiser (compute)
                                          │
                                   TAA / reproject ─► frame
```
One SVO, three leaf kinds, one shading path that escalates from direct light → 1-bounce GI → full path-trace as the device tier allows.

## The phases (briefing x10 move + our FABLE upgrade beyond it)

### Phase 1 — Core SVO raycaster (foundation) · SHIPPABLE
- Blueprint: `github.com/willusher/webgpu-svo`. Paper: Laine & Karras 2010 (ESVO).
- Deliver: single-file WebGPU, full-screen ray gen, per-pixel SVO traversal in a compute/fragment shader, orbital camera, directional light + voxel-face normals. Python `.vox` baker via OpenVDB.
- Briefing x10: **1-bounce GI** (4–8 hemisphere secondary rays, blend indirect).
- **FABLE upgrade → ReSTIR-style reservoir GI.** Instead of naive 4–8 random bounces per pixel every frame, keep a per-pixel *reservoir* that importance-resamples the best indirect samples across frames + spatial neighbors (ReSTIR DI/GI). Same cost, dramatically less noise → the "impossibly clean GI at 1 spp" look. (Bitterli et al. 2020.)

### Phase 2 — Virtualized streaming (city scale) · SHIPPABLE
- Blueprints: GigaVoxels (out-of-core SVO), NanoVDB (runtime sparse structure).
- Deliver: multi-res brick cache (32³/64³), CPU LRU, GPU buffer pool, indirection 3D texture, hot-pink miss debug.
- Briefing x10: **stochastic LOD blend + TAA** (per-pixel random pick between adjacent LODs → no popping). Paper: Viitanen 2021.
- **FABLE upgrade → feedback-driven prefetch + async readback.** The shader writes a *visible-brick request buffer*; the CPU reads it back (WebGPU `mapAsync`) and streams exactly what the camera will need next frame, priority-ordered by screen-space error — Nanite's feedback loop, not guesswork. Add compressed bricks (BC/ASTC-style palette) to fit more in the pool.

### Phase 3 — Hybrid geometry + neural materials · AMBITIOUS
- Blueprints: `gsplat.js` (WebGPU 3DGS), NeuMIP neural textures.
- Deliver: leaf type 1 = 3D Gaussian (mean/covariance/color/opacity) blended when a ray enters; solid voxels store an 8-byte neural descriptor → tiny 4×16 MLP (weights in a global buffer) → view-dependent albedo/roughness/metallic.
- Briefing x10: **one scene, both** — a neural-material brick building beside a Gaussian-splat tree.
- **FABLE upgrade → analytic ray-Gaussian integration + shared-weight material atlas.** Integrate the Gaussian along the ray segment analytically (not step-sampled) for crisp fuzzy geometry cheaply; store material MLP weights once and index per-voxel (an 8-byte descriptor is a *latent code*, weights shared) so millions of voxels cost kilobytes. Use WGSL subgroup ops to evaluate the MLP cooperatively.

### Phase 4 — Procedural infinite detail · RESEARCH-FRONTIER
- Principle (not code) from nvdiffrast. Instant-NGP hash-grid positional encoding.
- Deliver: leaf type 2 = procedural micro-geometry. Ray enters a micro-march loop through a baked MLP-SDF (4×32) with hash-grid encoding → true volumetric sub-voxel detail (overhangs, cracks), non-periodic. Python trainer exports few-KB weights.
- Briefing x10: true volumetric virtual displacement (not 2.5D heightfield) in an SVO — no engine does this real-time.
- **FABLE upgrade → cone-traced LOD on the neural SDF + analytic normals.** March with a cone (pixel footprint) so micro-detail auto-LODs (no aliasing, bounded steps), and get normals from the MLP's analytic gradient (autodiff-baked) instead of finite differences — sharper + cheaper. Hard per-ray step budget gated by PerfScope tier.

### Phase 5 — Neural radiance cache (cinematic path tracing) · BLEEDING EDGE
- Blueprint: NVIDIA NRC.
- Deliver: Phase-1 shader → path tracer at 1–2 spp (very noisy); screen-space radiance cache; a small CNN/ViT denoiser as a WGSL compute shader; PyTorch pre-train (noisy↔clean voxel renders) → baked weights; TAA + reprojection for temporal stability.
- Briefing x10: full city + infinite detail + neural materials + multi-bounce path-tracing at interactive rates, in a tab — world-first.
- **FABLE upgrade → online-adapting NRC (train a little every frame).** The radiance cache MLP fine-tunes on the fly from the path-tracer's own samples (NRC's real trick) so it generalizes to any scene without a pretrained denoiser bottleneck; pair with ReSTIR (Phase 1) feeding clean samples in. Fallback path: if the device can't sustain training, degrade gracefully to the Phase-1 ReSTIR GI (the ladder always has a floor).

## Cross-cutting (every phase honors these)
- **Device-tier ladder** (via `gpucheck.js` + adapter limits): High = full path-trace/NRC · Mid = 1-bounce ReSTIR GI · Low = direct light only. The engine never white-screens; it *degrades*.
- **PerfScope-style HUD**: live ms/frame, ray/s, brick-cache hit rate, MLP-eval count, VRAM — Dr XR perceives the dials, same discipline as the forge.
- **Testing**: node-testable pure helpers (octree math, morton codes, ray-box, LRU policy, MLP forward on CPU) + a headless WebGPU smoke (Chrome-for-Testing `--enable-unsafe-webgpu`) asserting the canvas renders non-black + frame-time budget.
- **Deliverable per phase**: self-contained `index.html` (+ Python prep + README, heavily commented; WGSL explains the WHY).

## How WE build it (our stack)
- **Dr XR sandbox (fable)** drafts each phase in the Docker dev-agent → reviewable patch → owner-review in `/agent/console/` → land under `public/ive/`. Phase specs are self-contained (the sandbox is offline — no repo fetch; the architecture is spelled out inline from the blueprints).
- **Archimedes** gates each phase: runs, renders non-black, hits the frame budget, the x10 claim measured — else BACK TO THE BATH.
- **bd epic** `IVE` with a child per phase + per FABLE upgrade; close only on a measured, running demo.

## Round-2 fable upgrades — adopted per phase (see rnd/IVE-FABLE-UPGRADES.md, ranked)
Dr XR's 12 cross-technique synergies, curated into the roadmap (moat: each subsystem is infra for the others):
- **Phase 2 gains:** #1 **SVDAG hash-consing** (memory ×20–500, feas 5) · #4 **tile beam pre-pass** (30–50% traversal cut, ~60 lines, feas 5) · #3 **sub-voxel bitmasks** (64× density / 8 bytes) · #9 **latent bricks** (30–100× streaming compression, decode at cache-fill).
- **Phase 3 gains:** #5 **subtree→splat far-field collapse** (filtered infinite draw distance — Euclideon's shimmer is unfixable in their rep) · #6 **shade-once voxel cache** (texel-space shading, no UVs) · #12 **emissive Gaussians as analytic area lights** (near-free from the P3 ray-Gaussian math).
- **Phase 5 gains (de-risks the bleeding edge):** #2 **the tree IS the light cache** (radiance mips in interior SVO nodes → free VXGI, no per-frame voxelization tax; roughness-routed: cone-trace tree for rough, ReSTIR paths for sharp, NRC learns only the residual) · #7 **variance-steered ray budgets** · #8 **world-anchored ReSTIR reservoirs** (survive disocclusion; shareable across players) · #10 **joint upscale+denoise conditioned on material latents** · #11 **splat-patched reprojection** (trace only disocclusions).
- **Fold-into-Phase-1 now:** spatiotemporal blue noise (one 128³ STBN drives every stochastic decision) · **timestamp-query auto-tiering** (measure each pass live, self-adjust the tier ladder instead of trusting gpucheck heuristics).

## The honest summit
Phases 1–3 are a genuinely best-in-class browser voxel engine we can ship. Phases 4–5 are research we *approach* — proving slices (a cone-traced neural SDF patch; an online-adapting NRC on one scene) rather than claiming the finished cathedral. That honesty is the difference between a demo and a lie. Whoo.
