# Spatial4j → the dreamfield's WHERE layer — adaptation R&D

*R&D · 2026-09-06 · the ask: "can Spatial4j be implemented into systems?" — assessed against the repo (per the pasted-plan rule: adapt, don't build the standalone thing).* **Status: P1 + P2 + P3 shipped** — `field-spatial.js` (context, haversine, shapes/relate, geohash, nearest, mixture). **P4 (wire the atlas) deferred**: no concrete places registry exists yet to index — the query primitives are ready and will wire the moment a places/atlas data source lands.

---

## The one sentence

Spatial4j itself is **Java** and can't drop into this Node box — but its *spatial model* (shapes + geodesic distance + relationships + a geohash index) is exactly what the dreamfield's address layer is missing, and most of it is small enough to port as one pure Node module rather than adopt a JVM.

## What Spatial4j actually is (grounded from its README)

- A general-purpose **geospatial library for Java** (ASL-2.0, LocationTech/Eclipse).
- Three core capabilities: (1) **shapes** that work in Euclidean *and* geodesic (surface-of-sphere) models; (2) **distance + math**; (3) **read/write** WKT / GeoJSON / Polyshape.
- The shape set: **Point, Rectangle, Circle** (the circle is the notable one — a *geodesic* point-radius that operates on a sphere, heavily tested because its bounding-box math is non-obvious), LineString, Polygon (via JTS), ShapeCollection.
- **Relationships**: CONTAINS, WITHIN, DISJOINT, INTERSECTS (no "touches").
- **Three great-circle distance calculators**: Law of Cosines, Haversine, Vincenty.
- **Spatial index**: geohash grid-square indexing (the README says geohash users "find especially high utility").
- The facade is `SpatialContext` — a factory for shapes + holder of the `DistanceCalculator` + the world model (geo vs Euclidean, units, earth shape).

The takeaway: Spatial4j's *unique* gift over plain JTS is the **geodesic circle + spherical distance**, and its **geohash index** — not the polygons (those are JTS's).

## What the dreamfield already has (the seams to build on, not replace)

| Spatial4j concept | dreamfield today | where |
|---|---|---|
| world model / scale | **field-lexicon**: 1 unit = 63.71 km, Earth R = 100 units, the WORLDSCALE ladder | `public/dreamfield1/field-lexicon.js` |
| distance + bearing | graticule: altitude bands → tone, `bearingToEarth` (dot-product), distance readout | `public/dreamfield1/dreamfield1-graticule.js` |
| point (an address) | the **DreamField Address** `{dfa:1, anchor, pose:{position}}` — geopose (`scape:world-tree`, x/y/z) or GPS (`earth`, lat/lon/h) | `public/forge/index.html` `forgePlaceInField()`, the ball's `layers.address` |
| a registry of places | the **atlas** — ROOTS k3 + places registry | `server/services/agent-forge.js`, `/api/agents/` |
| coarse location | `/api/dreamfield/where` — visitor location from the /24 prefix only | `server/services/visitor-place.js` |

So the dreamfield has **scale + distance + bearing + an address format + a flat registry**. What it does *not* have is the rest of Spatial4j's model.

## The gap — what adopting Spatial4j's model would add

1. **Shapes + containment.** Today a place is a point; there is no "circle of reach" or "is this place inside that region" — no CONTAINS/WITHIN/INTERSECTS semantics. The scout "flock radius", the XELA "hail range", a "planet is a circle on the sky" all want this.
2. **A spatial index.** The atlas is a flat array; "find every place within 100 km of here" is an O(n) scan. A geohash grid makes it O(log n) — the thing geohash exists for.
3. **Real spherical distance on the address layer.** The GPS variant of a DreamField Address has lat/lon but no haversine/Vincenty; the geopose variant has field units but no unified bridge between "field units" and "real km" beyond the 63.71 constant.
4. **Interop formats.** WKT/GeoJSON read/write means a place can be handed to a real map/GIS tool and back — the address layer currently speaks only the internal `dfa` shape.

## The adaptation — port the model, one pure Node module

Do **not** install Spatial4j (Java, wrong runtime). Port its *model* as a Node module in the repo, in the same pure/dual-mode style as every other dreamfield1 module. Call it `field-spatial.js`:

```
field-spatial
  SpatialContext        the facade — holds the world model: 'geo' (lat/lon, sphere) OR 'field' (units, 63.71 km)
  shapes
    Point(x,y|lat,lon)   a dreamfield address
    Circle(center, r)     point-radius (the geodesic circle — the hard one)
    Rect(min,max)         a bounding region
  distance
    haversine(lat/lon)    + the field-unit bridge (fieldDist * 63.71 = km, and back)
  relate(a, b)            CONTAINS | WITHIN | DISJOINT | INTERSECTS  (the same 4)
  geohash                 encode/decode + a neighbor step, to back a spatial index
```

The two-coordinate-system bridge is the *key design decision* the module encodes: a DreamField Address is EITHER a geopose (field units) OR a GPS (lat/lon), and `SpatialContext` knows how to convert through the field-lexicon scale — so "what's within reach of this scout" and "what's within 100 km of this GPS point" are the same query.

Why it belongs here and not off-the-shelf: the dreamfield's *field units* are a custom model (R=100, 63.71 km/unit) that no library knows; Spatial4j's value is the *shape math*, and that math is small enough to re-derive against the field-lexicon (most of the great-circle code is a few dozen lines; the geodesic-circle bbox is the one genuinely tricky bit the README warns about).

## Phasing

- **P1 — SpatialContext + distance.** The facade + haversine + the field-unit↔km bridge over field-lexicon. Deliverable: `field-spatial.js` with `context('geo'|'field')`, `distance()`, `kmToUnits()`/`unitsToKm()`. Pure + node-testable against known great-circle pairs (e.g. London→Paris ≈ 344 km).
- **P2 — shapes + relate.** Point, Circle (geodesic), Rect + the four relationships. Deliverable: `contains()` / `within()` / `intersects()` for the shape set.
- **P3 — geohash index.** Encode/decode + neighbors, and a tiny in-memory grid the atlas can back. Deliverable: `nearest(places, point, radiusKm)`.
- **P4 — wire it.** The atlas gains `?near=lat,lon&r=km`; the dreamfield address layer can query "places within reach"; the graticule/field-lexicon reuse the distance bridge instead of ad-hoc math.

## Guardrails / notes

- **It's a port of the *model*, not the code** — Spatial4j is ASL-2.0 (permissive), but there's nothing to copy anyway: we re-derive the math against the field-lexicon, in JS, with our own tests.
- **One canonical scale.** The field-lexicon is already the single scale law; `field-spatial` must *consume* it, never re-declare 63.71.
- **GPS stays opt-in.** The address layer already obeys "one point, sent once, chosen"; a spatial index never changes that — it only answers "what's near", not "track you".
- **No JVM, no sidecar.** If a real polygon engine is ever needed, a Node-native lib (turf.js / geolib) is the honest choice — but for the dreamfield's needs (points, reach-circles, near-neighbor), the ported core is enough and dependency-free.

## Open questions for master

1. Canonical model: is **field-units** the primary model (the field is the world; GPS is a secondary anchor), or is **geo lat/lon** primary (the field is a view over real Earth)? My lean: field-units primary, GPS a projection through the 63.71 bridge.
2. Do you want the geohash index to back the **atlas only** (places), or also the **scout fleet** + **dreamfield beacons** (everything with an address)? The fleet is the higher-value target.
3. Interop: worth accepting **GeoJSON** on the address layer so places can round-trip with real maps, or keep the internal `dfa` shape only?

## Where it lives (existing)

- Scale: `public/dreamfield1/field-lexicon.js`
- Distance/bearing: `public/dreamfield1/dreamfield1-graticule.js`
- Address format: `public/forge/index.html` (`forgePlaceInField`), `server/services/inventory.js` (`layers.address`)
- Places registry: `server/services/agent-forge.js` (`/api/agents/`)
- Location: `server/services/visitor-place.js` (`/api/dreamfield/where`)
