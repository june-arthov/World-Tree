# IVE Phase 3 — Hybrid Geometry + Neural Materials

One scene, two kinds of matter, **one traversal** — the combination the briefing calls out as existing
in no commercial engine: a **brick building whose material is a neural network** (view-dependent — it
glints differently as you orbit) beside a **tree whose foliage is 220 Gaussian splats** (soft, light
passes through, the solid trunk shows behind).

## Run
WebGPU browser (Chrome/Edge 113+, Safari 18+), served over HTTP → **https://dreamballz.com/ive/phase3/**
Drag = orbit · wheel = zoom.

## The two leaf powers
**Neural materials (the fable "latent atlas").** Every solid voxel carries only a *latent family
index*; the 8-float latent codes live in a tiny table and ONE shared 4×16-neuron MLP (869 weights, one
global buffer) maps `[latent + viewDir + lightDir] → [albedo, roughness, metallic]` per pixel, inline
in the WGSL. Millions of voxels cost bytes each; the network is stored once. `train_material.py`
(numpy) bakes genuinely trained weights (`material_mlp.bin`) that bind meaning to the latent genres
(metal roof glints at grazing angles, brick stays matte); without the file the demo ships
deterministic seeded weights through the byte-identical loader path.

**Analytic ray–Gaussian splats (the fable integration).** Foliage lives in the same walk: splats are
binned into 8³ cells; when the voxel DDA enters a new cell it evaluates each splat's contribution as
the **closed-form integral** of the Gaussian along the ray — `√(2π/a)·exp(−½(c−b²/4a))`, one exp +
one sqrt, no marching — and blends front-to-back with transmittance. Verified against brute numeric
integration to **2e-14** (machine precision) in the verifier.

## Verify
```bash
node public/ive/phase3/check_hybrid.node.js   # → ALL-CHECKS-OK
```
Checks: MLP forward vs hand-computed reference · view-dependence is real · weight-layout round-trip
(869) · analytic vs numeric ray–Gaussian over 60 random anisotropic cases · hybrid leaf pack/unpack ·
front-to-back transmittance. The WGSL mirrors this CPU source-of-truth exactly.

## Files
- `index.html` — self-contained WebGPU renderer (zero deps).
- `check_hybrid.node.js` — the no-GPU verifier + CPU source of truth.
- `train_material.py` — optional numpy trainer → `material_mlp.bin` (869 LE f32).

## Deferred (explicit, not silent)
Full covariance (rotated) Gaussians (demo uses axis-aligned anisotropic — the closed form is identical
with the full Σ⁻¹, already implemented in the verifier's 3×3 path); per-voxel unique latents (demo uses
family latents — same machinery, bigger table); subgroup-cooperative MLP evaluation (Phase 3.5 perf).
