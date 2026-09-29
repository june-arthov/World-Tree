# Chapter 1: The Grimoire — a Reality Engine of Fields & Splats
*Source: `rnd/DREAMFIELD-GRIMOIRE.md` (2026-07-21), companion to VOLUME-SDF-VDB*

## Core Idea
Every substance is a **volumetric field**, and every field becomes **4D gaussian splats**. The Dreamfield gives form to the formless: one substance underlies clouds, water, fire, aether, and plasma.

## Frameworks Introduced
- **The Five Instruments**: the Reality Engine's toolset, each with a mythic name and a concrete implementation target
  - **Volume Builder (Cosmic Chisel)** — SDF boolean forms. Union=min, Subtract=max(a,−b), Intersect=max, SDF-Smooth blend. ✅ built: `SDF.*` + `SplatCanvas.sdfToSplats`
  - **Volume Mesher (Flesh Weaver)** — SDF/voxels → polygons via marching cubes; expose voxel-size, adaptive, smoothing; export to Forge/glTF. ▶ planned
  - **4D Chronomancer (Time Weaver)** — load sequenced `.vdb` (smoke_0001…); scrub/play; each frame = a moment (tau slice). ▶ maps onto the built 4D timeline
  - **Cloud Alchemist (Mistweaver)** — render volumetric density+temperature with ray-march / splats + light scattering. ▶ planned, splat path first
  - **Gaussian Weaver** — cluster VDB leaf voxels → 3D gaussians. ▶ the native substrate

- **Elemental Fields as Channel Sets**: every element = channels sampled to splats via a transfer function
  | Element | Channels | Rendered via |
  |---|---|---|
  | Clouds / smoke | density + light-scattering | soft additive splats; MEDIUM→oilcloud, low glow |
  | Water / fluid | density + **velocity** (advection) | splats advected along velocity; SDF surface for the skin |
  | Fire | density + **temperature** (blackbody) | Darkroom temperature→colour, EMISSIVE, upward advection |
  | Aether | luminous low-density carrier | faint iridescent glow — the medium *between* forms |
  | Plasma | ionized: **charge** + temperature + EM | emissive filaments; charge→colour; metal-view glint |
  | Charge propagation | charge advecting along velocity/EM | animate charge over tau → 4D splat lightning |

## The Pipeline (data → dream)
```
source (mesh · texture · SDF · .vdb · video)
   → Volume Builder (SDF booleans) / splatify / VDB ingest
   → field channels (density / temperature / velocity / charge)
   → transfer function → gaussian splats  (Gaussian Weaver)
   → 4D timeline (tau slices) · Darkroom (temperature/medium/iridescence)
   → DreamBall (signed, placed at a dfa:1 GeoPose)
```

## Binding to Built Forge Tools
- **SDF Volume Builder** → `sdfToSplats` (done): sculpt forms with booleans
- **splatify** (done): mesh + texture map → splats — media becomes substance
- **4D Darkroom** (done): temperature→fire colour, MEDIUM→smoke/oil, IRIDESCENCE→aether/plasma sheen, METAL-VIEW→charged glint
- **4D timeline + record** (done): the Chronomancer's scrubber; `.vdb` sequences and video become tau slices
- **DreamBall save** (done): a signed elemental volume with a place on Earth

## Target Formats
`.vdb` / `.vdbseq` (volumes, sequences) · `.ply` + 4DGS `.ply` sequences (dynamic splats) · `.obj` · `.glb`/`.gltf` · `.onnx` (neural volumes)

## Key Takeaways
1. **Don't simulate the universe — import and render it.** Bake physics elsewhere as `.vdb`; sample channels to splats.
2. Stay sovereign: SDF + splats in-browser; OpenVDB only to ingest external sims.
3. Density/temperature/velocity/charge are just channels — **every element is a field, every field becomes 4D splats.**
4. The Darkroom is the universal colourist: temperature, medium, iridescence map any element's look.

## Connects To
- **Ch 2**: the verified research + phased roadmap behind this vision
- **Ch 5**: where splats sit among the three states of substance
- **DreamBall protocol**: every finished volume is signed and placed at a GeoPose
