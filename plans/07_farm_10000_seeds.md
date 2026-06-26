# 07 — FARM SYSTEM (10,000 seeds)

## The dream
**Real + virtual:** real coordinates (Oregon, multi-km land); GPS bridge (m/yd/ft/cm/mi/km conversion);
a 10,000-seed planting game; nurturing + harvest mechanics; score tally; connected to greenfield geology
and hydrology.

## ═══ GROUNDED (what's real on the box) ═══
- **The real land — built.** `/farm` (FarmForge) is anchored at **Pryor Land & Livestock, Condon Canyon
  at HWY 19, 45.2281°N 120.2104°W** (GILLIAM_SWCD watershed). Real, not placeholder.
- **Greenfield geology + hydrology draped — built.** Watershed (cyan), NHD creeks (blue), PLSS sections
  (gold), SSURGO soil, terrain elevation — all real public data over the actual fields (`geo.js`).
- **GPS bridge — built + tested** → plan 09 (`lib/coords.js`, 38/38). The real↔dream coordinate map works.
- **DROP→BLOOM** — drop an image into the field → it blooms over the land (FarmForge mechanic).

## ⏭ NEXT (one buildable step — this is the missing *game*)
**The seed-planting loop**: place a "seed" block on the real geo-ground (reuse block placement + the
real soil/elevation data to decide what grows where) → a nurture timer → harvest → score tally in a
per-user store. Start with **1 plantable seed verified end-to-end** (place→persist→reopen via the proven
composition store) before scaling to 10,000 — and gate the growth tick to seconds, not every frame
(main-loop discipline). Multiplayer: seeds are shared blocks (plan 04 #3 MP-sync).

Scrolls: `farmforge/rnd/FARMFORGE-RND.md`, `farmforge/spec/BDF-GUDPHORIA-SCROLL.md`, memory `farmforge-dreamfield`.
