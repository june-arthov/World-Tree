# REAL SPACE, THE MILLION-MILE BEAM, AND THE SACRED CUBIT
*(Fable · 2026-09-03 · dreamfield1 · born from master's ask: spawn a beam a million miles up from Bali,
question whether the planets are at real scale, and ground the whole thing in the sacred cubit + metres)*

This doc answers three questions at once, because they are one question:

1. **Is the dreamfield at real scale?** — no and yes, precisely (Part 2).
2. **What would "real space" be, and how do the sacred cubit and the metre thread through it?** (Part 4)
3. **What is the million-mile beam, and what does it spawn?** (Part 1)

---

## PART 1 — THE MILLION-MILE BEAM (the fun spawn)

Master's words: *"spawn a million miles above the earth from my position in bali, for fun, and whoever
spawns the same, their IP location becomes a beam of light that emits up a million miles and spawns."*

### What it is

A vertical beam of light rising from a real geolocated point on the Earth — Bali first, then any player's
IP-resolved location — straight up along the local surface normal, out to **1,000,000 miles**. Where it
stops, it spawns an **anchor**: a learning node in space, keyed to that location.

### The numbers (observer frame, 1 unit = 63.71 km)

| Quantity | Value |
|---|---|
| 1 million miles | 1,609,344 km |
| …in field units | **25,261 units** |
| …in Earth radii | **252.6 R** |
| vs the Moon | 6,034 u → the beam is **4.2× past the Moon** |
| vs the planet shell | 4,200 u → **6× past the shell** |
| vs the drawn Sun | 10,400 u → **2.4× past the drawn Sun** |
| vs a true AU | 2,348,100 u → the beam is **~1.1% of an AU** |

So the beam clears the entire cislunar/planetarium scene and reaches into true deep space — the first
man-made object in the field that is *longer than everything the scene currently draws*.

### The beam, precisely

- **Origin**: `baliPos` (already computed in index.html: `ll(BALI.lat, BALI.lon, R)`) or any IP-resolved
  anchor point on the globe.
- **Direction**: the local surface normal `up = baliPos.clone().normalize()` — straight up, not world +Y.
- **Geometry**: a thin additive cylinder or a `THREE.Line` with a bright core + soft corona, `AdditiveBlending`,
  `depthWrite:false`, emissive colour = the player's identity colour. Length 25,261 u, radius on the order of
  a few units so it reads as a pillar of light at any distance.
- **The "whoever spawns the same" rule**: each spawn is keyed by its geolocation (lat/lon, hashed). Two players
  at the *same* location don't stack two beams — they **share one**, and the shared beam gets brighter/taller
  per concurrent occupant (a "same-place" resonance, like the existing IP→position determinism in
  `meshIpToSphere`). One location = one beam, many witnesses.

### What spawns at the top: the anchor

At 1,000,000 miles up, the beam terminates in an **anchor** — a small, clickable learning node (a seed of the
wish-tree / scout-teaching lineage). Contents TBD but the shape is already decided by the field's grammar:

- a glowing octahedron + halo (the same beacon family as `field-voyage.js`'s `dropBeacon`),
- a label sprite carrying the location's name/coordinates,
- on click → a teaching fragment or a "you are here in real space" scale card (see Part 5).

This is the vertical sibling of the scout flock: scouts are *horizontal* learning nodes that seek you; the
beam anchors are *vertical* nodes that mark a real place.

---

## PART 2 — THE SCALE AUDIT (is it real, or ×100 off?)

Master's instinct — "it maybe more like ×100 in scale" — is **half right, and worth pinning exactly.**

The dreamfield is **two things at once**:

### (a) The Earth–Moon system is TRUE scale. No projection.

| Thing | Real | Field units | Verdict |
|---|---|---|---|
| Earth radius | 6,371 km | 100 | TRUE |
| Moon distance | 384,400 km | 6,033.6 | TRUE |
| Moon radius | 1,737 km | 27.26 | TRUE |
| Atmosphere shells (D→Lunar, field-shells.js) | 75 km → 384,400 km | true altitudes | TRUE |
| A 1.7 m avatar | 1.7 m | 0.0000267 | TRUE data (view-clamped) |

The `observer` frame is `1 unit = 63.71 km`, i.e. **exactly 1/100 of Earth's radius**. This is the real deal —
the Moon sits at its true distance and the ionosphere hugs the globe at its true altitude.

### (b) The Sun and planets are PROJECTED, not real. This is the "×100" the eye sees.

`field-planets.js` places the planets on a celestial shell at **SHELL_R = 4,200 units**, at their true
right-ascension/declination, sized to their true *angular* diameter (`radius = shellR · tan(θ/2)`). The Sun is
on a planetarium shell at **10,400 units** (R×104), sized to its true 0.53° disc.

The compression is not ×100 — it is **hundreds to tens-of-thousands**, and it grows with distance:

| Body | True distance (units) | Drawn at (units) | Compression |
|---|---|---|---|
| Sun | 2,348,100 (1 AU) | 10,400 | **226×** |
| Mars | ~1,200,000 | 4,200 | **~286×** |
| Jupiter | ~28,000,000 | 4,200 | **~6,700×** |
| Neptune | ~70,500,000 | 4,200 | **~16,800×** |

So the answer to the question: **the planets are not at real scale — and they can't be.** At 1 unit = 63.71 km,
Neptune is 70 million units away; float32 positions lose precision around 1e7 and a 53-unit-radius Mars at a
million units is a sub-pixel speck. That is *exactly why* the projection exists, and it is already documented
honestly (`field-lexicon.js` `projected()`: direction + angular size are faithful; **distance** is the projected
quantity).

---

## PART 3 — WHAT "REAL SPACE" MEANS (and the ladder that already answers it)

Master: *"so all planet systems to real scale radius of planet earth, then we can consider real space."*

There are two readings, and they need separating:

### Reading 1 — "make the planets' radii true relative to Earth"

This is the cheap, useful win: today a drawn Mars is ~0.08–0.25 units (its angular size on the shell), but its
*true* radius is **53 units** (3,390 km). Drawing the body at its true radius (53 u) while keeping it at the
shell's true direction would give bodies their real *absolute* size at a *faked* distance. That is a defensible
middle rung: **true size, compressed distance** — the eye reads real proportions, the scene stays drawable.

### Reading 2 — "put every planet at its true distance"

This is real space in the strict sense, and it **cannot live in the observer frame**. The scene would need
Neptune at 70 million units. The answer already exists in the code and is not new: **the frame ladder**
(`field-lexicon.js`, ported from `field-galaxy-core.js`):

| Rung | 1 unit | What lives there |
|---|---|---|
| forge | 1 m | the forge / worlds / scapes / lab (glTF) |
| **observer** | 63.71 km | the dreamfield (this line, today) |
| **local** | 1,000 km | "TRUE scale, no magnification" — a planet's radius AND its moons' orbits are both the published numbers |
| body | 1,000 km | (shares local ON PURPOSE) |
| system | 1 AU | the whole solar system in 0.4–30 units |
| galaxy | 100 ly | stars |

So "real space" is already designed: it is the **local/system rungs**, reached by re-parenting the camera to a
different frame (the same floating-origin swap `field-disengage.js` already does for geocentric↔heliocentric).
The honest next step is **not** to force the observer frame to hold Neptune — it is to *make the ladder
navigable*: stand on Earth (observer), climb the beam to a million miles (still observer), and cross into the
system rung where the planets are real.

---

## PART 4 — THE SACRED CUBIT AND THE METRE

Master: *"sacred cubit related . meters cm, mm etc."* This is the measurement thread that ties the whole thing
to Earth, and it is real, not decorative.

### The constants (exact where they are exact)

| Measure | Value | Origin |
|---|---|---|
| **Metre** | 1 m | historically **1/10,000,000 of Earth's meridian quadrant** (pole→equator). Quadrant = 10,000 km ≈ (π/2)·R |
| **Royal cubit** | **0.5236 m = 523.6 mm** | the Great Pyramid's cubit = **π/6 m** exactly (0.523599 m) |
| **Sacred cubit** (Smyth) | **0.6357 m = 635.7 mm** | 25 "pyramid inches" (1 pyramid inch ≈ 1.00106 imperial inch) |

### The resonance this project already sits on

The dreamfield's own bridge constant makes the connection explicit:

- 1 field unit = **63.71 km** = 63,710 m = 6.371e7 mm
- Earth radius = **6,371 km** = 6.371e9 mm = **100 field units**

Now divide Earth's radius by the sacred cubit:

> 6,371,000 m ÷ 0.6357 m ≈ **10,022,700** ≈ **10⁷**

and by the royal cubit:

> 6,371,000 m ÷ 0.5236 m ≈ **12,168,000**

So, to within 0.2% (the real spread of Earth's radius is 6,356–6,378 km):

| Length | In sacred cubits | In field units |
|---|---|---|
| 1 field unit (63.71 km) | **100,000** (≈10⁵) | 1 |
| Earth radius (6,371 km) | **10,000,000** (10⁷) | 100 |

**The sacred cubit ≈ Earth's radius ÷ 10⁷. The metre = Earth's quadrant ÷ 10⁷.** Both are the same sentence —
"one ten-millionth of the Earth" — said once for the radius and once for the quarter-meridian. The field unit
(63.71 km) is the middle of that ladder: **10⁵ sacred cubits**, or one hundredth of an Earth radius.

That is the thread to weave into the HUD/lexicon: every distance in the field can be spoken in **km → Earth
radii → lunar distances → AU**, and now also in **sacred cubits / metres / mm** as the innermost register —
the "language of the universe" (field-lexicon.js) extended one rung deeper than the forge's metre.

### Why this is not numerology

The metre was *defined* from the Earth's meridian; the royal cubit is *defined* as π/6 m; π ties the radius to
the quadrant (quadrant = (π/2)·R). Earth radius, metre, cubit and π are one coherent measurement family, not
four coincidences. The dreamfield's 63.71 km/unit sits exactly on that family.

---

## PART 5 — ANCHORS AS LEARNING NODES

Master: *"the game has anchors, to learn with."*

The beam's terminal **anchor** is the vertical instance of a concept the field already has horizontally (scout
teachings, the wish-tree). A proposal, consistent with existing grammar:

- **Anchor = a point in real space that teaches.** Content is a teaching fragment + a live scale card
  (`FieldLexicon.speak()` + `lightTime()` — "you are 1,000,000 miles up; light from here reaches Earth in
  5.4 seconds").
- **Anchors are keyed by geolocation**, so a beam from Bali and a beam from the same lat/lon resolve to one
  shared anchor (the "whoever spawns the same" rule).
- **Anchors are the learning nodes** the scouts already are, but *rooted in a place* rather than *roving*.
  A scout seeks you; an anchor stays and teaches whoever climbs to it.

---

## NEXT STEPS (open)

1. **Beam** — implement the 25,261-unit beam + terminal anchor (a day's work; geometry + additive glow +
   geolocation keying). Flag for a follow-up build.
2. **True-size / compressed-distance planets** (Reading 1, Part 3) — smallest change that honours "real scale
   radius of planet earth": draw each planet at its true radius, keep it on the shell's direction.
3. **Ladder navigation** — make the observer→system frame swap navigable (extend `field-disengage.js`'s
   floating-origin pattern past heliocentric to the system rung).
4. **Lexicon + sacred cubit register** — add `cubit`/`m`/`mm` as an innermost register in `field-lexicon.js`
   `speak()`, with the 10⁵/10⁷ constants asserted in its self-test.

All four are additive and none touches the live `/dreamfield/` line.
