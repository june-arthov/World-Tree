# 02 — DREAM FIELD (the greenfield)

## The dream
**The mutual domain:** planet-scale coordinates (Cartesian, polar, radial-volumetric); GPS bridge to the
real world (Oregon farm, satellite pathways, shipping routes); Swiss-cheese IPFS wormhole topology
(distributed hosting); a **Light Web** — a new level of internet; **event-stream reality** — time
defined by events, not clocks.

**Greenfield layers:** geological (gold/limestone/basalt), hydrological (tributaries, farming),
infrastructure (roads, electrical, cities), cultural (parks, golf, airfields, military), GPS
(open-source positioning, real↔dream-field bridge).

**Consensus save:** sacred save — major state changes need group consensus; personal saves
(inventory/composer) always available.

## ═══ GROUNDED (what's real on the box) ═══
- **The field — built.** `/farm` (FarmForge) is the mutual diamond-lattice dreamfield; multiplayer
  presence + voice + hands verified live (Fred + Mark, 2026-06-26).
- **Real greenfield layers — built, all open-source public data, server-proxied + disk-cached in
  `server/services/geo.js`:** terrain **elevation** (AWS terrarium heightfield), **USGS NAIP aerial**,
  **USGS WBD watershed**, **NHD flowlines/creeks**, **USDA SSURGO soil**, **Oregon PLSS sections**,
  water temps. (Geology mineralization detail = data we can layer next.)
- **Planet-scale coords — built + tested.** `lib/coords.js` WGS84↔ECEF (Bowring)↔tile-relative,
  web-mercator, slippy-tile math — 38/38 tests green. → plan 09.

## 🌒 NORTH (heavy / aspirational — named honestly)
IPFS wormhole topology + Light-Web distributed hosting · event-stream "time = events" reality ·
**consensus-save** mechanic (needs the MP object-verb layer + a quorum rule).

## ⏭ NEXT (one buildable step)
**Consensus-save on the shared field**: personal save already proven (`/api/public/composition`
round-trip); add a *field*-level save gated on N-player agreement using the verified
`room-object-claim/sync/release` verbs. *2-client verify.*

Scrolls: `farmforge/rnd/FARMFORGE-RND.md`, `farmforge/rnd/OPEN-SKY-MAP.md`, `farmforge/spec/BDF-GUDPHORIA-SCROLL.md`.
