# Earth-view scale — the helmet at "Earth fills half the view"

*2026-09-04 · grounding the helmet/camera in the true Earth, and correcting two numbers that
circulated in the R&D. Companion to rnd/WORLDSCALE.md and the field-lexicon ladder.*

## The numbers, exactly

Earth is an oblate spheroid — wider at the equator, flattened at the poles:

| diameter | value |
|---|---|
| equatorial | 12,756 km |
| polar | 12,714 km |
| **mean** | **12,742 km** (radius 6,371 km) |

The dreamfield draws Earth at the MEAN radius. Scale law (field-lexicon.js, WORLDSCALE.md):
**1 field unit = 63.71 km → Earth radius R = 100 units = 6,371 km.** (Equatorial 6,378 km would be
100.1 units; the scene uses the mean, as field-shells.js `PLANET_R_KM = 6371.0` states.)

## The one formula — Earth filling θ° of the view

    d = R / sin(θ/2)

where **d = camera distance from Earth's CENTRE** (units), R = 100, θ = Earth's angular size in the
viewport. Altitude above surface = d − R.

**The 50%-of-view shot** (Earth fills half a 120° helmet view, i.e. θ = 60°):

    sin(30°) = 0.5  →  d = R / 0.5 = 2R

| quantity | units | km |
|---|---|---|
| distance from centre | 200 | 12,742 |
| altitude above surface | 100 | 6,371 |

**The earlier "11,000 km" figure was wrong** — it conflated a narrower "structural focus" framing.
The strict geometric answer (θ = 60°, d = 2R) is **altitude = 1R = 6,371 km**. That is the correct
coordinate for "Earth is a distinct marble filling half the visor."

Reference altitudes (in field units):

| place | altitude | units | Earth's angular size |
|---|---|---|---|
| ISS | 400 km | 6.3 | ~170° (face-against-glass, flat horizon) |
| **half-view** | **6,371 km** | **100** | **60°** |
| geostationary | 35,786 km | 562 | ~17° |

## How much of the surface can you actually see

The fraction of the TOTAL surface visible from distance d is **(1 − R/d)/2** — never more than 50%
(the far hemisphere is always hidden), approaching 50% only at infinity.

    d = 2R  →  25% of the total surface  (= 50% of the facing hemisphere)

The R&D's "33% of the total / 66% of the facing hemisphere" was also wrong — that number used a
different (incorrect) formula. The true curve is clean: **half the facing hemisphere, always**; you
see 25% of the planet at the half-view shot, 50% only from an infinite distance.

## What the builder should render (from the R&D, kept + one fix)

- **Atmosphere is a thin neon line.** At 6,371 km you're far past the dense atmosphere (ends ~100 km);
  from this height it reads as a thin glowing blue rim hugging the limb — not a haze over the disc.
- **No horizon distortion at this distance.** Continents are geographically accurate.
- **Earth is a mirror (albedo ~0.30).** The helmet visor should catch a big, distorted spherical
  reflection of the blue planet; the face inside is lit cyan/white from the planetary glow.
- **Stars wash out when Earth is lit.** Camera/human-eye exposure tuned to the bright Earth blackens
  the background; stars only read when you look away into the void. (The scene already does this —
  stars are dimmed by field-realism.js, and bloom is threshold-gated so the lit Earth stays crisp.)

## Camera near/far — now automated

The fixed `near=0.01 / far=50000` camera had two faults: far is ~4.5× the farthest drawn object, and
near stays pointlessly small at altitude (both invite z-fighting). `dreamfield1-camera-clip.js` fixes
both, live, every frame:

    near = max(0.01, altitude × 0.02)        # rises with altitude; helmet-interior floor
    far  = star dome (R·110 = 11,000 u)      # the outer bound is FIXED and camera-locked
    ratio guard ≤ 1e6                        # float32 24-bit mantissa comfort

The outer bound matters: the star sky sits at R·110 = 11,000 units (Sun at R·104, Moon at R·60, planet
shell at 4200) — so far=50000 was pure waste, and locking far to ~12,000 buys ~4× depth precision at
every altitude while keeping the whole sky in view.

## Bloom & post — already shipped, no change needed

threshold UnrealBloom (0.7 / 0.55 / 0.75) + ACES filmic tonemapping (exposure 1.35) is already wired
in index.html, with a GPU-tier probe that drops bloom on software renderers. It is exactly the
"selective-by-threshold bloom" space-game doctrine this scene wants — the lit Earth sits below the
bloom threshold (crisp) while the Sun corona, aurora, and gate genuinely glow.

## Where it lives

- `public/dreamfield1/dreamfield1-camera-clip.js` — `earthViewDistance(θ)`, `clipPlanes(d)`,
  `visibleSurfacePct(d)`, and the per-frame `mount()` (11i in index.html). Node-tested.
- `public/dreamfield1/field-lexicon.js` — the scale ladder this all hangs off (R=100 u = 6371 km).

## Home anchor + the anti-lost law (human + AI)

Space is isotropic — no up, no down, no landmarks — so **lost is the default**. The one law that
undoes it: *Earth is always the reference.* Every layer points Earthward, so a bearing always exists.

- **The home anchor (for AI):** Earth centre = the observer-frame origin, R = 100 units = 6371 km.
  Any agent resolves "home" to that single coordinate and speaks its position in the ladder's register
  via field-lexicon — one home, one scale, no ninth copy. This is the anti-lost rule applied to
  navigation: a coordinate anchor instead of a body.
- **The graticule (for humans):** `dreamfield1-graticule.js` turns altitude into TONE — seven bands
  (sea level C2 → Kármán G2 → low orbit C3 → the marble band G3/196 Hz HOME → geostationary C4 →
  cislunar G4 → far out C5), a spiral of fifths. Pitch rises with altitude, so you can hear where you
  are without looking. A build-tier ruler shows the bands (click to warp there), plus a live readout
  (km · Earth radii · note · Hz) and a **home bearing** (0° = facing home, 180° = Earth behind you).
- **The sweet spot:** spawn at the marble band (1R altitude) — Earth fills half the view, G3 = 196 Hz,
  oriented by default. Closer is face-against-glass; farther is a bright coin.
- **The differential:** altitude isn't a number, it's a pitch; rate-of-climb is a bend in the tone.
  Falling toward Earth = pitch dropping, even with your eyes shut.
