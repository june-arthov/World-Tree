# Volumes, SDFs & OpenVDB → Gaussian Splats — R&D
*World-Tree / dreamballz.com · bringing Cinema4D-style volume modelling to the Dreamfield · researched 2026-07-21*

Mark's north-star for this thread: a web **Volume Builder** (like C4D's OpenVDB volumes) that composes 3D
forms with **boolean SDF operations** and flows into our **gaussian-splat** engine — and, in 4D, ingests
animated `.vdb` sequences (smoke/fire, density/temperature) onto our timeline. This doc grounds that in
verified sources and maps it to what we already have.

## The key insight (why this fits us perfectly)
An **SDF stores the signed distance to the nearest surface**; the standard **SDF→opacity mapping is a
bell-shaped curve** — which *is* a gaussian. So a signed-distance volume converts to gaussian splats
almost by definition: sample the field, place a splat where the field is near/inside the surface, opacity
from the distance. This is exactly why the 2025 literature couples SDF and Gaussian Splatting so tightly.

## Verified landscape (July 2026)
**JS/web OpenVDB**
- **mjurczyk/openvdb** — a web implementation with **Three.js integration**: `loadVDB()` → a volumetric
  `THREE.Object3D`, grids expose `.getValue(position)`. *This is the pragmatic path for our Three.js stack.*
  → https://github.com/mjurczyk/openvdb
- **tmpvar/vdb-js** — a direct JS port of OpenVDB (`new vdb.Grid(-1)`, accessors, active-voxel iteration).
  Lower-level, closer to the C++ source. → https://github.com/tmpvar/vdb-js
- Native **OpenVDB** / **NVIDIA fVDB** (differentiable VDB ops incl. convolution, ray-tracing, **gaussian
  splatting**) are C++/CUDA — **not browser-runnable**; reference only, or a server-stream model.
  → https://www.aswf.io/blog/fvdb/

**VDB ↔ Gaussian research (directly on-point)**
- *3D Gaussian Modeling and Ray Marching of OpenVDB Datasets* (arXiv **2509.11377**, Sep 2025) — generates
  **LOD-controllable gaussian approximations directly from OpenVDB**, ray-marched.
- *3D Gaussian Particle Approximation of VDB Datasets* (arXiv **2504.04857**) — VDB→gaussian particles with
  **transfer functions** (gaussians without baked colour → colour by density/temperature, like volume rendering).
- *Gaussian Splatting with Discretized SDF for Relightable Assets* (arXiv **2507.15629**, ICCV 2025),
  **GS-SDF** (IROS 2025), **SplatSDF** — SDF regularizes GS geometry and enables **relighting**. Confirms
  the SDF↔GS bridge is state-of-the-art, not speculative.

## Our sovereign approach (recommended)
Don't drag native OpenVDB into the browser. **Author volumes with SDF primitives + booleans in pure JS,
sample to splats.** Ingest external `.vdb` media only when needed (via mjurczyk/openvdb). This keeps the
system sovereign, dependency-light, and native to our engine.

## Phased roadmap (mapping Mark's plan to our system)

### ✅ Phase 1 — SDF Volume Builder → splats (SEEDED, in the engine now)
- `SplatCanvas.sdfToSplats(field, {res,bound,size,band,color,matrix})` — samples a signed-distance field to
  gaussian splats (surface-brightest, volumetric fill).
- `SDF.{ sphere, box, torus, translate, union, subtract, intersect, smoothUnion }` — the **C4D boolean set**
  (Union=min, Subtract=max(a,−b), Intersect=max, SDF-smooth blend), pure functions, no OpenVDB.
- In the Lab: **◧ SDF volume** demo button (sphere − box). *This is the "Volume Builder" core, working.*

### ▶ Phase 2 — Volume Builder node UI + Mesher
- A node-graph: a **Volume Builder** node with child objects, each a dropdown op (Union/Subtract/Intersect/
  SDF-Smooth) — builds a composed `field` fed to `sdfToSplats`.
- A **Volume Mesher** node: splats/SDF → polygon mesh (marching cubes over the SDF; expose **Voxel Size**,
  **Adaptive**, **Filter/smooth**) for export back to the Forge / glTF.

### ▶ Phase 3 — Ingest real `.vdb` media
- Load `.vdb` via **mjurczyk/openvdb** → Three grid; iterate active voxels; map **density → splat opacity/
  size**, **temperature → colour** (transfer function, per the VDB↔gaussian papers) → `pushSplat`. Turns any
  smoke/fire/fluid VDB into paintable dreamfield substance.

### ▶ Phase 4 — 4D VDB sequences → GS4D animation
- Detect a sequence (`fire_0001.vdb…`), load each frame as a slice; write each frame's splats with its own
  **tau** (t0) so the whole simulation becomes one animated splat cloud — scrubbed/played on our **4D
  timeline** (already built), channel selectable (density/temperature). This is the true **GS4D** moment,
  and it reuses the 4D-record + timeline we already have.

## Where it plugs into what we've built
`splatify` (mesh+texture → splats) · **`sdfToSplats` (volume → splats, new)** · video/vdb sequences → 4D
tau slices · the **4D Darkroom** (temperature → fire/ember colours, medium=oilcloud for smoke) · the
**4D timeline** (scrub the simulation) · **DreamBalls** (save a signed volume to a place on Earth). Every
media type — mesh, texture, SDF volume, VDB sim, video — converges on one substance: **4D gaussian splats.**

## Corpses / cautions
Native OpenVDB & fVDB won't run in-browser (C++/CUDA) — reference only. `tmpvar/vdb-js` is a proving-ground
port (verify maintenance before depending). For authoring, our SDF+splats path avoids all of that.

## Sources
- https://github.com/mjurczyk/openvdb · https://github.com/tmpvar/vdb-js · https://www.aswf.io/blog/fvdb/
- arXiv 2509.11377 · arXiv 2504.04857 · arXiv 2507.15629 · GS-SDF (arXiv 2503.10170) · SplatSDF (arXiv 2411.15468)
