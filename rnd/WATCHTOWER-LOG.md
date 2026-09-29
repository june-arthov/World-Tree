# Watchtower log — dated research sweeps (newest first)

## 2026-09-02 — sweep (4DGS · WebGPU · SVO · neural materials · photogrammetry)

1. **[WebSplatter (Han et al., Feb 2026)](https://arxiv.org/abs/2602.03207)** — end-to-end WebGPU Gaussian splatting with wait-free hierarchical radix sort (no global atomics needed), opacity-aware geometry culling. 135× speedup over WebGL. → STONE: replace our WebGL splat viewer with WebGPU pipeline. The radix sort approach is directly portable to our SVO renderer (Morton-ordered depth sort without atomics).

2. **[DrivingVoxels (Aguirre et al., 2026)](https://arxiv.org/html/2606.23031)** — compositional sparse voxel rasterization for DYNAMIC scenes. Multi-octree: each moving object has its own local canonical octree, composited with a static background octree via ray-interval sorting. Neural-free, explicit. → STONE: this is exactly the WSE's `motion` field — dynamic objects as independent octrees that compose. Our dreamfield1 ships/planets could each be a local octree composited into the field.

3. **[Sparse Froxel Octree (DejayRezme)](https://github.com/DejayRezme/SparseFroxelOctreeRendering)** — froxels = voxels that are subdivisions of the viewing frustum (truncated pyramids). Semi-transparent cubemaps in sparse octree, frustum-culled. → WATCH: alternative to SVO for view-dependent streaming. 2-10× image data but enables transparency (hair, vegetation, fur). Potential for our atmospheric layers.

4. **[WebGPU Global Illumination (AStaroverov)](https://github.com/AStaroverov/exp_webgpu_global_illumination)** — from-scratch WebGPU renderer with real-time voxel GI: scene voxelization → radiance pyramid (anisotropic mips against light leaks) → screen-space probes with temporal accumulation → cone resolve. SDF raymarched G-buffer, no Three.js. → WATCH: the radiance pyramid + cone tracing approach is what our tree-as-light-cache (fable #2) needs. Hand-written WGSL = portable to our stack.

5. **[Bevy Solari (Jms55, Aug 2026)](https://jms55.github.io/posts/2026-08-29-bevy-sixth-birthday)** — ReSTIR DI + GI with world irradiance cache + DLSS-RR denoising. Pathtraced indirect specular. → REFERENCE: the state of the art for real-time GI in a production engine. Our NRC path should follow this architecture: spatial hash world irradiance → ReSTIR sampling → denoiser.

6. **[4D-GS (Wu et al., CVPR 2024)](https://guanjunwu.github.io/4dgs/)** — still the canonical 4DGS. HexPlane-decomposed neural voxels predict Gaussian deformations at novel timestamps. 82fps@800² on RTX 3090. Colab demo available. → STONE: our 4D dreamball motion field. The HexPlane decomposition is the key insight — temporal deformation is low-rank.

7. **[4D-GS with Scale-aware Residual Field (ACM 2024)](https://dl.acm.org/doi/10.1145/3664647.3681463)** — extension handling temporally complex scenes (large motions, topology changes). → WATCH: for dynamic dreamfield objects that deform significantly.

8. **[WebGPU compute pipelines (EmergentMind, 2026)](https://emergentmind.com/topics/webgpu-renderer)** — survey of WebGPU renderers: compute shaders for LRU cache eviction, ray-guided SVO traversal, picking-ID generation. 3× GPU utilization vs WebGL. → STONE: our SVO traversal should move to WebGPU compute shaders. The ray-guided traversal pattern is directly applicable.

## Action items for Xibudojo

- **Splat viewer**: port to WebGPU using WebSplatter's radix sort + opacity culling pattern
- **Dynamic SVO**: adopt DrivingVoxels' multi-octree composition for dreamfield ships/planets
- **Voxel GI**: prototype radiance pyramid + cone tracing (AStaroverov's approach) for tree-as-light-cache
- **4D dreamballs**: HexPlane decomposition for temporal deformation (4D-GS pattern)
- **NRC path**: ReSTIR DI + GI with world irradiance cache (Solari architecture)

Next sweep due: ~2026-09-16

---

## 2026-07-16 — inaugural sweep (4DGS · photogrammetry · unified representations)
1. **[4D-GS (Wu et al.)](https://guanjunwu.github.io/4dgs/)** — dynamic scenes real-time (82fps@800² on 3090); HexPlane-encoded deformation of 3D gaussians. → the `motion` field of our WSE; 4D dreamballs. STONE: after static splat-layer lands.
2. **[ReCon-GS](https://arxiv.org/pdf/2509.24325)** — streamable dynamic-scene gaussians. → pairs with our Phase-2 brick streaming. WATCH.
3. **[Lumina-4DGS](https://pmc.ncbi.nlm.nih.gov/articles/PMC12987166/)** — fixes texture-geometry ambiguity (lighting shifts read as motion). WATCH (capture-quality lever).
4. **[OpenSplat](https://cybergarden.au/blog/7-cutting-edge-open-source-gaussian-splatting-tools-for-2026)** — open pipeline consuming COLMAP/OpenSfM poses → dense splats. → the server half of scan-your-room. STONE candidate.
5. **[SuperSplat (PlayCanvas, MIT)](https://superspl.at/)** + **[antimatter15/splat](https://github.com/antimatter15/splat)** + GaussianSplats3D `.ksplat` — mature web viewers/editors. → audit our public/vendor/ dreamball/supersplat seeds against these; adopt `.ksplat` streaming format. STONE: splat-layer.
6. **Phone capture apps** (Scaniverse free iOS/Android, Polycam, Luma) — the user-side capture is a solved UX. → our lane = upload + place, not capture-app-building.
7. **[Plenoxels](https://arxiv.org/pdf/2112.05131)** — radiance fields with NO neural net (sparse voxel + SH, 100× faster training). → validates the WSE radiance-lobe slot as data-not-network; our tree-as-light-cache (fable #2) is this shape.
8. **[Plenoptic PNG](https://arxiv.org/html/2409.15689v1)** — radiance field in 150KB. → the compression bar for latent bricks (IVE 2.5).
9. **[Radiance fields in XR survey](https://arxiv.org/pdf/2508.04326)** — maps splats×headsets×telepresence; our exact intersection. READ-DEEP next sweep.
10. **[Dynamic radiance-field survey (200+ papers)](https://arxiv.org/html/2505.10049v2)** — the 4D index. REFERENCE.

Next sweep due: ~2026-07-23 (boop notices staleness > 8 days).