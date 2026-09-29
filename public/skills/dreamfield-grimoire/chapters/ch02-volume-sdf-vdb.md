# Chapter 2: Volumes, SDFs & OpenVDB → Gaussian Splats
*Source: `rnd/VOLUME-SDF-VDB.md` (researched 2026-07-21) — C4D-style volume modelling for the web*

## Core Idea
An SDF's standard opacity mapping is a bell curve — **which is a gaussian** — so signed-distance volumes convert to gaussian splats almost by definition: sample the field, place splats near/inside the surface, opacity from distance. The SDF↔GS bridge is confirmed state-of-the-art, not speculative.

## Frameworks Introduced
- **The Sovereign Approach**: author volumes with **SDF primitives + booleans in pure JS**, sample to splats. Ingest external `.vdb` media only when needed (via mjurczyk/openvdb). Never drag native OpenVDB/fVDB (C++/CUDA) into the browser — reference only.
  - When to use: any volume-authoring feature in the Dreamfield/Forge
  - Why it works: dependency-light, browser-native, engine-native output

## Verified Landscape (July 2026)
**JS/web OpenVDB:**
- **mjurczyk/openvdb** — web implementation with Three.js integration: `loadVDB()` → volumetric `THREE.Object3D`; grids expose `.getValue(position)`. *The pragmatic path for a Three.js stack.*
- **tmpvar/vdb-js** — direct JS port of OpenVDB (`new vdb.Grid(-1)`, accessors, active-voxel iteration). Lower-level; verify maintenance before depending.
- **Native OpenVDB / NVIDIA fVDB** — differentiable VDB ops incl. gaussian splatting, but C++/CUDA; not browser-runnable. Server-stream model or reference only.

**Research (VDB ↔ Gaussian):**
- arXiv **2509.11377** — LOD-controllable gaussian approximations directly from OpenVDB, ray-marched
- arXiv **2504.04857** — VDB→gaussian particles with **transfer functions** (colour by density/temperature)
- arXiv **2507.15629** (ICCV 2025), **GS-SDF** (arXiv 2503.10170, IROS 2025), **SplatSDF** (arXiv 2411.15468) — SDF regularizes GS geometry, enables relighting

## The Phased Roadmap
- **✅ Phase 1 — SDF Volume Builder → splats** (in the engine): `SplatCanvas.sdfToSplats(field, {res,bound,size,band,color,matrix})` samples an SDF to splats (surface-brightest, volumetric fill). `SDF.{sphere, box, torus, translate, union, subtract, intersect, smoothUnion}` — the C4D boolean set, pure functions. Lab demo: ◧ SDF volume (sphere − box).
- **▶ Phase 2 — Volume Builder node UI + Mesher**: node-graph with child objects, each a dropdown op (Union/Subtract/Intersect/SDF-Smooth) → composed `field` → `sdfToSplats`. Plus a **Volume Mesher** node: marching cubes over the SDF (Voxel Size, Adaptive, Filter/smooth) for export to Forge/glTF.
- **▶ Phase 3 — Ingest real `.vdb`**: mjurczyk/openvdb → Three grid → iterate active voxels → **density→opacity/size, temperature→colour** (transfer function) → `pushSplat`. Any smoke/fire/fluid VDB becomes paintable substance.
- **▶ Phase 4 — 4D VDB sequences → GS4D**: detect `fire_0001.vdb…`, load each frame as a slice, write each frame's splats with its own **tau** (t0) — the whole simulation becomes one animated splat cloud, scrubbed on the built 4D timeline, channel-selectable.

## Key Takeaways
1. SDF→opacity **is** a gaussian — the conversion is natural, not forced.
2. Author in pure JS SDF; ingest VDB only for external baked sims.
3. Transfer functions (channel→colour/opacity/size) are the universal adapter from any volume data to splats.
4. Phase 4 (tau-sliced VDB sequences) is the true GS4D moment and reuses the already-built timeline.

## Connects To
- **Ch 1**: this is the research spine under the Grimoire's five instruments
- **Ch 4**: Nanite×4DGS LOD ideas for scaling splat counts
- **Darkroom**: temperature→fire/ember colours; medium=oilcloud for smoke
