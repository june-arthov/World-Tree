# OPEN-SOURCE-UPGRADES — real repos to upgrade game systems · consistent scene · media

Mark's "open sourcery on HuggingFace/GitHub" pass, 2026-06-26. Scouted + **reachability-confirmed**
(curl 200 via CDN). Honest framing: these are real upgrade PATHS, not drop-ins — most are ES-modules
coupled to NEWER three, while our pages run **three r128 global**. So integration = an isolated
module page or a three-version bump, not a `<script>` add. Tagged by integration cost.

Tags: **[WIRE]** integrable with modest effort · **[NORTH]** real but heavy/version-gated.

## The scouted repos (all 200, CDN-reachable)
| repo | size | upgrades | cost |
|---|---|---|---|
| **mkkellogg/GaussianSplats3D** (`@mkkellogg/gaussian-splats-3d`) | 205KB | the **gaussian-splat render tier** + splat UI (Mark's "splat tools"); aligns with our dreamball/farm-data | **[NORTH]** ESM + newer-three; isolated splat page or three bump |
| **HuggingFace transformers.js** (`@huggingface/transformers`) | 744KB | **depth estimation** (depth-anything/MiDaS) → lift an uploaded image into real 3D relief (upgrades DROP→BLOOM + media import); runs in-browser, no server | **[WIRE-effort]** big model download; lazy-load on a tool |
| **three GLTFLoader / GLTFExporter** (jsm) | 108/78KB | **import a GLB → blocks**, **export composition → GLB** (SCENE-PACKAGE F2 — the portable scene package) | **[WIRE]** jsm targets newer three; vendor an r128-compatible build or isolate |
| (ref) loaders.gl · three-geo · CesiumGS | — | quantized-mesh **terrain LOD streaming** (planet→street refinement) | **[NORTH]** |
| (ref) antimatter15/splat · nerfstudio/gsplat | — | splat training/viewing alternates | **[NORTH]** |

## How they fold into the continue plans
- **Game systems / splat tools** → SCENE-PACKAGE F7 + OPEN-SKY R5: GaussianSplats3D becomes the
  render upgrade where particles stand in today. Build path: an **isolated `/farmforge/splat.html`**
  module page (newer three + the lib) so it doesn't disturb the r128 surfaces, then bridge. NORTH.
- **Consistent scene / media import-export** → SCENE-PACKAGE F2: GLTFLoader/Exporter = a block tree
  ⟷ GLB. A composition exports as a `.glb` anyone opens anywhere; a dropped `.glb` imports as blocks.
  Highest-ROI open-source pull — makes packages truly portable. WIRE (vendor an r128 GLTF build).
- **Uploading media → 3D** → transformers.js depth estimation: a dropped image gets a real depth map
  → the BLOOM lifts by TRUE depth, not just brightness. Lazy-loaded behind a tool (heavy model). WIRE-effort.

## The honest rule (held)
Reachable ≠ integrated. Our surfaces are r128-global; these are ESM/newer-three. So: **isolate first**
(a dedicated module page per heavy lib), prove it there, then bridge — never bolt an ESM lib onto an
r128 page and call it done. Version bump (r128→r160) is a separate, larger decision (the whole stack
moves). Don't fake splats as shipped; particles remain the verified render until a splat page proves out.

## Recommended first open-source pour (when chosen)
**GLB import/export via GLTFLoader/Exporter** (SCENE-PACKAGE F2) — lowest cost, highest portability
payoff, and it makes every composition a real shareable scene-package. Then depth-estimation for media,
then the splat page.

See SCENE-PACKAGE-RND.md, OPEN-SKY-MAP.md, THE-FOLD.md, [[farmforge-dreamfield]],
DREAMBALL-RENDERING-SPEC (splat north-star), [[rendering-upgrade-roadmap]].
