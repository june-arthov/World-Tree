# SpatialBot → Percy's spatial Q&A — adaptation R&D

*R&D · 2026-09-06 · the ask: "implement best aspects" of SpatialBot — assessed against the repo (per the pasted-plan rule: adapt, don't build the standalone thing). Companion to rnd/SPATIAL4J-ADAPTATION-RND.md and rnd/KORNIA-ADAPTATION-RND.md.* **Status: P1 + P2 + P3 shipped** — `field-perceive.js` (spatial Q&A grammar) + the `/api/dreamfield/perceive` spatial fast-path + the Percy HUD situation readout (computed geometry: band · Earth angular size · R⊕).

---

## The one sentence

SpatialBot is a **PyTorch VLM** (a fine-tuned multimodal model) — it can't drop into this Node box, and its training pipeline is out of scope — but its one *idea* is cheap to steal and directly upgrades Percy: **feed the vision model the RGB image AND the depth map as a second image, and ask precise spatial questions.** The dreamfield already has both halves (a vision eye, and now the depth math from `field-camera.js`); what it lacks is *combining* them into spatial Q&A.

## What SpatialBot actually is (grounded from its README)

- The official repo for **"SpatialBot: Precise Spatial Understanding with Vision Language Models"** (ICRA 2025; SJTU/Stanford/BAAI/PKU/Oxford/SEU).
- A **multi-image VLM** built on Bunny (a lightweight multimodal model): a Phi-2/Phi-3/Qwen/Llama LLM + a CLIP/SigLIP/EVA-CLIP vision tower, fine-tuned on **SpatialQA** (RGB + depth question-answer pairs).
- The defining pattern: it takes **two images — the RGB and the depth map** — plus a question like *"What is the depth value of point <0.5, 0.2>?"* and answers with a precise number, not a caption.
- An **embodiment** variant (SpatialQA-E) turns it into a Vision-Language-Action model for pick-and-place — predicts a delta position per frame.
- Python + `transformers` + CUDA; a model you download and run, not a library you import into a web app.

So the durable, portable idea is the **RGB⊕depth spatial Q&A pattern**, not the weights.

## What the dreamfield already has (the seams)

| SpatialBot piece | dreamfield today | where |
|---|---|---|
| the "eye" (vision model) | **Percy's perceive** — a pixel-truth vision copilot (`glance/ground/detect/trace/crop` + `see`) | `server/services/perceive.js`, the vision-toolkit (Anionex), `/api/dreamfield/see` |
| the depth map | **`field-camera.js`** (just shipped — intrinsics, project/unproject, depth) + Percy stereo (L/R disparity) | `public/dreamfield1/field-camera.js`, `public/farmforge/lib/percy-stereo.js` |
| spatial questions in field terms | the **field-lexicon** scale + graticule (bearing/distance/altitude) + `field-spatial.js` (haversine, containment) | `field-lexicon.js`, `dreamfield1-graticule.js`, `field-spatial.js` |

The gap is the *join*: Percy sees pixels and can compute depth, but the two never meet — there is no "what is the depth / position / angular size of the thing I'm looking at" query. SpatialBot's pattern is exactly that join.

## The adaptation — "best aspect" = RGB⊕depth → spatial Q&A

Do **not** download the model. Implement the *pattern* on top of what's here:

```
perceive (upgraded)
  see(image)                    -> what Percy sees          (today: caption + detect)
  seeDepth(rgb, depth, q)       -> a spatial answer          (NEW: the SpatialBot pattern)
      q: "depth at <u,v>"       -> field-camera.unproject(u, v, depth, K)   + the answer in field units
      q: "size of that scout"   -> angularSize(sizeM, dist)  + "it spans 0.2°"
      q: "how far to Earth"     -> graticule.readout(altKm)  + the tone
```

Concretely: the perceive endpoint learns to answer a small set of **spatial question types** by calling the geometry modules (`field-camera` + `field-spatial` + `graticule`) *instead of* a general vision model, and only hands the RGB/depth to a vision model when the question genuinely needs pixels (detection/trace). This is the "ground truth first, vision second" split already drawn in `SUPERVISION-CV-INGEST.md` — the depth and position are *computed*, not guessed.

## What it unlocks

- **Percy answers "where", not just "what".** "The gold wisp is at depth 1.4, 3° left of home" instead of "I see a gold dot."
- **The perception is grounded, not hallucinated.** Depth and angular size come from the same camera model the renderer uses — so Percy's numbers match what you see, to the pixel.
- **No new model, no new runtime.** It's a query router over modules that already exist — the opposite of adopting a 3B-parameter PyTorch model.

## Phasing

- **P1 — the spatial Q&A grammar.** A pure `perceive-query` module: parse a question into a spatial op (`depth`, `size`, `distance`, `bearing`, `containment`) + resolve it via `field-camera`/`field-spatial`/`graticule`. Node-testable: "depth at <0.5,0.5>" → a number.
- **P2 — wire the perceive endpoint.** `/api/dreamfield/see` (or a sibling `/see/spatial`) routes spatial questions to the grammar, falling back to the vision model only for pixel questions.
- **P3 — Percy's HUD.** The perceive panel surfaces the spatial answers (depth/size/distance) alongside the existing caption — the "situation readout" from `PERCY-PERCEPTION-UPGRADES.md`.

## Guardrails / notes

- **Ground truth first.** The spatial answers are computed from the field's own camera/scale — the vision model is only for what has no ground truth (detection, semantics). Same law as `SUPERVISION-CV-INGEST.md`.
- **No PyTorch on prod.** SpatialBot's model, if ever wanted, runs as a sidecar on the offline/cuda box (the same seam as the Kornia + supervision sidecars) — never `pip install torch` on the Node box.
- **Privacy holds.** Any real-camera pixels stay consent-gated behind the existing `viewcam`/faceforge law; the synthetic field depth is computed from the renderer, not a camera.

## Open questions for master

1. Should the spatial Q&A be a **separate endpoint** (`/api/dreamfield/see/spatial`) or folded into the existing `/see` with a `mode:'spatial'` flag? (Folded is my lean — one eye, one entry.)
2. Do you want the **depth map rendered** as a live second channel Percy can read (a "depth vision" toggle), or is on-demand spatial Q&A enough for now? (On-demand first.)
3. If a real SpatialBot-grade VLM is ever wanted, is there a **cuda box** to stand up the sidecar, or keep it cloud/API? (Keep it cloud/API for now — no local GPU.)

## Where it lives (existing)

- Perception: `server/services/perceive.js`, the vision-toolkit (Anionex), `/api/dreamfield/see`
- Depth/camera: `public/dreamfield1/field-camera.js` (shipped this round), `public/farmforge/lib/percy-stereo.js`
- Scale/distance: `public/dreamfield1/field-spatial.js`, `field-lexicon.js`, `dreamfield1-graticule.js`
- The "ground truth first" precedent: `rnd/SUPERVISION-CV-INGEST.md`, `rnd/PERCY-PERCEPTION-UPGRADES.md`
