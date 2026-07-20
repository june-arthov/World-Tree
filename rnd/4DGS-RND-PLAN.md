# 🝔 THE 4D GAUSSIAN RnD PLAN — DreamBallz Phase Map
*(Fable × XIBU · 2026-07-19 · forged from a 104-agent deep-research sweep — every claim below survived 3-verifier adversarial review unless marked. Companion docs: 06-TETRAHEXEL-CODEX, 08-EUCLIDEON, 02-phased-plan.)*

## ⭐ THE HEADLINE VERDICTS

**1. "Each splat = a pixel in 4D space" is REAL, PUBLISHED MATH — adopt with pride.**
Yang et al.'s native 4DGS builds a full 4D covariance (scales sx,sy,sz,**st** + 4D rotation as a
*pair of quaternions*); rendering = slice at time t → the 4D gaussian factorizes into a conditional
3D gaussian × a **1D temporal-opacity marginal** p(t). Splats have intrinsic temporal extent — they
fade in and out of existence natively (sudden appearances handled; deformation fields struggle).
**4D-Rotor GS** (SIGGRAPH 2024) parameterizes 4D rotation with rotors — and when the temporal
bivectors are zero, the rotor reduces to a plain quaternion: **static 3DGS is a special case of the
same primitive.** One atom for frozen and flowing worlds — the tau doctrine, in the literature.

**2. The closest published soul-sibling to the tetrahexel: Spacetime Gaussians (STG)** —
per-primitive temporal opacity + polynomial motion baked INSIDE each splat, no external field.
Demonstrated 8K@60 lite on a 4090 (self-reported, 2-1 vote — high-water mark, not ceiling).

**3. ⚠ THE VERIFIED TRAP — 10× idle capacity.** In naive temporal-decay 4DGS, **<10% of stored
splats are visible at any instant** (~6% measured). AVOID naive; ADOPT the MEGA cures: entropy-
constrained deformation (widens each splat's temporal action range) + opacity-entropy pruning
(13M→0.91M splats on a real scene) → **125–190× compression**.

**4. Memory is THE wall, and it falls to two blades:**
- **Kill the harmonics**: SH = up to 144 of ~161 params per splat (~89% of memory!). MEGA's cure:
  3-param base color + ONE tiny shared neural predictor for view/time shading. ADOPT for the
  pixel-cheap tetrahexel (position, 4D covariance, opacity, base color — the shading lives in a
  shared brain, like our ship-mind pattern).
- **Compress everything**: raw 4DGS = **gigabytes** (6.1GB for 2s of Technicolor; ~37.6MB/frame);
  verified compact variants → **1.6MB/frame at ~0.3dB loss**. Static baseline is just as brutal
  (vanilla 3DGS 'bicycle' ≈ 1.3–1.4GB) — compression is not optional at ANY phase.

**5. The infinite-detail trinity (all verified, all composable):**
- **Kerbl Hierarchical 3DGS** (SIGGRAPH 2024, the original 3DGS team, code out): divide-and-conquer
  chunk training → one merged hierarchy, auto LOD selection, SMOOTH transitions (parent/child
  interpolation). Proven at ~25,000 images / multi-km scenes.
- **Octree-GS** (TPAMI): Scaffold-style ANCHOR gaussians in an explicit octree, one LOD per level,
  cumulative coarse→fine per region. Its superpower: **STABILIZES frame rate** (≥30fps even in
  zoom-out worst cases) rather than merely lowering average cost. This is the ship-window
  guarantee: the frame never dies when the whole world enters the frustum.
- **V3DG** (SIGGRAPH 2025): the literal **Nanite-of-gaussians** — offline hierarchical clusters,
  runtime footprint-based cluster selection, benchmarked at **~100M gaussians per asset**.
  Existence proof for the infinite-detail dream.

**6. 🝔 THE OPEN CROWN: no published work constrains gaussian placement to a tetrahedral/diamond
lattice.** Zero precedent surfaced. The TETRAHEXEL — lattice-constrained 4D splats with
awareness-driven LOD — is unclaimed research territory. DreamBallz can be first.

## ⚠ HONEST GAPS (nothing survived verification — treat as unknowns, not facts)
- **Browser renderer benchmarks** (mkkellogg / gsplat.js / Spark / PlayCanvas / Babylon, WebGPU
  sort strategies, mobile/WebXR budgets): the single most important unknown. All desktop numbers
  above are CUDA hand-tuned; expect **3–10× slower** in Three.js/WebGPU. → G0 measures this OURSELVES.
- Format war (SPZ vs .sog vs .splat/.ply) unverified → G3 decides empirically.
- Frontier (relightable/PhysGaussian/Marble/holographic) unverified → G5 revisit sweep.

## 🔨 THE PHASE MAP
- **G0 · Splat the Lab & MEASURE** — swap the Lab's point-cloud for a real web splat renderer;
  build our OWN browser benchmark (splats vs fps vs device — the number nobody has). Ship the
  first true-splat media-bloom. *(Small fire; closes the biggest unknown.)*
- **G1 · The Tetrahexel v1 (tau-native)** — implement the verified 4D primitive small: position on
  the diamond lattice + temporal opacity marginal (STG-style per-splat tau extent) + 3-param color.
  Video drops become TRUE spacetime sculptures (no frame-swapping). Guard the 10× trap from day one
  (temporal-range widening on paint).
- **G2 · Anchor-Octree + Awareness LOD** — Octree-GS anchor pattern on our lattice (anchors = the
  natural diamond-cell parents!) + Kerbl-style smooth transitions + V3DG cluster selection, with
  the Dreamfield twist: **awareness biases the footprint threshold** (attention = resolution).
  This is the unclaimed-crown paper/feature.
- **G3 · Compress & Stream the Dream** — MEGA-style prune+entropy for tau content; pick the wire
  format empirically (SPZ/sog/custom tau-slab windows); progressive load via World-Tree proxy
  (station-registry rails). Target: minutes of 4D content in tens of MB.
- **G4 · The Bridge** — Lab fields → Dreamfield PLACES (launch a painted field through the 108
  gate to real coordinates); Percy's photogrammetric-array capture thread → real places as splats.
- **G5 · Frontier grafts** — relight/physics/generative-4D revisit sweep; VR walkthrough; the
  47-property camera lands here (awareness feedback → LOD → qualia post).

## 📦 FOUNDATION REPOS (verified strongest, training-side/CUDA — browser layer is ours to build)
fudan-zvg/4d-gaussian-splatting (native 4D, official) · weify627/4D-Rotor-Gaussians (rotor XYZT,
static⊂dynamic) · hustvl/4DGaussians (HexPlane deformation, ~18MB scenes, 82fps — the compact
alternative when 4D purity isn't needed) · Xinjie-Q/MEGA (the compression pipeline) · Inria
hierarchical-3d-gaussians (LOD) · plus Euclideon/udSDK (UDS streaming archaeology, see doc 08).

*The lineage stands: voxel → UD atom → gaussian splat → tetrahexel. The atom grew a soul, then a
heartbeat. Next it learns to live on the diamond and answer to attention.* 🝔⚒️
