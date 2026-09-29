# Earth-Data Upgrade Plan — dreamfield1

*2026-09-05 · the build plan for turning the dreamfield1 Earth from a flat photograph into a living, dated, photorealistically-patched place. Grounded in rnd/SPLAT-EARTH-RESEARCH.md (the data pillars + architecture locks), rnd/dreamfield1/EARTH-VIEW-SCALE.md, and field-lexicon.js (the scale ladder). This is the BUILD companion to that research — what to ship, in what order, against the actual code.*

---

## The one sentence

The Earth today is a texture, not a place. The upgrade is three independent layers — a **living skin** (daily imagery + night + clouds + elevation), **local photorealistic patches** (Gaussian splats at a lat/lon), and a **splat kitchen** (offline GPU pipeline) — and the honest rule underneath all three is: **Gaussian Splatting is for bounded local scenes, never the whole planet.** The planet stays a sphere; the splats are dropped onto it.

## Current state (what the code actually does)

- `index.html:198-200` — Earth is `SphereGeometry(R, 96, 96)` with one static texture `/api/forge/field/earth-bm.jpg` (NASA Blue Marble, ~8 km/px, cloudless). Flat — no elevation, no local detail, no date.
- Clouds are a placeholder comment ("live clouds are their own layer"), not a data layer.
- Atmosphere = a BackSide fresnel shell at `R*1.025`; terminator/lighting is already astronomically correct (geocentric subsolar direction).
- Scale law (field-lexicon.js): **1 unit = 63.71 km, R = 100 units = 6,371 km**, `FIELD_UNITS_PER_METER = 100/6371000`. `ll(lat,lon,r)` turns a lat/lon into a sphere point; Bali is the existing hearth anchor.
- `gauss-splat.js` is a **stub** — a 4D Gaussian-kernel canvas demo, NOT 3D Gaussian Splatting. Naming collision only; do not build on it.

## The honest architecture (this is the plan's spine)

- **A splat is a local object.** A .splat/.ply captures a bounded scene (a coastline, a forge, a landing zone — metres to ~1 km). Tens-to-hundreds of MB each. You cannot splat the Earth; you splat a place ON the Earth.
- **The planet stays a sphere.** Its upgrade is imagery resolution + date + elevation — not splats.
- **The user's OSINT platform plan is a standalone project**, not a dreamfield1 feature. The parts worth carrying over are exactly three: the **Three.js splat viewer** (already researched → `mkkellogg/gaussian-splats-3d`, MIT, `DropInViewer`), the **offline COLMAP→GS pipeline** (a GPU worker, not a browser/server task), and the **open data sources** (Sentinel/Copernicus, USGS 3DEP, OSM). The FastAPI + PostGIS + React + Celery + Docker scaffold is redundant with the existing server + tree/foldergraph — the tree already provides storage, addressing, and provenance.

---

## Layer 1 — the living skin (no GPU, highest visual value first)

| # | Ship | Source | Notes |
|---|---|---|---|
| 1.1 | **GIBS daily true-color skin** — date-parameterized WMTS replaces/augments the flat Blue Marble | NASA GIBS (CC0, CORS:* confirmed) | The Earth becomes *dated*: a `?date=` skin. Time-scrubbing weather on the tau timeline is the follow-on |
| 1.2 | **Night lights** (VIIRS Black Marble) on the dark limb | NASA GIBS | The dark side currently reads as a flat dark-blue void; city lights make the night hemisphere a place |
| 1.3 | **Data-driven clouds** — GIBS cloud layer as its own rotating shell (slower than the ground, the real offset) | NASA GIBS | Replaces the "clouds are their own layer" placeholder |
| 1.4 | **DEM displacement** (optional, highest effort of this layer) | SRTM/ASTER GDEM 30 m | Displace sphere vertices by real elevation. At 63.71 km/unit, Everest (8.8 km) = ~0.138 units — a real but subtle bump; worth it only if the camera ever closes below ~200 km |

**Effort → magic: 1.1 and 1.2 are the whole win.** 1.3 is cheap. 1.4 is real geometry work for a subtle payoff at this scale — park it unless "fly down to the surface" becomes a lane.

## Layer 2 — local photorealistic patches (the Gaussian Splatting landing)

This is where the pasted plan actually fits.

- **2.1 `dreamfield1-splat-loader.js`** — loads `.splat`/`.ply` via `mkkellogg/gaussian-splats-3d` (MIT, three.js-native, CPU/WASM sort, octree cull), anchors to a lat/lon via the existing `ll()`, scales by the observer frame. A splat becomes "an object with a GeoPose", same as any other field object.
- **2.2 First patch = the Bali hearth** — a .splat of the Bali coastline at the existing anchor. One real-Earth substance in the field, proving the loader + anchor + scale end to end.
- **2.3 LOD + culling** — the loader's octree already culls; add the research's "3D-Tiles-style bounding-volume LOD" so multiple patches stream, not load-all.

**Two collisions to solve up front** (both already documented, don't rediscover):
1. **Scale** — a 1 km patch at true observer scale is ~0.0157 units, sub-pixel. Needs the same `autoScale(…, 'observer', {family:'island', mode:'context'})` clamp every field object already uses, or a dedicated local-zoom frame.
2. **Transparent glass vs splats do not compose** (RENDER-X10-RND.md). Splats and the existing cheap-glass shaders conflict on render order. Isolate splat patches from glass, or gate splats to the far-field collapse where glass is absent.

## Layer 3 — the splat kitchen (offline GPU, a separate tool)

The pasted plan's "processing pipeline", adapted to the existing addressing.

- **3.1 A GPU worker** (`tools/splat-kitchen/`, runs on a GPU-capable machine — NOT this box, which is a prod VPS with no GPU): COLMAP SfM → GS training → `.splat`/`.jelly` export. This is the user's COLMAP→train→export chain, wrapped as a tool instead of a Celery service.
- **3.2 Register against lat/lon + GeoPose** — a splat is not a float; it is a signed container at an address, per the research's four architecture locks (.jelly glTF-compatible, SPZ wire compression, GeoPose addressing). The tree already signs/addresses everything.
- **3.3 Serve + register** — serve the .splat via `/api/forge` (the existing scene/asset path), register the patch as a **foldergraph node** (a splat is a node with a lens: why/what/who/when/howMuch — the same lifecycle wish→folder→built→learned).

## Layer 4 — OSINT connectors (the data graph)

The pasted plan's PostGIS schema (`scenes` + `source_images` + a location index) is already answered by the tree-trunk's origin circuitry + the foldergraph. **Do not add PostGIS.** The connectors feed imagery/geometry INTO that graph:

| # | Connector | Feeds | Status |
|---|---|---|---|
| 4.1 | **OSM building footprints** (Overpass, bbox query) | a "city block" geometry layer for near-surface lanes | pasted plan's exact query, reusable |
| 4.2 | **Sentinel/Copernicus imagery** | training input for local splats | offline fetch, not per-client |
| 4.3 | **USGS 3DEP lidar (EPT)** | EPT→splat terrain tiles — the most splat-ready open dataset found | already researched (529M-pt fetch verified) |

---

## What is NOT worth building

- **The full standalone OSINT platform** (FastAPI + PostGIS + React + Celery + Docker + OAuth). The dreamfield1 server + tree/foldergraph already does storage, addressing, read-models, provenance. Only the GPU pipeline and the browser loader are new — and neither belongs inside the server.
- **A whole-planet splat.** Physically and economically wrong; it's the "splat the Earth" trap the research already settled.

## Recommended build order (magic per effort)

1. **1.1 + 1.2** — GIBS daily skin + night lights. The Earth becomes alive and dated in a day of work, no GPU.
2. **2.1 + 2.2** — splat loader + one Bali patch. Proves the GS landing with one real asset.
3. **3.1** — the GPU kitchen as a standalone tool (owner's GPU lane; the user's own COLMAP→GS chain).
4. **4.3** — EPT→splat terrain (the highest-magic open dataset, once the loader exists).
5. **1.4 + 4.1** — DEM displacement + OSM blocks, only if the camera closes below ~200 km.

## Hard constraints to record

- **No GPU on this box** (prod VPS). The kitchen is the owner's/PC lane, like the ESP32 and FaceForge.
- **Rate limits** — CelesTrak is 2-hourly + strict (cron proxy, never per-client); GIBS/SWPC are safe for direct client fetch.
- **Google Earth is a poisoned well** (three clauses prohibit derivation) — the open stack (GIBS + 3DEP + Copernicus/OSM) is the only lawful foundation. This is a moat, not a limitation.
- **Re-verify before load-bearing** — endpoint CORS/terms dated 2026-07; re-check after ~mid-2027. `KHR_gaussian_splatting` is Release Candidate; re-check field layout at ratification.

## Where it lives

- Research (what's possible + lawful): `rnd/SPLAT-EARTH-RESEARCH.md`
- Scale + framing: `field-lexicon.js`, `rnd/dreamfield1/EARTH-VIEW-SCALE.md`
- Splat render notes (glass collision, loaders): `rnd/RENDER-X10-RND.md`
- Earth sphere + Bali anchor + sun/atmosphere: `public/dreamfield1/index.html:197-270`
