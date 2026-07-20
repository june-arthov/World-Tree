# The Dreamfield Grimoire — a Reality Engine of Fields & Splats
*World-Tree / dreamballz.com · physics-as-poetry spec · 2026-07-21 · companion to `rnd/VOLUME-SDF-VDB.md`*

> "In the void between silence and sound, we build worlds." The Dreamfield gives form to the formless:
> every substance is a **volumetric field**, and every field becomes **4D gaussian splats**.

## The five instruments (and where each lives in our system)
| Instrument | Role | Our status |
|---|---|---|
| **Volume Builder** — the Cosmic Chisel | SDF boolean forms: Union(min) · Subtract(max a,−b) · Intersect(max) · SDF-Smooth | ✅ built — `SDF.*` + `SplatCanvas.sdfToSplats` |
| **Volume Mesher** — the Flesh Weaver | SDF/voxels → polygons (marching cubes; voxel-size, adaptive, smoothing) → export to Forge/glTF | ▶ planned |
| **4D Chronomancer** — the Time Weaver | load sequenced `.vdb` (smoke_0001…); scrub/play; per-frame = a moment | ▶ maps onto our 4D timeline |
| **Cloud Alchemist** — the Mistweaver | render volumetric density+temperature with ray-march / splats + light scattering | ▶ planned (splat path first) |
| **Gaussian Weaver** | cluster VDB leaf voxels → 3D gaussians (VDB → splat) | ▶ our native substrate |

## The universal space = a continuum of elemental FIELDS
Every element is a set of **channels** (density, temperature, velocity, charge) sampled into gaussian splats
via a **transfer function** (channel → colour / opacity / size). One substance underlies them all:

| Element | Fields / channels | Rendered as splats via |
|---|---|---|
| **Clouds / smoke** | density + light-scattering | soft additive splats; MEDIUM→oilcloud, low glow |
| **Water / fluid** | density + **velocity** (advection) | splats advected along velocity; SDF surface for the skin |
| **Fire** | density + **temperature** (blackbody) | Darkroom **temperature→colour**, EMISSIVE, upward advection |
| **Aether** | luminous low-density carrier | faint iridescent glow — the medium *between* forms |
| **Plasma** | ionized: **charge** + temperature + EM | emissive filaments; charge→colour; metal-view glint |
| **Propagation of charge** | charge density advecting along velocity/EM | animate the charge channel over tau → 4D splat lightning |

## The pipeline (data → dream)
```
source (mesh · texture · SDF · .vdb · video)
   → Volume Builder (SDF booleans) / splatify / VDB ingest
   → field channels (density / temperature / velocity / charge)
   → transfer function → gaussian splats  (Gaussian Weaver)
   → 4D timeline (tau slices) · Darkroom (temperature/medium/iridescence)
   → DreamBall (signed, placed at a dfa:1 GeoPose)
```

## Supported formats (target)
`.vdb` / `.vdbseq` (volumes, sequences) · `.ply` + **4DGS** `.ply` sequences (dynamic splats) · `.obj` ·
`.glb` / `.gltf` · `.onnx` (neural volume representations).

## How this binds to the Forge tools we've built
- **SDF Volume Builder** → `sdfToSplats` (done): sculpt forms with booleans.
- **splatify** (done): mesh + **texture map** → splats — media becomes substance.
- **4D Darkroom** (done): temperature→fire colour, MEDIUM→smoke/oil, IRIDESCENCE→aether/plasma sheen,
  METAL-VIEW→charged glint.
- **4D timeline + record** (done): the Chronomancer's scrubber; `.vdb` sequences and video become tau slices.
- **DreamBall save** (done): a signed elemental volume with a place on Earth.

## The doctrine
Don't simulate the universe — **import and render** it. Bake physics elsewhere (`.vdb`), sample its channels
to splats, colour by the Darkroom, animate on the timeline. Stay sovereign: SDF + splats in-browser; OpenVDB
(mjurczyk/openvdb) only to ingest external sims. *Mesh, texture, SDF, VDB, video, plasma — one substance: 4D
gaussian splats. The Dreamfield is a field of elemental substances, mutually dreamed.*
