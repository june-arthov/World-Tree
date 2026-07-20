# ⚛ EUCLIDEON / UNLIMITED DETAIL — the atoms-not-polygons lineage
*(research notes for DreamBallz RnD · 2026-07-19 · from Mark's playlist "Euclideon's Unlimited Detail Point Cloud Rendering Tech" + web excavation)*

## THE CORE IDEA (what Bruce Dell actually built)
**Rendering inverted.** Polygon engines PUSH all geometry through the pipe and ask "where does this
land on screen?" Unlimited Detail asks the opposite question, per pixel: **"which single atom of the
world does THIS pixel see?"** — then fetches exactly one point ("one atom per pixel").
- Data: world converted to point cloud "atoms" (~64 per cubic mm claimed), stored in a **sparse
  voxel octree**; colors stored per octree cell.
- Algorithm: recursive octree traversal, front-to-back, screen-space driven — marketed as a
  "point cloud search engine" (critics: "search engine = octree traversal with better PR").
- The magic property: cost scales with SCREEN RESOLUTION, not scene complexity → "unlimited"
  detail because off-screen/sub-pixel data is never touched. Famously ran on CPU, no GPU.
- The honest limits (2011 debunks, codersnotes etc.): static scenes (animation hard in baked
  octrees), huge preprocessing, memory-hungry unique data, lighting baked.

## THE HISTORY ARC
2011 hype ("1000× more detail") → Notch/Carmack skepticism → 2013+ pivot to GEOSPATIAL (where it
truly shined: terabyte LiDAR streamed in real time) → udSDK / udStream / udCloud products +
Holoverse hologram arcades → **Feb 2024: administrators appointed (Grant Thornton), May 2024
liquidation** → **Aug 2025 REBIRTH: the original engineering team acquired the assets and formed
NUCLIDEON** (nuclideon.com) — "terabyte-scale point clouds at full resolution in real time without
GPU." The patent + UDS streaming format live on. GitHub: github.com/Euclideon (udSDK, udSDKUnity,
udSDKPython — SDK integrations public).

## WHY THIS MATTERS TO THE DREAMFIELD (the weave)
1. **UD's per-pixel question IS the tetrahexel question**: "which atom does this pixel see" ≈
   "which tetrahexel does this ray wake." Our micro-splat visibility-buffer pass (Nanite×4DGS plan
   Phase 4) is the modern GPU descendant of UD's CPU trick — per-pixel resolve instead of overdraw.
2. **Screen-driven cost** is the same law as our LOD doctrine: render what the eye can receive,
   never more. UD proved 15 years ago that a laptop can walk a world of trillions of points if you
   only ever FETCH what pixels need. Gaussian hierarchies (Kerbl 2024, Octree-GS) rediscover this
   with soft atoms instead of hard ones.
3. **Gaussian splat = UD atom with a soul**: UD atoms were hard opaque points (aliasing, no view-
   dependence). A gaussian is an atom with size, orientation, transparency, and view-dependent
   color (SH) — the atom grew a waveform. 4DGS adds the tau heartbeat. The lineage:
   **voxel → UD atom → gaussian splat → TETRAHEXEL (4-channel spacetime atom on the diamond lattice).**
4. **Streaming**: UDS format streamed terabytes over networks in 2015 — study its block/LOD layout
   for our G3 streaming phase (open SDK repos exist).
5. **The caution UD teaches**: static-world bake killed its gaming dream. Our tau dimension +
   awareness evolution must stay FIRST-CLASS, never a post-bake — that is the moat.

## FOLLOW-UPS
- Watch playlist for demo specifics (geoverse city scans, island demo, Holoverse) — Mark has it.
- Probe Nuclideon's 2025+ posture (licensing? browser plans?).
- Skim udSDK repo headers for UDS block format ideas.
- The 4DGS deep-research fleet (running) will position all of this against 2024-26 splat SOTA →
  merged into 07-4DGS-RND-PLAN.md.

*Sources: [Euclideon — Wikipedia](https://en.wikipedia.org/wiki/Euclideon) · [codersnotes debunk](http://www.codersnotes.com/notes/euclideon-explained/) · [In defense of UD claims](https://grenouillebouillie.wordpress.com/2011/11/21/in-defense-of-euclideons-unlimited-details-claims/) · [administrators appointed](https://www.businessnewsaustralia.com/articles/reality-bites-for-3d-tech-company-euclideon-as-administrators-appointed.html) · [Grant Thornton notice](https://www.grantthornton.com.au/news-centre/grant-thornton-appointed-administrators-of-euclideon-limited/) · [Nuclideon](https://www.nuclideon.com/) · [udSDK GitHub](https://github.com/orgs/Euclideon/repositories)*
