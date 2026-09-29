# Kornia → the dreamfield's perception — adaptation R&D

*R&D · 2026-09-06 · the ask: "can Kornia be implemented into systems?" — assessed against the repo (per the pasted-plan rule: adapt, don't build the standalone thing). Companion to rnd/SPATIAL4J-ADAPTATION-RND.md.* **Status: P1 + P3 shipped** — `field-camera.js` (the geometric core: intrinsics, project/unproject, angular size, depth, stereo) + percy-stereo depth (disparity reads a depth via the one camera model, f·B/d).

---

## The one sentence

Kornia is **Python/PyTorch** — it can't drop into this Node box — and its headline feature (auto-differentiation) is *not what the field needs* (the field renders, it doesn't train). But its **geometric-vision core** (camera intrinsics, projection/unprojection, depth, epipolar primitives) is exactly the math behind Percy's "see" and the Gaussian splatting, and that part is small enough to port as one pure JS module.

## What Kornia actually is (grounded from its README)

- A **differentiable computer vision library for PyTorch** (Apache-2.0, 11.3k★), subtitled "Geometric Computer Vision Library for Spatial AI".
- Two big pillars: (1) **differentiable image processing** (color, filters, geometry, augmentations — the "executable spec" the roadmap boasts), and (2) **geometric vision** (camera models, epipolar geometry, homography, depth, structure-from-motion primitives).
- The value proposition is **auto-differentiation + GPU** — you can backprop through an image transform or a geometric op inside a training loop.

The distinction that matters for us: Kornia's *differentiable* half is for **training models**; its *geometric* half is for **understanding cameras and 3D**, and those are two different uses. The field needs the second, not the first.

## What the dreamfield already has (the seams)

| Kornia concept | dreamfield today | where |
|---|---|---|
| camera model / projection | Three.js camera + the field-lexicon **angular framing** (angle→arc the world fills) + camera-clip (near/far from Earth) | `field-lexicon.js`, `dreamfield1-camera-clip.js` |
| "seeing" (project 3D→2D) | **Percy's eye** — the pixel-truth vision copilot | `server/services/perceive.js`, the vision-toolkit (Anionex), `/api/dreamfield/see` |
| stereo / disparity → depth | **Percy stereo** — capture L/R, diff + disparity map | `public/farmforge/lib/percy-stereo.js`, `rnd/PERCY-PERCEPTION-UPGRADES.md` |
| 3D from images (SfM) | **Gaussian splatting** — the earth data + splat layer + the 4DGS plan | `public/dreamfield1/gauss-splat.js`, `public/farmforge/lib/splatlayer.js`, `rnd/4DGS-RND-PLAN.md`, `rnd/SPLAT-EARTH-RESEARCH.md` |
| the runtime reality | **no Python CV on prod** — Node box; the established pattern is a Python *sidecar* on a separate machine | `rnd/SUPERVISION-CV-INGEST.md` |

So the dreamfield has **cameras, eyes, and splats** — but the *geometry* is ad-hoc: no canonical camera-intrinsics/projection module, no depth-from-disparity math, and the "see" pipeline reaches out to an external vision toolkit rather than computing its own geometry.

## The verdict

Two separable answers, both "adapt, don't install":

1. **The geometric core → port it.** Camera intrinsics (K), project/unproject, depth, epipolar/baseline math are a few hundred lines of pure math with no dependencies. That belongs in the repo as a JS module, exactly like `field-spatial.js` now holds the Spatial4j model. It is node-testable against known camera/projection truths.

2. **The differentiable/heavy half → sidecar, not prod.** Anything that genuinely needs autograd or GPU (training a splat model, differentiable SfM refinement) runs in a **Python sidecar on a separate machine** — the *same* seam `SUPERVISION-CV-INGEST.md` already drew for Roboflow/supervision. Kornia is no different: it's a Python/PyTorch tool that belongs on the offline/cuda box, called over a narrow contract, never `pip install`ed on the Node prod.

## The adaptation — `field-camera.js` (the geometric core, ported)

```
field-camera
  intrinsics(fov, aspect)      -> the K matrix + focal in pixels (the K Kornia's camera module builds)
  project(point, K, pose)      -> 3D world point -> 2D pixel (the pinhole projection)
  unproject(px, py, depth, K)  -> pixel -> 3D ray point (what "see" needs to aim)
  depthFromDisparity(d, baseline, f)   -> disparity -> depth (percy-stereo's missing math)
  baselineTriangulate(pL, pR, K, baseline) -> two-view triangulation (the epipolar primitive)
  angularSize(sizeM, dist)     -> the field-lexicon angular framing, in the same camera model
```

Why this is the *right* size of port: the field renders with Three.js (which already has its own camera + projection), so `field-camera.js` isn't a second renderer — it's the **readable, testable reference** for what the camera *means* (intrinsics, depth, angular size), which is what Percy's "see", the stereo, the splats, and the graticule all keep re-deriving by hand.

## What it unlocks

- **Percy sees geometry, not just pixels.** `unproject` + `depthFromDisparity` turn a stereo pair into a real depth map in the field's own scale (through the field-lexicon bridge from the Spatial4j port) — the "Percy sees geometry" goal from `SUPERVISION-CV-INGEST.md`, done with one coherent camera model instead of scattered math.
- **Splats get a camera model.** Gaussian splatting is *literally* projecting 3D Gaussians through a pinhole K; the splat layer can consume `field-camera.js` instead of its own projection.
- **The graticule + angular framing unify.** `angularSize` ties the field-lexicon's angle math to the same K, so "Earth fills half the view" and "this scout is 0.2° across" are one formula.

## Phasing

- **P1 — `field-camera.js` core.** `intrinsics` / `project` / `unproject` / `angularSize`, node-tested against known pinhole truths (a point at the principal axis projects to the image centre; a known fov gives the known focal).
- **P2 — depth + stereo.** `depthFromDisparity` + `baselineTriangulate`, node-tested (a known baseline + disparity gives the known depth).
- **P3 — wire it.** Percy's perceive reads `unproject`/`depth`; `percy-stereo` uses `depthFromDisparity`; the splat layer takes the camera model; the graticule's bearing/angular math routes through `angularSize`.
- **P4 — the sidecar seam (only if a heavy differentiable job ever lands).** Kornia proper in a Python sidecar for splat training / differentiable SfM, behind a narrow `/api/forge/jobs`-style contract — never on prod.

## Guardrails / notes

- **Port the math, not the library.** Kornia is Apache-2.0 (permissive), but nothing is copied — we re-derive the pinhole/geometric math in JS with our own tests, same as the Spatial4j port.
- **One camera model.** Three.js remains the renderer; `field-camera.js` is the *reference* that the perception/splat/graticule code consumes so they agree on K and depth — not a competing renderer.
- **No training in the field.** The field is a live renderer, not a training loop; the differentiable half of Kornia is explicitly out of scope for prod and belongs in a sidecar.
- **Percy's privacy law holds.** Depth/geometry from the field's own synthetic camera is fine; any real-camera pixels stay consent-gated behind the existing `viewcam`/faceforge law.

## Open questions for master

1. Is there a **real training/splat-refinement job** on the horizon that would justify standing up the Python sidecar now, or is the pure-JS `field-camera.js` core the whole near-term need? (My lean: the JS core; sidecar only when a differentiable job actually lands.)
2. Should `field-camera.js` be the single source of truth for **K + projection** across the splat layer too, or just for Percy/perception? (Splat layer = higher-risk change; perception first.)
3. The vision-toolkit (Anionex) already does detect/trace/crop — should the JS camera model *complement* it (geometry on our side, pixels on theirs) or *replace* parts of it? (Complement is my recommendation.)

## Where it lives (existing)

- Camera/scale: `public/dreamfield1/field-lexicon.js`, `dreamfield1-camera-clip.js`
- Perception: `server/services/perceive.js`, the vision-toolkit (Anionex), `/api/dreamfield/see`
- Stereo: `public/farmforge/lib/percy-stereo.js`, `rnd/PERCY-PERCEPTION-UPGRADES.md`
- Splats: `public/dreamfield1/gauss-splat.js`, `public/farmforge/lib/splatlayer.js`, `rnd/4DGS-RND-PLAN.md`
- The sidecar precedent: `rnd/SUPERVISION-CV-INGEST.md`
