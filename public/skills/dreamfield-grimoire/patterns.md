# Patterns — Dreamfield Reality Engine techniques

## SDF → Splats Conversion
**When to use**: authoring any volumetric form in-browser
**How**: compose a field with `SDF.{sphere,box,torus,translate,union,subtract,intersect,smoothUnion}` → `SplatCanvas.sdfToSplats(field, {res,bound,size,band,color,matrix})`; splats placed near/inside the surface, opacity from distance (bell curve = gaussian, so the mapping is natural)
**Trade-offs**: pure JS, zero deps, sovereign; resolution-bound by `res`

## Transfer Function (channel → look)
**When to use**: turning ANY volume data (VDB, sim, field) into splats
**How**: map each field channel to a splat property — density→opacity/size, temperature→colour (blackbody via Darkroom), velocity→advection, charge→colour/glow
**Trade-offs**: one adapter covers every element; choosing curves well is the artistry

## VDB Ingest (external sims)
**When to use**: importing baked smoke/fire/fluid from Blender/Houdini
**How**: mjurczyk/openvdb `loadVDB()` → Three grid → iterate active voxels → transfer function → `pushSplat`. Never compile native OpenVDB/fVDB to the browser
**Trade-offs**: ingest-only keeps the engine light; verify lib maintenance (tmpvar/vdb-js is a proving-ground port)

## 4D Tau Slices (GS4D animation)
**When to use**: animating volumes — VDB sequences, video, transient matter
**How**: each frame/slice gets its own tau (t0); the whole sequence becomes one splat cloud scrubbed on the 4D timeline. For ambient life, give each splat a tau *phase* driving positional drift + opacity twinkle (the Kordylewski "breathe")
**Trade-offs**: memory scales with frames × splats; awareness-biased LOD is the escape valve

## Splats-over-Raymarch (mobile budget)
**When to use**: volumetric sky/atmosphere effects that must run on phones
**How**: additive gaussian splats, faint-by-design (alpha 0.05–0.11), null-guarded, one draw call per organ where possible; save raymarched FBM for a heavy-desktop tier
**Trade-offs**: less filmic than raymarching; council-verified as the right default

## Import-Don't-Simulate (the doctrine)
**When to use**: any physics ambition (fire, fluid, plasma)
**How**: bake elsewhere → export `.vdb` → ingest → sample channels to splats → colour in Darkroom → animate on timeline
**Trade-offs**: no live physics; in exchange, film-quality sims at browser cost

## Relational Addressing
**When to use**: engine-level position/space design
**How**: positions as relationships — barycentric coords in tetrahedral cells, path-history addresses, factor graphs (GTSAM); distance = lattice faces crossed. GPS itself is the precedent (pseudoranges, RTKLIB)
**Trade-offs**: alien to Cartesian tooling; pays off in scale-invariance

## Discrete Laplacian Charge Propagation
**When to use**: conduction/lightning/awareness spreading on the tetrahexel field
**How**: charge diffuses via discrete Laplacian on the tetra graph (compute-shader friendly); repeated travel lowers edge resistance → SPINES emerge (the field learns)
**Trade-offs**: needs the diamond-lattice substrate; GPU-friendly by design

## Three-Homes Routing (anti-scatter)
**When to use**: EVERY new substance experiment
**How**: route it into exactly one home — (1) a new format in `splatlayer.js` parsers, (2) a new brush/tool in the Lab, (3) a new grammar field in `composer.js`. Then write its poem
**Trade-offs**: none; this is the cure for lost context

## Live-Data Organs
**When to use**: making rendered nature *actually* real
**How**: poll a real feed (e.g. NOAA SWPC Kp index, 15-min refresh) → drive geometry/brightness (aurora oval expands 67°→58° maglat with storms) → show the number on the HUD
**Trade-offs**: needs a server proxy endpoint (`/api/forge/field/spaceweather`)
