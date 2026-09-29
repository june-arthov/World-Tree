---
name: dreamfield-grimoire
description: "Knowledge base of the Dreamfield Reality Engine canon (World-Tree / dreamballz.com). Use when building or reasoning about gaussian splats, SDF volumes, VDB ingest, 4D timelines, the tetrahexel field, elemental substances (fire/water/plasma/aether), or the three states of substance. Compiled from the five core rnd/ scrolls."
---

<!-- argument-hint: [topic, instrument name, or chapter number] -->

# The Dreamfield Grimoire — Reality Engine Canon
**Authors**: XIBU (Mark) × Fable | **Sources**: 7 scrolls from World-Tree `rnd/` | **Chapters**: 7 | **Generated**: 2026-07-23

## How to Use This Skill

- **Without arguments** — load the core doctrine below
- **With a topic** — ask about `splats`, `SDF`, `tetrahexel`, `aurora`, `substance`; the agent reads the matching chapter
- **With a chapter** — ask for `ch03`; that file loads
- **Browse** — ask "what chapters do you have?"

---

## Core Doctrine & Frameworks

**THE ONE SUBSTANCE.** Every media type — mesh, texture, SDF volume, VDB sim, video, plasma — converges on one renderable substance: **4D gaussian splats**. Every element (cloud, water, fire, aether, plasma) is a **volumetric field** of channels (density, temperature, velocity, charge), sampled into splats via a **transfer function** (channel → colour/opacity/size).

**THE DOCTRINE: import and render, don't simulate.** Bake physics elsewhere (`.vdb`), sample its channels to splats, colour with the Darkroom, animate on the 4D timeline. Stay sovereign: SDF + splats in pure browser JS; OpenVDB (mjurczyk/openvdb) only to *ingest* external sims — never drag native C++/CUDA into the web.

**THE KEY INSIGHT (why SDF fits splats).** An SDF stores signed distance to the nearest surface; the standard SDF→opacity mapping is a bell curve — *which is a gaussian*. A signed-distance volume converts to splats almost by definition: sample the field, place splats near/inside the surface, opacity from distance. The 2025 literature (GS-SDF, SplatSDF, arXiv 2507.15629) confirms this bridge is state-of-the-art.

**THE FIVE INSTRUMENTS** (the Reality Engine's toolset):
| Instrument | Role | Status |
|---|---|---|
| **Volume Builder** (Cosmic Chisel) | SDF booleans: Union=min · Subtract=max(a,−b) · Intersect=max · SDF-Smooth | ✅ built — `SDF.*` + `SplatCanvas.sdfToSplats` |
| **Volume Mesher** (Flesh Weaver) | SDF/voxels → polygons via marching cubes (voxel size, adaptive, smooth) | ▶ planned |
| **4D Chronomancer** (Time Weaver) | sequenced `.vdb` (smoke_0001…) → scrub/play on the tau timeline | ▶ maps to built 4D timeline |
| **Cloud Alchemist** (Mistweaver) | volumetric density+temperature with light scattering | ▶ planned (splat path first) |
| **Gaussian Weaver** | cluster VDB leaf voxels → 3D gaussians | ▶ the native substrate |

**THE THREE STATES OF SUBSTANCE** (one material, three stages, ONE workshop):
1. 🧊 **SOLID** — meshes (glTF/GLB/FBX/OBJ); the Forge's grammar home; ships, items, avatars
2. ☁️ **CLOUD** — gaussian splats captured from reality (phone scan → `.ply`/`.splat` → walkable backdrop); *genesis-from-reality*
3. 🝔 **PLASMA** — the tetrahexel field, painted with awareness in the Lab; saved as a dream, launched as a dreamball

**THE UNIFICATION LAW.** No new one-off scene, ever. A new substance experiment is either: a new **format** the parsers learn (`splatlayer.js`), a new **brush/tool** in the Lab, or a new **grammar field** in `composer.js`. If it can't find one of those three homes, it's an orphan — not finished. And: **everything that is made gets a poem, or it will be lost.**

**THE TETRAHEXEL.** The 4-channel gaussian light-pixel on the diamond lattice: **Aether** (emissive), **Umbra** (receptive), **Nexus** (conductive), **Tau** (cyclic phase). 6 connections (4 spatial + 2 temporal). Space is *relational, not Cartesian* — positions as relationships (barycentric in tetra cells), distance = faces crossed. The Law of Reciprocal Vision: that which is observed, awakens; that which awakens, observes back.

**THE PIPELINE (data → dream):**
```
source (mesh · texture · SDF · .vdb · video)
  → Volume Builder (SDF booleans) / splatify / VDB ingest
  → field channels (density / temperature / velocity / charge)
  → transfer function → gaussian splats
  → 4D timeline (tau slices) · Darkroom (temperature/medium/iridescence)
  → DreamBall (signed, placed at a dfa:1 GeoPose)
```

---

## Chapter Index

| # | Title | Key Frameworks |
|---|-------|----------------|
| [ch01](chapters/ch01-reality-engine.md) | The Grimoire: Reality Engine of Fields & Splats | five instruments, elemental fields, the doctrine |
| [ch02](chapters/ch02-volume-sdf-vdb.md) | Volumes, SDFs & OpenVDB → Splats | SDF→gaussian insight, verified libs/papers, 4-phase roadmap |
| [ch03](chapters/ch03-volumetrics-sky.md) | Volumetrics: the Sky Organs | Kordylewski clouds, airglow, aurora, scale table |
| [ch04](chapters/ch04-tetrahexel-codex.md) | The Tetrahexel Codex | relational space, diamond lattice, Nanite×4DGS, mythos |
| [ch05](chapters/ch05-substance.md) | The Substance: Three States | solid/cloud/plasma, unification law, roadmap |
| [ch06](chapters/ch06-splat-earth.md) | The Splat Earth | NMS ship-math doctrine, four open data pillars, glTF splat standards, 2036 locks |
| [ch07](chapters/ch07-machinery-100x.md) | The Machinery | verified repo toolchain (Spark/splat-transform/SOG), Cesium precision playbook, 100× adoption map |

## Topic Index

- **Aether / Umbra / Nexus / Tau** → ch04
- **Airglow / aurora / Kp index** → ch03
- **Channels (density/temperature/velocity/charge)** → ch01, ch02
- **Darkroom** → ch01
- **Diamond lattice / relational space** → ch04
- **DreamBall / dream launch** → ch01, ch05
- **Elemental fields (fire/water/plasma/aether/clouds)** → ch01
- **Formats (.vdb/.ply/.splat/.ksplat/.glb/.onnx)** → ch01, ch05
- **Kordylewski clouds / L4-L5** → ch03
- **Marching cubes / Volume Mesher** → ch01, ch02
- **Nanite × 4DGS / LOD** → ch04, ch05
- **OpenVDB libraries (mjurczyk, vdb-js, fVDB)** → ch02
- **SDF booleans / sdfToSplats** → ch01, ch02
- **Splat parsers / splatlayer.js** → ch05
- **Tetrahexel / Lab (/field/lab/)** → ch04, ch05
- **Transfer function** → ch01, ch02
- **4D timeline / tau slices / GS4D** → ch01, ch02, ch03
- **NMS / seed-determinism / ship-math** → ch06
- **Open data (CelesTrak/SWPC/GIBS/3DEP)** → ch06
- **Standards (KHR_gaussian_splatting/SPZ/3D Tiles)** → ch06, ch07
- **Repos/toolchain (Spark/splat-transform/SOG/h3-js)** → ch07
- **Planet precision (RTC/log-depth/floating origin)** → ch07

## Supporting Files

- [glossary.md](glossary.md) — all key terms with definitions
- [patterns.md](patterns.md) — the reusable techniques
- [cheatsheet.md](cheatsheet.md) — decision rules and constants

---

## Scope & Limits

This skill covers the five core Reality-Engine scrolls (2026-07-19 → 07-22). Source docs live on the World-Tree at `/root/dashboard_v3/rnd/`. Sibling canon: THE SEED (elements), THE BIBLE (phases), 4DGS-RND-PLAN, TETRAHEXEL-SPLATS Phase 9. For live code, see the Forge (`composer.js`, `splatlayer.js`, `field-volumetrics.js`) and the Dreamfield/Ralph repo.
