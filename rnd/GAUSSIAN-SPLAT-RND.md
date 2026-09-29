# Gaussian Splatting — performance R&D + integration paths

Goal: render gaussian splats in the dreamfield as fast as possible, and pick the best
upstream to adopt (or technique to lift). Findings are grounded in the paper + repo READMEs.

## The bottleneck (why it's slow today)

The expensive part is not rasterization — it's the per-frame depth sort (back-to-front).
Our `SplatLayer.depthOrder` (in `public/farmforge/lib/splatlayer.js`) does `Array.from(idx)`
+ a JavaScript `Array.sort` on the CPU every camera move. Even `splat-gpu.js` (the WebGPU
path) calls the same CPU sort and just uploads the result. That's O(n log n) in JS — fine for
Percy's 32K splats, but it collapses past ~100K and is the one thing every serious renderer
replaces.

## The repo landscape (ranked)

| Repo | Stack | Sort | Status | Verdict |
|------|-------|------|--------|---------|
| antimatter15/splat (3.1k★) | WebGL | CPU (webworker) | baseline, quiet | what our SplatLayer already is |
| mkkellogg/GaussianSplats3D (2.9k★) | Three.js | WASM SIMD + octree | **UNMAINTAINED** ("use Spark") | skip as primary |
| **Spark** sparkjsdev/spark (3.6k★, 560 commits, active — 2 days ago) | Three.js | **Rust WASM** + LoD + streaming | active (World Labs) | **best WebGL/Three.js target** |
| WebSplatter (arXiv 2602.03207, Feb 2026) | WebGPU | **GPU radix sort** (wait-free) + opacity culling | research (code at anonymous.4open.science/r/webgs) | **speed ceiling** |
| KeKsBoTer/web-splat | WebGPU (Rust) | GPU radix sort | active | strong WebGPU baseline |

### The key finding
mkkellogg — the lib our `/splat/` page currently loads — is explicitly abandoned; its own
README redirects to **Spark** (sparkjsdev/spark), the World Labs / open-source renderer.

Spark 2.2 brings what "runs fast" actually means at scale:
  * **Level-of-Detail** (Spark 2.0 LoD + `streaming-lod` / `multi-lod` examples — "Marble 100"
    mini-world bubbles) — coarse splats at distance, fine up close.
  * **Rust WASM sort** (`rust/` crate + `spark-worker-rs`) — faster than mkkellogg's C++ WASM.
  * **spz compression** (Scaniverse's format) via `npm run assets:compress <ply>` — smaller
    than .ply/.splat and matches the internal format, so fastest load.
  * **SparkRenderer** — a THREE.js object you add to a scene (fits the dreamfield's model).

WebSplatter (arXiv 2602.03207) is the WebGPU ceiling: a wait-free hierarchical radix sort that
sidesteps WebGPU's missing global atomics, plus opacity-aware culling. Its benchmarks: the GPU
radix sort is 24× faster than antimatter15's CPU sort and 31× faster than mkkellogg's WASM sort;
a 2.5M-splat scene renders in 52.7 ms on a phone. 1.18–4.5× over SOTA.

## Integration options for the dreamfield

  A. Keep SplatLayer for ≤100K splats — Percy's head-ship (32K) already renders real gaussians
     at full speed. No work needed. (This is the current, correct state.)

  B. Adopt Spark for splat-heavy scenes — swap the `/splat/` page (and any new splat room) from
     mkkellogg to Spark. Gives LoD + streaming + Rust-WASM sort + spz. Constraint: Spark is
     modern-Three ESM, so it stays an isolate page (like /splat/ already is), NOT dropped into
     the r128 dreamfield scene.

  C. Port the GPU radix sort into `splat-gpu.js` — the WebGPU path already stores `sorted[]` as a
     separate storage buffer, so a radix-sort compute shader slots in cleanly and replaces the
     CPU `resortIfNeeded`. This is the 24–31× jump and the only route to million-splat real-time.

## Techniques worth lifting into SplatLayer (repo-agnostic)

  1. GPU radix sort (WebSplatter / KeKsBoTer) — replace the JS Array.sort.
  2. Octree culling (mkkellogg) or opacity-aware culling (WebSplatter) — don't sort/splat what's
     behind the camera or ~invisible.
  3. LoD (Spark) — distance-scaled splats.
  4. spz / .ksplat compression (Scaniverse / mkkellogg) — smaller + cache-optimized ordering.

## Recommendation

  * Now: stay on SplatLayer (Percy is already real gaussians at full speed).
  * Next: migrate `/splat/` from mkkellogg → Spark (it's the maintained path + LoD + spz).
  * Speed ceiling (only if we go big): port WebSplatter's GPU radix sort into splat-gpu.js.

Next concrete step if we proceed: prototype Spark on the `/splat/` page (pin a version from its
dist/, load one Percy .splat) and measure — that validates B cheaply before any C port.

## Sources
- WebSplatter: https://arxiv.org/abs/2602.03207 (code: https://anonymous.4open.science/r/webgs)
- Spark: https://github.com/sparkjsdev/spark
- mkkellogg (unmaintained): https://github.com/mkkellogg/GaussianSplats3D
- antimatter15/splat: https://github.com/antimatter15/splat
- KeKsBoTer/web-splat: https://github.com/KeKsBoTer/web-splat

---

# Planet-Earth systems: can GS replace polygons + textures?

Master's question: GS "runs very well in browser" — can it replace the Earth's polygon+texture
pipeline (height, terrain, clouds, mountains, oceans), including 4D GS for time-varying clouds/oceans?

## The honest core: GS is a *reconstruction* tool, the planet is *procedural/live*

GS's entire advantage is photorealistic reconstruction of a CAPTURED scene (photos → gaussians).
The Earth's surface is the opposite of that:
  * It's not a single captured scene — it's live data (GIBS daily imagery, live weather, live clouds,
    the aurora, quakes/fires that change hourly).
  * GS can't be re-trained daily, and a planet's surface detail at useful resolution would be
    trillions of gaussians (impractical + slower than the current path).
  * The current representation is already optimal for a smooth sphere: one 256×256 mesh + ~6
    equirectangular textures (day/night/height/normal/water/clouds). That's a handful of draw
    calls and already runs at full speed. GS of the same surface would be a regression.

So for the BASE surface (height/terrain/texture) — no. Polygons + textures + the real
GEBCO heightmap displacement (just shipped) is the right tool. GS doesn't improve it.

## What the research actually offers (and where it's real)

* 4D Gaussian Splatting (arXiv 2412.20720) — dynamic scenes as 4D Gaussians (space+time),
  sliced to 3D per timestamp. Successors: Disentangled4DGS (343 FPS), 4DGS-1K (1000+ FPS),
  MEGA (190× storage cut). ALL of these are CUDA TRAINING pipelines that fit captured VIDEO —
  they need a multi-view capture to train, then a rasterizer to play. There is no browser-side
  4DGS renderer; the web libs (Spark/gsplat.js) render STATIC splats only.
* WeatherEdit (Jumponthemoon/WeatherEdit, AAAI 2026) — adds rain/weather to a GS scene.
  Again a conda/CUDA training pipeline (~1 hr), not a live effect.
* ABot-Earth 0.5 — a generative 3DGS Earth model trained on satellite imagery, with LoD for
  web map engines. The closest thing to "Earth as GS," but it's a trained offline model, not a
  live/renderer drop-in.
* gsplat.js (huggingface/gsplat.js) — Hugging Face's JavaScript GS library (Three.js-like API).
  A web renderer, sibling to Spark — for rendering a CAPTURED splat in-browser.
* KHR_gaussian_splatting (Khronos glTF extension, Feb 2026) — the standard for storing splats in
  glTF (OGC + Khronos). The interoperability layer if we ever adopt GS assets.

## Where GS genuinely fits the planet (the honest niches)

  1. LOCAL captured detail — a specific place reconstructed as a splat you can fly into
     ("zoom into Everest"), sitting ON the polygon Earth as a child object. This is GS's real
     strength and the only place it beats polygons. Adopt via Spark or gsplat.js + the KHR
     standard. (Percy's head-ship is already exactly this — a local splat in the field.)
  2. Volumetric clouds/atmosphere — clouds are naturally soft/translucent, a decent gaussian
     fit. But the current rotating cloud veil already works and is cheaper; this is a polish
     swap, not a win.
  3. 4D clouds/oceans over time — the genuinely speculative one. 4DGS needs a captured cloud
     sequence to train (CUDA), and no browser renderer plays 4D splats. Not integrable today;
     the pragmatic path stays the current time-driven cloud layer + ocean shader.

## Recommendation

  * Base surface (height/texture/ocean floor): keep polygons + textures + heightmap displacement.
    GS is the wrong tool here.
  * Add LOCAL splat detail: yes — a place captured as a splat, dropped into the field as a child
    of the Earth (same pattern as Percy). Use Spark/gsplat.js + KHR_gaussian_splatting.
    → SHIPPED the foundation: `splat-objects.js` (a registry — `DreamfieldSplats.add(name, url,
    opts)` loads + places + manages any captured splat), `splats-panel.js` (list/toggle/opacity),
    and Percy refactored to be the first registered object. Any future captured place is one
    `DreamfieldSplats.add()` call away.
    → SHIPPED the second renderer path: `/splat-hf/` runs HuggingFace's gsplat.js (ESM via
    jsdelivr) as an alternative viewer — Percy loads through it (verified "✨ rendered …").
    → SHIPPED the SH data layer + shader: SplatLayer.parsePLY extracts `f_rest_*` (degrees 1–3),
    and buildSplats now wires a SH data texture (12 RGBA texels/splat) + `iShIndex` attribute,
    evaluated by a new `SPLAT_VERT_SH` vertex shader (the INRIA computeColorFromSH basis). Verified
    end-to-end on a real degree-3 PLY (Open3D's `mipnerf360_garden_crop_table.ply`, downsized to
    `public/splat/garden-sh.ply` — 30,923 gaussians, 45 SH coeffs each). View-dependent colour is
    live for any .ply-with-SH. (The .splat format still carries no SH — that's a format limit.)
  * 4D clouds/oceans: park it. Training-heavy, no browser runtime; revisit only if we capture a
    real cloud sequence and want an offline CUDA bake.

