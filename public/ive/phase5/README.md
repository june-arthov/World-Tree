# IVE Phase 5 (the slice) — Real-Time Path Tracing + Temporal Accumulation

**A genuine unbiased path tracer in a browser tab.** Every pixel shoots ONE full light path per frame
(camera → wall → cosine-sampled bounce → … → the ceiling light) — hopelessly noisy alone — and
temporal accumulation averages frames while the camera is still, so the image visibly *resolves*
from static to clean in a couple of seconds. Move the camera: it resets and re-converges. That
noise→clean transition IS Monte-Carlo variance shrinking ~1/n, and everything you see — colour
bleeding from the red/green walls, soft area-light shadows, multi-bounce GI — **emerges from the
math**; nothing is painted on.

The master plan rates full Phase 5 (the Neural Radiance Cache + learned denoiser) *bleeding-edge*;
per the plan this ships the honest **slice**: the Monte-Carlo spine the NRC would learn from.

## Run
WebGPU browser (Chrome/Edge 113+, Safari 18+) → **https://dreamballz.com/ive/phase5/**
Drag = orbit · wheel = zoom · **hold still and watch it converge** (the HUD counts accumulated spp).

## Verify
```bash
node public/ive/phase5/check_pathtrace.node.js   # → ALL-CHECKS-OK
```
- **RNG** (PCG): mean ≈ 0.5, variance ≈ 1/12, deterministic, input-sensitive.
- **Cosine-hemisphere sampling**: lobe mean direction aligns with the normal (dot > 0.999) and mean
  length = 2/3 (the analytic value); the pdf cancels Lambert so throughput is pure albedo.
- **Path estimator**: positive, finite, bounded; monotone in albedo (brighter walls → brighter room).
- **Temporal accumulation**: the running mean `acc += (x−acc)/n` is *exactly* the batch mean, and
  measured variance shrinks **65×** at 64 samples (theory: 64×).
The WGSL is a byte-faithful mirror of the verifier: same PCG, same ONB/cosine sampler, same Cornell
cellOf, same bounce loop (+ unbiased russian-roulette after 2 bounces), same running mean.

## Deferred (explicit — the rest of the summit)
Reprojection (accumulate *through* camera motion instead of resetting) · next-event estimation
(direct light sampling — big variance cut) · the **Neural Radiance Cache** itself (an online-adapting
MLP predicting radiance at path vertices, cutting paths short) · the learned WGSL denoiser + its
PyTorch trainer · ReSTIR reservoirs feeding it (the Phase-1 fable idea). Each is a further stone on
this verified spine.
