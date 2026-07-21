# VOLUMETRICS — Kordylewski clouds, airglow & aurora over the Dreamfield
*(Fable · 2026-07-21 · from master's goal: Kordylewski clouds at their real place + our 4D-gaussian-
splat skill for volumetric space cloud + upper-atmosphere effects. NOTE: the two deep-research agents
for this pass died on a Fable-5 spend cap mid-run — the science below is from established astronomy/
plasma-physics knowledge, textbook-stable; the fresh-web sweep is a follow-up if numbers need refining.)*

## What shipped — `public/dreamfield/field-volumetrics.js` (additive, no field-core edit)
Six organs, all null-guarded + additive-blended + faint-by-design, on `/dreamfield/`:

### 1. Kordylewski clouds (the headline) — OUR 4D GAUSSIAN SPLAT SKILL, applied
- **Placement**: Earth–Moon **L4 & L5** — 60° ahead of / behind the Moon at Moon distance, forming
  equilateral triangles with Earth and Moon. Computed by rotating the true Earth→Moon vector
  (`moonPos`, Earth at scene origin) ±60° about the polar axis (faithful proxy for "along the orbit";
  the Moon's orbit is near-prograde, so |L4| = |L5| = Moon distance holds — the equilateral law).
- **Physics honored**: confirmed 2018 by Slíz-Balogh, Barta & Horváth via **polarimetry** (MNRAS) —
  loosely-trapped interplanetary silicate dust, **transient** (drifts in/out, solar-perturbed),
  **fainter than the gegenschein**, faint reddish-brown (scattered sunlight off dust).
- **Rendering**: ~700 gaussian point-splats per point (1,400 total) via our splat shader, each with a
  per-splat **tau phase** driving BOTH a positional drift AND an opacity twinkle — the cloud
  *breathes* and dust fades in/out, the tau-native "transient" behaviour from the 4DGS doctrine
  (rnd/4DGS-RND-PLAN.md). Tidally elongated along the Earth-line. alpha 0.05–0.11 (ghost-faint;
  slightly exaggerated over reality so it's actually visible — real Kordylewski clouds are near the
  threshold of detectability).

### 2. Airglow — the ISS green limb line
- **557.7 nm atomic-oxygen green** shell at ~90 km (`R·(1+90/6371)`), razor-thin at the limb only
  (fresnel `pow(1-|V·N|, 8)`), brightest on the **night limb**. Plus a fainter **630 nm red** oxygen
  shell at ~150 km. Additive back-side shells, sun-direction-aware.

### 3. Aurora — plasma curtain ovals at both geomagnetic poles
- Oval at ~**67° magnetic latitude** (23° colatitude), curtains **100 → 320 km**, oval tilted ~9.7°
  off the spin axis toward the geomagnetic pole (~80.7°N / 72.7°W north).
- **Species-correct colour gradient**: green (557.7 nm O, lower) → red (630 nm O, upper).
- Animated **field-aligned shimmer** (double-sine curtain modulation in the fragment shader) — the
  visual signature of solar-wind electrons precipitating along magnetic field lines. Both N and S.

## The scale/placement facts used
| Thing | Value | In scene (R=100 = 6371 km) |
|---|---|---|
| Airglow green layer | ~90 km | R·1.0141 |
| Aurora curtains | 100–320 km | R·1.0157 → R·1.050 |
| Aurora oval | ~67° mag lat | 23° from pole, tilted 9.7° |
| L4/L5 | 60° from Moon, Moon distance | rotY(moonPos, ±60°) |
| Kordylewski patch | a few ° at Moon distance | ~R·2.6 spread |

## Honest gaps / future tiers (when budget allows the deferred web sweep)
- **L4/L5 orbital plane**: I rotate about the scene Y axis (spin axis) as the orbital-normal proxy;
  the Moon's true orbital plane is ~5° off the ecliptic (~23–28° off the equator). For exact L4/L5,
  compute the orbital normal from the Moon's velocity (successive positions) — sub-degree cosmetic.
- **Zodiacal light / gegenschein**: not yet added — a faint warm band along the ecliptic + the
  anti-solar gegenschein glow would complete the dust story (the research pass would pin brightness).
- **Noctilucent clouds**: ~83 km electric-blue polar mesospheric layer — a thin summer-pole shell,
  easy follow-on.
- **Volumetric raymarch upgrade**: the clouds are splat-based (phone-friendly). A raymarched FBM
  nebula tier (Elite/UE-style) is the heavy-desktop option; splats were chosen for the mobile budget.
- **Aurora accuracy**: real-time Kp-index-driven oval size/brightness (NOAA SWPC feed) would make it
  respond to actual space weather — a genuinely live "plasma physics" tie-in.
- **Redo the killed research**: fresh web sweep on Kordylewski polarimetry numbers, aurora oval
  models (Feldstein-Starkov), and WebGL volumetric recipes to refine colours/brightness/geometry.
