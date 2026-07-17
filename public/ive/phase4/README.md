# IVE Phase 4 (the slice) — Procedural Neural-SDF Micro-Detail

**Zoom into the boulder. Keep zooming. The detail never repeats and never runs out** — because the
surface isn't stored anywhere. It is *generated at render time*: an Instant-NGP-style multi-level
**hash-grid positional encoding** feeds a tiny MLP whose bounded output displaces a base SDF. True 3-D
micro-geometry (overhangs and cavities, not a 2.5-D heightfield), non-periodic by construction
(spatial hashing), resolution-independent (the field is continuous at every scale).

The master plan rates full Phase 4 *research-frontier*; per the plan this ships the honest **slice** —
one surface, infinite zoom, the whole machinery real and verified.

## Run
WebGPU browser (Chrome/Edge 113+, Safari 18+) → **https://dreamballz.com/ive/phase4/**
Drag = orbit · **wheel = deep zoom** (that's the demo — go all the way in).

## What's inside
- **Hash-grid encoding** — 2 levels (8 + 32 cells/unit) × 4 features, 4096-entry tables, trilinear
  corner blend. Deterministic, continuous across cell boundaries, decorrelated across space.
- **Displacement MLP** — 8→16→1, tanh-bounded (±AMP world units = the march-safety bound).
- **Cone-traced LOD** (fable) — displacement amplitude fades with camera distance: far away the
  boulder is a smooth, cheap sphere; detail *emerges* as you approach. No aliasing, bounded steps.
- **Safe sphere-march** (fable) — steps damped by a lipschitz factor; any interior overshoot from
  the steep neural gradient is **bisected back onto the zero set** (12 halvings). Crevice shading
  comes free from the displacement sign.

## Verify
```bash
node public/ive/phase4/check_microsdf.node.js   # → ALL-CHECKS-OK
```
Checks: encoding determinism + trilinear continuity + spatial decorrelation · sphere-march converges
from **64/64 directions** and hits land ON the surface (bisection kills interior residuals) · normals
unit-length, radial on the smooth sphere, genuinely bent by displacement · LOD monotonically fades.
The WGSL is a byte-faithful mirror of this CPU source of truth.

## Files
`index.html` (self-contained WebGPU) · `check_microsdf.node.js` (verifier / CPU truth) ·
optional `micro_table.bin` / `micro_mlp.bin` (trained weights drop in byte-identically; without them
the demo ships deterministic seeded weights — a *procedural* neural field, honestly labeled).

## Deferred (explicit)
Training the field to reproduce a scanned material (the trainer mirrors Phase 3's `train_material.py`
pattern); embedding micro-SDF leaves as SVO leaf **type 2** inside the Phase 2/3 world (the machinery
composes — this slice proves the per-ray economics first); analytic MLP-gradient normals (autodiff
bake) to replace central differences.
