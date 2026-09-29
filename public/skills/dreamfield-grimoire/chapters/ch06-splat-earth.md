# Chapter 6: The Splat Earth — NMS Doctrine, Open Sky-Data, the 2036 Horizon
*Source: `rnd/SPLAT-EARTH-RESEARCH.md` (2026-07-23) — deep-research engine: 107 agents, 25 sources, 23/25 claims confirmed by 3-vote adversarial panels, 2 refuted.*

## Core Idea
The industry is converging on the Dreamfield's own bet — gaussian splats as the atom of earth-scale 3D — and the sovereign path (open data + open standards + signed containers + GeoPose) is **the only lawful route**, because Google's Earth is contractually poisoned for derivation.

## Frameworks Introduced
- **Ship Math, Not Data (the NMS doctrine, verified first-party)**: planets generated continuously in real time ON-DEVICE from deterministic seeds — voxel field → polygonize → texture → populate. Only player edits persist. Trillions of planets added via an ordinary PATCH (Worlds Part II, Jan 2025). Small-team-proven (started at 4, shipped ~17).
  - **Dreamfield fusion**: SDF is our voxel field. Derive splats from deterministic SDF keyed by **seed + generator-version + GeoPose** → *the world is an address space, not a database.*
- **The Alphabet Law** (from a REFUTED claim, 0-3): NMS was NOT "pure math, no artists" — a small art team authored base assets that procedural systems recombine. **Art direction defines the alphabet; math writes the sentences.** The Forge library is the hand-authored vocabulary.
- **Generator Versioning** (from a REFUTED claim, 0-3): generator upgrades DO perturb existing worlds. Version the generator in the address; `.jelly` signing carries it naturally.

## The Four Open Data Pillars (all CORS-tested live, 2026-07-22/23)
| Pillar | What | Splat mapping |
|---|---|---|
| **CelesTrak GP API** | every satellite orbit as JSON OMM (`?GROUP=gnss&FORMAT=json`) | each satellite = a live splat; SGP4 propagation client-side. ⚠ strict rate limits — VPS cron proxy, never per-client |
| **NOAA SWPC** | minute-cadence space weather; **OVATION aurora grid** (~899K) + WSA-Enlil solar-wind volume | aurora probability → animated polar splat shell (measurement, not model); Enlil → heliosphere volume on tau |
| **NASA GIBS** | 1,000+ imagery layers, daily + NRT 3-5h, effectively CC0, derivatives allowed | date-parameterized WMTS = living Earth skin + time-scrubbing clouds/fires on tau |
| **USGS 3DEP lidar** | US terrain as streamable Entwine octrees, public S3, PUBLIC DOMAIN | **most splat-ready dataset found** — EPT→splat converter yields signed .jelly tiles of real Earth, legally |

## The Poisoned Well (verified 3-0, three independent clauses)
Google Map Tiles API: no caching/storing, visualization-only (no ML, no measurement, no extraction), no deriving 3D geometry "by hand or machine." Even measurements are "considered derivative and prohibited." EU cutoff July 2025; tightening. **Mirroring or splat-converting Google's Earth is contractually impossible — the open stack is the moat, not the fallback.**

## The Convergence (verified 3-0)
- **Cesium (April 2026)**: streams massive gaussian-splat tilesets with hierarchical LOD — 3D Tiles as spatial index, glTF as payload.
- **Khronos + OGC + Esri + Cesium + Niantic**: standardizing splats via `KHR_gaussian_splatting` + `KHR_gaussian_splatting_compression_spz` (Release Candidate in the official glTF repo).
- OGC sits in BOTH the splat and GeoPose working groups → **GeoPose-addressed splat tiles are the plausible convergence point, and the Dreamfield already holds both halves.**

## The Four Architecture Locks (make true today)
1. `.jelly`/Forge splat payloads **glTF-extension-compatible** (or losslessly transcodable) — wrap the standard in our signed envelope, never fork it
2. **3D-Tiles-style bounding-volume LOD hierarchy** for world splats
3. **SPZ** as wire compression (~10× smaller than PLY; the standards-track winner)
4. **GeoPose stays the addressing layer** above the tileset — seed + generator-version + GeoPose in every dfa address

## Buildable Now (magic-per-effort order)
1. **GNSS constellation** over the earth-anchored scene (CelesTrak cron + client SGP4) — the GPS that anchors our addresses, made visible
2. **OVATION aurora splat shell** — live measured aurora replacing the Kp-modeled oval
3. **GIBS living-Earth skin** + tau time-scrubbing weather
4. **EPT→splat terrain tiles** — the first real-Earth substance in the field

## Anti-patterns / Honest Gaps
- **4DGS specifics unverified this pass**: V3DG LOD DAGs, 4DGS-1K 1000-FPS dynamic rendering, relightable/generative splats appeared in sources but didn't survive the 3-vote bar — treat as informed speculation; dedicated sortie queued.
- NMS scale figures (billions/trillions) are vendor marketing numbers.
- Re-verify live policies (CelesTrak limits, NOAA CORS, Google terms, KHR RC field layouts) after ~mid-2027.

## Key Takeaways
1. The world is an address space, not a database — seed + generator-version + GeoPose.
2. Art defines the alphabet; math writes the sentences.
3. Four open data rivers are ready TODAY; Google's is poisoned by contract.
4. The standards are adopting our medium — align .jelly with glTF splats and we're ahead, not behind.

## Connects To
- **Ch 1**: the elemental fields these datasets feed (aurora=plasma, clouds=density)
- **Ch 2**: SPARK renderer + the SDF→splat pipeline this doctrine rides on
- **Ch 3**: the sky organs the OVATION/SWPC feeds upgrade
- **seed-codex ch05**: the research-annex method (same adversarial engine)
