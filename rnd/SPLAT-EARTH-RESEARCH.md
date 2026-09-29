# 🌍 SPLAT-EARTH RESEARCH — NMS · open sky-data · the splat Earth race · 2036
*(Fable deep-research engine · 2026-07-23 · 107 agents · 25 sources fetched · 123 claims extracted · top 25 adversarially verified by 3-vote panels: 23 confirmed, 2 refuted. For Mark's question: NMS lessons, GPS/satellite datasets we can visualize, Google Earth's evolution, and the 10-year 4DGS-everywhere horizon.)*

## THE ONE SENTENCE
The industry is converging on exactly the Dreamfield's bet — gaussian splats as the atom of earth-scale 3D — and the sovereign path (open data + open standards + signed containers + GeoPose) is not the underdog route: **it is the only lawful route**, because Google's Earth is contractually poisoned for derivation.

---

## LANE A — NO MAN'S SKY: ship math, not data *(all 3-0 verified, GDC first-party)*
- **The architecture**: planets are generated continuously in real time ON-DEVICE from deterministic seeds through a staged pipeline — voxel field → polygonization → texturing → population/simulation. No stored world data; only player EDITS persist server-side. Sean Murray: "every planet has a single number, a random seed, that defines everything about that planet." *(GDC 2017 ×2, verified verbatim)*
- **Small-team-viable**: built by a team that started at 4, shipped at ~17 — "programmer generated worlds and art."
- **Worlds Part II (Jan 29 2025)**: added "billions of new solar systems and trillions of new planets" via an ordinary engine PATCH — content grows by changing generation code, never by shipping stored worlds. (Scale figures are HG marketing numbers.)
- **⚠ REFUTED (0-3): "purely math, no artistic input."** A small art team authored base assets that procedural systems RECOMBINE. **Stolen lesson: art direction defines the alphabet, math writes the sentences** — the Forge library is the hand-authored vocabulary; procedural rules compose it.
- **⚠ REFUTED (0-3): "generator swaps are gameplay-neutral."** Generator upgrades DO perturb existing worlds. **Stolen lesson: version the generator — seed + generator-version in the dfa address; .jelly signing carries it naturally.**
- **THE DREAMFIELD MAPPING**: SDF is our voxel field. Derive splats from deterministic SDF keyed by seed + GeoPose → **the world is an address space, not a database.** This is the NMS doctrine fused with our own SPACE element.

## LANE B — THE FOUR OPEN DATA PILLARS *(all empirically CORS-tested 2026-07-22/23, all 3-0)*
The living-Earth shopping list — open-licensed, browser-fetchable, splat-friendly:

| Pillar | What | Access | License | Splat mapping |
|---|---|---|---|---|
| **CelesTrak GP API** | every satellite orbit (GNSS group, ISS, all) as JSON OMM — no TLE parsing needed | `celestrak.org/NORAD/elements/gp.php?GROUP=gnss&FORMAT=json` · CORS:* confirmed | free | each satellite = a live splat; propagate client-side with SGP4 in JS/WASM |
| **NOAA SWPC** | minute-cadence space weather: 1-min Kp, **OVATION aurora probability grid (~899K — a ready-made polar splat field)**, WSA-Enlil solar-wind volume (~1.4M), Dst, 45-day forecast | `services.swpc.noaa.gov/json/…` · CORS:* confirmed, true ~60s regeneration proven | open | aurora grid → animated splat shell on the poles; Enlil time series → heliosphere volume on the tau timeline |
| **NASA GIBS** | 1,000+ imagery layers, most daily, NRT within 3-5h (fires, clouds, aerosols) | plain OGC WMTS/WMS REST, no key, CORS:* confirmed | effectively CC0 — derivatives explicitly allowed | date-parameterized WMTS = a daily-refreshing living Earth skin + time-scrubbing weather for tau |
| **USGS 3DEP lidar** | US terrain as **Entwine Point Tiles — a streamable LOD octree of real-world points** on public S3 (`usgs-lidar-public`, no auth; verified: 529M-point dataset fetched credential-free) | HTTP to open S3 bucket (browser CORS: validate per-deploy) | US Gov Public Domain, zero restrictions | **the most splat-ready open dataset found** — an EPT→splat converter (fit covariance per octree node) yields signed .jelly terrain tiles of real America, legally |

**Rate-limit law**: CelesTrak updates 2-hourly with strict enforcement (tightened twice in 2026) — fetch via a World-Tree cron proxy, NEVER per-client polling. SWPC + GIBS are safe for direct client fetch.

## LANE C — THE SPLAT EARTH RACE *(3-0 verified)*
- **Google's Earth is a poisoned well**: Map Tiles API terms prohibit — in three independent clauses — caching/storing, any non-visualization use (no ML, no measurement, no geodata extraction), and "extracting, tracing, or otherwise deriving by hand or machine" 3D geometry. Even measurements are "considered derivative and prohibited." EU/EEA new-project cutoff July 2025; trend tightening. **You may only overlay objects on THEIR renderer. Mirroring or splat-converting Google's Earth is contractually impossible.**
- **Consequence, verified**: the open stack (GIBS + 3DEP + Copernicus/OSM-class) is not the fallback — it is **the only lawful foundation** for a sovereign splat Earth. This is a MOAT: Google's own users cannot legally do what the Dreamfield can.
- **The convergence**: as of April 2026, **Cesium streams massive gaussian-splat tilesets with hierarchical LOD** using 3D Tiles as the spatial index and glTF as the payload. And **Khronos + OGC + Esri + Cesium + Niantic are standardizing splats in glTF**: `KHR_gaussian_splatting` + `KHR_gaussian_splatting_compression_spz` (Niantic's SPZ), at Release Candidate in the official Khronos repo. The world is adopting our medium.

## LANE D — THE 10-YEAR HORIZON *(honest split: verified trajectory + informed speculation)*
**Verified trajectory**: splats are entering the glTF standard now (RC, not ratified — field layouts may shift); Cesium already does earth-scale splat LOD streaming; SPZ is the wire-compression winner so far (~10× smaller than PLY); the format zoo is wide (PLY/SOG/SPZ/SPLAT/KSPLAT/LCC — PlayCanvas's open splat-transform reads eight formats); SPARK (our renderer, MIT) shipped Spark 2.0 streaming for large splat worlds.
**⚠ Honest gap**: no 4DGS-specific claims (V3DG LOD DAGs, 4DGS-1K's 1000-FPS dynamic rendering, relightable/generative splats) survived the 3-vote adversarial bar this pass — they appeared in sources but weren't independently confirmed. Treat 4DGS specifics as informed speculation; a dedicated 4DGS sortie is queued below.
**The 2036 picture (grounded speculation)**: Google-Earth-class systems become splat-native tiled streams with temporal layers (weather, seasons, live events as tau slices); NMS-class games generate splat worlds from seeds on-device; UI dissolves into the scene as volumetric splat glyphs (unverified frontier — nobody owns it yet). **Where a sovereign browser Dreamfield is AHEAD today**: signed .jelly containers (provenance nobody standardizes yet), GeoPose addressing (OGC sits in BOTH the GeoPose and splat working groups — GeoPose-addressed splat tiles are the plausible convergence point, and we hold both halves), and a 4D tau doctrine the standards don't touch yet.

## THE FOUR ARCHITECTURE LOCKS (make these true TODAY)
1. **.jelly/Forge splat payloads glTF-compatible** (or losslessly transcodable to `KHR_gaussian_splatting`) — wrap the emerging standard in our signed envelope; never fork it.
2. **3D-Tiles-style bounding-volume LOD hierarchy** for world splats — earth-scale streaming becomes a solved indexing problem.
3. **SPZ as wire compression** for splat delivery.
4. **GeoPose stays the addressing layer above the tileset** — seed + generator-version + GeoPose in every dfa address (the NMS lesson fused with ours).

## BUILDABLE NOW (in rough order of magic-per-effort)
1. **GNSS constellation over the earth-anchored scene** — 2-hour VPS cron pulls CelesTrak GNSS JSON; clients propagate with SGP4; every navigation satellite a slow-drifting splat above /dreamfield/. (The GPS that anchors our addresses, made visible.)
2. **OVATION aurora splat shell** — live polar aurora probability as an animated splat field, upgrading the existing Kp-driven aurora from model to MEASUREMENT.
3. **GIBS living-Earth skin** — daily true-color WMTS on the /dreamfield/ globe + time-scrubbing cloud/fire layers on tau.
4. **EPT→splat terrain tiles** — the converter that turns public-domain US lidar into signed .jelly ground; the first real-Earth substance in the field.

## NEXT RESEARCH SORTIES (open questions the engine left as quests)
1. Dedicated 4DGS pass: streaming/temporal compression, V3DG, relightable + generative splats — and is there a tau-timeline path into KHR_gaussian_splatting?
2. EPT→splat conversion at interactive latency (covariance fitting per octree node, browser vs VPS) + confirm usgs-lidar-public browser CORS.
3. NMS Worlds I/II engine internals + Light No Fire's earth-scale approach (2024-26 specifics didn't survive this pass).
4. Who builds the crowdsourced splat Earth (Niantic Scaniverse city maps) — and what an OSM-style open capture pipeline needs.

## READ-BY DATE
Empirical endpoint tests dated 2026-07-22/23. CelesTrak enforcement, NOAA CORS headers, and Google terms are all live configuration/policy — re-verify before load-bearing decisions after ~mid-2027. KHR_gaussian_splatting is Release Candidate: re-check field layouts at ratification.

*Sources: GDC Vault (Hello Games ×2), nomanssky.com, CelesTrak docs + live API, registry.opendata.aws/usgs-lidar, services.swpc.noaa.gov, NASA GIBS docs, Google Map Tiles policies, Cesium blog 2026-04, Khronos glTF repo + OGC blog, World Labs Spark 2.0, PlayCanvas SOG, arXiv (V3DG 2505.06523, 4DGS-1K, compression survey 2502.19457), + 11 more — full citations in the research run.*
