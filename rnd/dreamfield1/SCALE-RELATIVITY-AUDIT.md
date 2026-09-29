# SCALE RELATIVITY AUDIT — dreamfield1 vs GPS
*(Fable · 2026-09-04 · dreamfield1 · master: "check the scale system and correct any scale relativity to GPS")*

A full pass over every Earth-radius constant in `public/dreamfield1/`. Finding: the system was 99%
consistent, with ONE real error in the lexicon's R⊕ register. Fixed and pinned by self-test.

---

## The invariant (now enforced, not assumed)

    field geometry  = MEAN radius  6371.0 km = 100 field units  (1 unit = 63.71 km)
    physics (J2, drag) + planet catalogue = WGS84 EQUATORIAL 6378.137 km

These are deliberately two different numbers for two different jobs. The bug was that the R⊕ register
(the lexicon's "how many Earth radii is this") had drifted to the equatorial value, so "1 R⊕" was
6378 km while the field's Earth is 6371 km — a 0.11% relativity slip that broke the clean mnemonic.

## The constants, by file (audited)

| File | Constant | Value | Verdict |
|---|---|---|---|
| index.html | `R` (Earth radius, units) | 100 | ✓ mean |
| index.html | `MOON_DIST = R·(384400/6371)` | 6034 u | ✓ |
| index.html | `MOON_R = R·(1737/6371)` | 27.3 u | ✓ |
| field-shells.js | `PLANET_R_KM` | 6371.0 | ✓ mean |
| field-orbits.js | `PLANET_R_KM` / `RU = R` | 6371 / 100 | ✓ km→units = km·(100/6371) |
| field-lexicon.js | `observer.kmPerUnit` | 63.71 | ✓ mean-based |
| field-lexicon.js | `FIELD_UNITS_PER_METER` | 100/6371000 | ✓ mean |
| field-lexicon.js | `EARTH_R_KM` | **was 6378.137 → now 6371.0** | ✗→✓ FIXED |
| field-orbits-core.js | `RE_KM` | 6378.137 | ✓ correct (J2 physics) |
| field-forcefield.js | `RE_KM` | 6378.137 | ✓ correct (atmospheric drag) |
| field-planets-core.js | `earth.radiusKm` | 6378.137 | ✓ correct (planet catalogue) |
| dreamfield1-crew.js | `km = d·(6371/100)` | 6371 | ✓ mean |

## GPS / geolocation mapping (audited)

- `index.html ll(lat,lon,r)` → `x = r·cosλ·cosφ, y = r·sinλ, z = -r·cosλ·sinφ` (Y-up, z-negated).
  Consistent with `field-ovation.js latLonToUnit` (same final convention).
- `BALI = {lat:-8.525464, lon:115.256483}` (Ubud) → `baliPos = ll(…, R=100)`, surface normal `up =
  baliPos.normalize()`, east/north tangent frame. Correct for a mean-radius sphere.
- `field-moon-sites.js siteVector` uses a DIFFERENT frame (x = cl·sin lon, z = cl·cos lon) — intentional:
  the Moon is tidally locked, its prime meridian faces Earth. Not a bug.
- Orbit satellites: `field-orbits-core.js` propagates geocentric km (Kepler + J2 secular); `field-orbits.js`
  maps to units via `km·(100/6371)` — so a GPS sat at 26,560 km sits at 416.9 units (316.9 u above the
  100-u surface). Mean-consistent. ✓
- 1° of latitude on the field sphere = 100·π/180 = 1.7453 units = 111.2 km, matching the real ~111.2 km. ✓

## The fix

`field-lexicon.js` `EARTH_R_KM` 6378.137 → **6371.0** (IAU nominal R⊕, the field's own sphere). The
equatorial value stays where it belongs (orbits-core, forcefield, planets-core). New self-test pins:

    EARTH_R_KM = 6371.0
    EARTH_R_KM / kmPerUnit('observer') = 100.0 exactly  →  "1 R⊕" = 100 field units
    speak(6371) → exactly 1 Earth radius;  speak(12742) → exactly 2 (the half-Earth framing)

So the half-Earth view (2R = 200 units) now also reads "2 R⊕" — the lexicon, the framing, and the GPS
anchors all speak the same Earth.
