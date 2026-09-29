# Glossary — Dreamfield Reality Engine

**4DGS / GS4D** — 4D gaussian splatting: splat clouds animated over tau; a `.vdb` sequence or video becomes one animated splat cloud (Ch 1, Ch 2)

**Aether** — (a) the elemental field: luminous low-density carrier, faint iridescent glow between forms (Ch 1); (b) the tetrahexel's emissive channel (Ch 4)

**Airglow** — 557.7 nm atomic-oxygen green shell at ~90 km + 630 nm red at ~150 km; limb-only fresnel, night-side brightest (Ch 3)

**Awareness-biased LOD** — level-of-detail weighted by attention, not just camera distance; part of the Nanite×4DGS merge (Ch 4)

**Cloud (state)** — the second state of substance: gaussian splats captured from reality via phone scan (Ch 5)

**Cloud Alchemist (Mistweaver)** — instrument rendering volumetric density+temperature with light scattering (Ch 1)

**Darkroom (4D)** — the built colour/look tool: temperature→fire colour, MEDIUM→smoke/oilcloud, IRIDESCENCE→aether/plasma sheen, METAL-VIEW→charged glint (Ch 1)

**dfa / GeoPose** — the Dreamfield address: a signed volume's place on Earth (Ch 1)

**Diamond lattice** — two interpenetrating FCC lattices offset (¼,¼,¼); tetrahedral coordination, scale-invariant connectivity; distance = faces crossed (Ch 4)

**DreamBall** — a signed, evolvable volume placed at a GeoPose; the pipeline's final vessel (Ch 1, Ch 5)

**Dreamer, the** — mythos figure who paints with Brushes of Becoming; the player/creator archetype (Ch 4)

**4D Chronomancer (Time Weaver)** — instrument loading sequenced `.vdb` onto the tau timeline for scrub/play (Ch 1)

**Gaussian Weaver** — instrument clustering VDB leaf voxels into 3D gaussians; the native substrate (Ch 1)

**Gegenschein** — faint glow at the anti-solar point (~200 S10); benchmark the Kordylewski clouds are fainter than (Ch 3)

**Genesis (userData.genesis)** — provenance tag on captured splats: a capture remembers where it came from (Ch 5)

**Kordylewski clouds** — transient interplanetary dust at Earth–Moon L4/L5; polarimetry-confirmed 2018 (Slíz-Balogh et al., MNRAS 480, 4290); rendered as breathing tau-phased splats (Ch 3)

**Kp index** — NOAA geomagnetic activity index; drives the live aurora oval (67°→~58° maglat as storms grow) (Ch 3)

**Law of Reciprocal Vision** — that which is observed, awakens; that which awakens, observes back (Ch 4)

**Marching cubes** — SDF/voxels → polygon extraction; the Volume Mesher's algorithm (voxel size, adaptive, smoothing) (Ch 1, Ch 2)

**Nexus** — the tetrahexel's conductive/portal channel (Ch 4)

**Plasma (state)** — the third state of substance: the tetrahexel field painted with awareness in the Lab (Ch 5)

**SDF (signed distance field)** — stores signed distance to nearest surface; its bell-curve opacity mapping *is* a gaussian, making SDF→splats natural (Ch 2)

**sdfToSplats** — `SplatCanvas.sdfToSplats(field, {res,bound,size,band,color,matrix})`: samples an SDF to splats, surface-brightest (Ch 2)

**SDF booleans** — Union=min · Subtract=max(a,−b) · Intersect=max · smoothUnion; the C4D set as pure JS functions (Ch 1, Ch 2)

**Solid (state)** — the first state of substance: meshes (glTF/GLB/FBX/OBJ/USDZ) in the composer grammar (Ch 5)

**Spines** — emergent current paths on the tetra graph; travel lowers resistance — the field learns (Ch 4)

**splatify** — built tool: mesh + texture map → splats; media becomes substance (Ch 1)

**splatlayer.js** — pure splat parsers (PLY rgb-u8 / f_dc floats; antimatter15 `.splat` 32-byte records) → THREE.Points (Ch 5)

**Tau** — the cyclic 4th dimension / timeline phase; per-splat tau drives drift, twinkle, animation slices (Ch 1, Ch 3, Ch 4)

**Tetrahexel** — the 4-channel gaussian light-pixel (Aether/Umbra/Nexus/Tau) with 6 connections (4 spatial + 2 temporal) on the diamond lattice (Ch 4)

**Transfer function** — the universal adapter: field channel (density/temperature/velocity/charge) → splat colour/opacity/size (Ch 1, Ch 2)

**Umbra** — the tetrahexel's receptive/shadow channel (Ch 4)

**Unification Law** — one material, three states, one workshop; every substance experiment routes to format, brush, or grammar field (Ch 5)

**VDB / OpenVDB** — sparse volume format for baked sims (smoke/fire/fluid); ingested via mjurczyk/openvdb, never native-in-browser (Ch 2)

**Volume Builder (Cosmic Chisel)** — instrument composing forms with SDF booleans (Ch 1, Ch 2)

**Volume Mesher (Flesh Weaver)** — instrument converting SDF/voxels to polygons for glTF export (Ch 1, Ch 2)

**Zodiacal light** — faint ecliptic-plane sunlight-on-dust cone (~60 S10 at 30° elongation); one-draw-call shell (Ch 3)
