# 🝔 BDF / GÜDPHORIA — R&D Scroll (planet→street, multiplayer, GIS, the real Farm)

*Mark/somnio8's expanded scroll, 2026-06-25. The north-star canon for FarmForge's deepest
layer. Built incrementally + verified — NOT faked. Real, parseable farm data: `../farm-data.json`.*

## The vision
GÜDPHORIA = a Green Ecocity rooted at **Pryor Farms, Condon, Gilliam County, Oregon**. The BDF
(Bio-Intelligent Dream Field) becomes a living mirror of the real land: seamless zoom planet →
street, multiplayer, media that blooms across a diamond lattice of **Tetrahexels** over the
actual fields. Four verbs: DROP · BLOOM · BREATHE · SHARE.

## The grand spec (north-star — roadmap, not yet built)
- **0.5m terrain**: Maxar/Vricon Precision3D (commercial) or **USGS 3DEP 1m LiDAR + NAIP aerial
  (free/public-domain)** → triangulated mass (grid→Delaunay, QEM decimation, LOD hierarchy).
- **Planet→street**: three-layer coordinate stack (Geodetic/ECEF/tile-relative) for float32-safe
  planet scale; quantized-mesh / 3D-Tiles quadtree streaming; **Nanite-in-browser** via cluster
  LOD; **4DGS where the 4th dim = continuous LOD** (pop-free morphing); gsplat.js / WebGPU.
- **Multiplayer**: H3 hex grid (res 15 ≈ 0.5m) interest management; WebRTC mesh (≤8 P2P/cell +
  SFU); 32-byte 30Hz state packet + delta gate; CRDT pins/objects/quests (vector clocks);
  synced media playback; spatial voice.
- **GIS layers (28)**: 3DEP elevation, NAIP ortho, NLCD land cover, NHD hydrology, SSURGO soils,
  parcels/zoning (Gilliam County), ODOT roads, HIFLD transmission, NREL solar/wind, PRISM precip,
  USFWS habitat/wetlands, FEMA flood, DOGAMI geology, OWRD aquifers/wells, **EPA WQP water
  quality** (Condon Canyon HWY19 station GILLIAM_SWCD-40101-ORDEQ), USGS WBD watersheds, NLDI
  river-network navigation (Condon Canyon → Thirtymile Ck → John Day → Columbia → Pacific).
- **Field intelligence**: Tetrahexel attention memory; DORMANT→AWARE→LUMINESCENT→CONDUCTIVE→PORTAL;
  collective awareness driving collective breathing; IndexedDB + service-worker offline sync.

## What's REAL + shipped in our FarmForge (verified)
- `/farm` → `/farmforge` breathing diamond lattice (FCC bi-sublattice) grounded on USGS aerial of
  Pryor Farms; DROP image→BLOOM; SHARE via guest-WS + xr; Percy perception bot; Enter VR.
- `/farmforge/earth.html` geo viewer (USGS aerial / OpenTopoMap / OSM / terrain), anchored at farm.
- `/farmforge/descent.html` planet (NASA Blue Marble, public domain) → spline dive to the farm.
- `lib/` coords + protocol + field (25/25 verified) = the spine for the roadmap.
- `farm-data.json` = the real operation: ~14,761 field ac, 8,644 crop ac, 93 fields, 10 management
  units (Hopkins/Meyers/Pryor/Prycor LLC/Pryor Allotment/Riley/Russel/Smith/McElligott/Ungrouped);
  crop mix Fallow 41% · Pasture 32.5% · Soft White Fall Wheat 25.8% · Hemp 0.24%.

## Key links (the data-soul portals)
USGS National Map https://apps.nationalmap.gov/downloader/ · USGS WBD watersheds
https://hydro.nationalmap.gov · NLDI https://api.water.usgs.gov/nldi · EPA WQP
https://www.waterqualitydata.us/ · Oregon GEOHub https://geo.hub.arcgis.com · DOGAMI LiDAR
https://gis.dogami.oregon.gov/maps/lidarviewer · PRISM https://prism.oregonstate.edu · NREL
https://nsrdb.nrel.gov · gsplat.js https://github.com/mkkellogg/gaussian-splats-3d · H3
https://h3geo.org · 4DGS https://guanjunwu.github.io/4dgs/ · Cesium https://cesium.com.

See ../farm-data.json, ../rnd/FARMFORGE-RND.md, [[farmforge-dreamfield]], [[world-doors-unification]].
