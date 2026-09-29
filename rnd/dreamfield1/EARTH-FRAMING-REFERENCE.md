# EARTH FRAMING + HELMET VIEW REFERENCE
*(Fable · 2026-09-04 · dreamfield1 · master: "educate my AI builder of a spaceship helmet in relation to
Earth scale … Earth taking up 50 percent of view, how far away is that?" — data pasted to incorporate)*

A single, self-consistent reference for framing the Earth in the helmet visor. Everything here is
double-checked and expressed in BOTH kilometres and the dreamfield's own field units (1 unit = 63.71 km,
Earth radius = 100 units) so the AI builder can drop the numbers straight into the scene.

---

## 1. Earth dimensions (the truth, no ambiguity)

| Measure | km | field units |
|---|---|---|
| Mean radius | 6,371 | 100.0 |
| Mean diameter | 12,742 | 200.0 |
| Equatorial radius | 6,378 | 100.1 |
| Equatorial diameter | 12,756 | 200.2 |
| Polar radius | 6,357 | 99.8 |
| Polar diameter | 12,714 | 199.6 |

Earth is an oblate spheroid — 43 km wider at the equator than pole-to-pole. For framing, use the mean
(6,371 km); for exact coordinates, the equatorial (6,378 km). The field's own `EARTH_R_KM = 6378.137`
is the IAU/WGS84 equatorial radius; the shells use the mean `6371.0`.

**Watermelon anchor** (a thing a human can hold): a watermelon ≈ 25 cm diameter. Earth = 12,742,000 m,
so Earth ≈ **50,968,000× a watermelon** (≈ 51 million). Line up ~51 million watermelons to span the
planet. If Earth were shrunk to a 25 cm watermelon, the Moon is a lime (6.8 cm) ~7.5 m away, Jupiter a
2.8 m balloon, the Sun a 27 m sphere.

---

## 2. The FOV formula (the "how far away" answer)

The angular diameter θ of a sphere of radius R seen from distance d (from the sphere's centre):

    sin(θ/2) = R / d     →     d = R / sin(θ/2)

For the target — Earth taking **50% of a 120° visor** — that is θ = 60°:

    d = R / sin(30°) = R / 0.5 = 2R

**The 2R rule: Earth fills half of a 120° visor when the camera is exactly two Earth radii from the
centre — altitude one Earth radius above the surface.**

| Framing | angle θ | distance from centre | altitude | field units (centre) |
|---|---|---|---|---|
| **Half-Earth (the target)** | 60° | 12,742 km | **6,371 km** | **200 units (alt 100 units)** |
| ISS (400 km) | ~140° | 6,771 km | 400 km | 106.3 units |
| Geostationary (35,786 km) | ~17° | 42,157 km | 35,786 km | 661.7 units |
| The Moon (384,400 km) | ~1.9° | 384,400 km | — | 6,034 units |

In the dreamfield's own units the headline is clean to the point of being a mnemonic:

    half-Earth view = 200 units from Earth centre = 100 units altitude = exactly 1 R⊕.

---

## 3. A correction to the pasted data (double-checked)

The pasted answer's first block says **"altitude ≈ 11,000 km"** and "≈ 12,742 km (1 Earth diameter) from
the core". Those two are inconsistent: 12,742 km from the core minus 6,371 km radius = **6,371 km**
altitude, not 11,000 km. At 11,000 km altitude Earth subtends only **43°**, not 60° — so it would be
~36% of a 120° visor, not half. The later FOV-formula block in the same paste is the correct one
(altitude 6,378 km equatorial). **Use 6,371 km (mean) / 200 field units.** The 11,000 km figure is an
arithmetic slip and should not be coded.

---

## 4. Visual properties at the half-Earth altitude

- **The atmosphere is a thin neon line.** At 6,371 km you are far past the dense atmosphere (ends ~100 km);
  it reads as a glowing blue rim hugging the limb — the "thin blue neon line" the shell shader already
  renders (`field-shells.js`, the tight high-power limb glow).
- **Earth is a giant light source.** Albedo ≈ 0.30, so it reflects ~30% of sunlight — a colossal
  blue-white light. The helmet visor (GLASFACE) should catch a wide, distorted spherical reflection of
  it; the face inside is lit cyan/white.
- **Stars wash out.** A camera (or eye) exposed for the bright Earth blows the background stars to black.
  Stars return only when looking away from the planet into the void. This is exposure, not absence.

---

## 5. How it hooks into the field (the API)

`field-lexicon.js` now exposes two pure helpers (self-tested against the numbers above):

    angularDiameterDeg(R, d)          → the θ a radius-R sphere subtends from distance d
    distanceForAngularDiameter(R, θ)  → the d that makes it subtend θ

So the helmet's FPV camera (plan item A) can frame the "half-Earth marble" by placing itself at
`distanceForAngularDiameter(6371, 60) / 63.71` = **200 field units** from the origin — no hardcoded
magic number, just the lexicon speaking the framing.

`FieldLexicon.angularDiameterDeg` / `FieldLexicon.distanceForAngularDiameter` are live; the "half-Earth
view = 200 units" is asserted in the lexicon self-test.
