# 09 — GPS GREENFIELD BRIDGE

## The dream
**Open-source GPS:** 20+ years of satellite data; shipping routes, satellite pathways; real-world
coordinate mapping to the Dream Field; seamless transition between a physical location and its
dream-field counterpart; unit conversion m ↔ yd/ft ↔ cm ↔ mi ↔ km.

## ═══ GROUNDED (what's real on the box — this one is mostly DONE) ═══
- **The coordinate bridge — built + tested.** `lib/coords.js`: WGS84 geodetic ↔ ECEF (Bowring) ↔
  tile-relative; web-mercator projection; slippy-map tile math (`{z}/{x}/{y}`). Covered by the
  **38/38** lib self-tests (round-trips verified cold).
- **Real satellite/terrain data — served.** `server/services/geo.js` proxies + disk-caches USGS NAIP
  aerial, OSM, OpenTopoMap, **AWS terrarium elevation** (`elev = R*256+G+B/256−32768`), watershed,
  streams, soil, sections. Open-source, no key, no paywall.
- **Seamless physical↔dream transition — built.** `/farmforge/descent.html` flies orbit→street over the
  real farm; `/farmforge/earth.html` drapes the GIS layers on displaced terrain at the true coordinates.

## ⏭ NEXT (one small buildable step)
**Unit-conversion readout**: a tiny helper (m ↔ yd/ft/cm/mi/km) surfaced in the field HUD so distances
read in human units. Pure function + a HUD line — fully verifiable cold (add a self-test to the lib
suite: assert 1 km = 1000 m = 1093.61 yd, etc.). Small, honest, done-in-one.

Scrolls: `lib/coords.js` + `lib/selftest.js`, `server/services/geo.js`, memory `farmforge-dreamfield`.
