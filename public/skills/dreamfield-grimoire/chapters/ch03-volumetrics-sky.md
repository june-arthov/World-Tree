# Chapter 3: Volumetrics — the Sky Organs
*Source: `rnd/VOLUMETRICS.md` (2026-07-21) — Kordylewski clouds, airglow & aurora over the Dreamfield*

## Core Idea
The 4D-gaussian-splat skill applied to real astronomy: faint, physically-honest sky organs (dust clouds, airglow, aurora) rendered as additive splats and shells in `public/dreamfield/field-volumetrics.js` — all null-guarded, additive-blended, faint-by-design.

## The Organs Shipped
- **Kordylewski clouds** (the headline): interplanetary dust at Earth–Moon **L4 & L5** — 60° ahead/behind the Moon at Moon distance (equilateral triangles with Earth+Moon). ~700 splats per point; each splat has a **tau phase** driving positional drift AND opacity twinkle — the cloud *breathes* (the tau-native "transient" behaviour). Tidally elongated along the Earth-line; alpha 0.05–0.11 (ghost-faint, slightly exaggerated over reality).
  - Physics: confirmed 2018 by **Slíz-Balogh, Barta & Horváth via polarimetry (MNRAS 480, 4290)** — ~15–20% linear polarization in green; transient, solar-perturbed; fainter than the gegenschein.
  - Council-corrected colour: pale/neutral dust like zodiacal light, NOT reddish-brown → neutral-warm (0.52, 0.47, 0.43). They **librate** in a ~2°×3° tadpole, period ~89 days (slow group libration added). Angular size ~6° (~⅓ Moon disc).
- **Airglow**: 557.7 nm atomic-oxygen **green** shell at ~90 km, razor-thin at the limb (fresnel `pow(1-|V·N|, 8)`), brightest on the night limb; plus fainter **630 nm red** oxygen at ~150 km.
- **Aurora**: plasma curtain ovals at both geomagnetic poles, ~67° magnetic latitude, curtains **100→320 km**, tilted ~9.7° off spin axis. Species-correct gradient: green (557.7 nm O, lower) → red (630 nm O, upper) + **violet N2+ 427.8 nm bottom fringe**. Field-aligned shimmer (double-sine curtain modulation). ✅ Real-time **Kp-driven** oval (NOAA SWPC): expands 67°→~58° maglat and brightens with storms; HUD shows live Kp; refresh 15 min; server `/api/forge/field/spaceweather`.
- **Zodiacal light + gegenschein**: faint additive ecliptic-plane shell, brightens toward the Sun (~60 S10 at 30° elongation), ~10° gegenschein at the anti-solar point (~200 S10); G2V colour slightly reddened. One draw call.
- **Noctilucent clouds**: ✅ ~83 km electric-blue mesospheric cap on the SUMMER pole (season from the real date), bright rim at 50–65° latitude.

## Reference Table — scale/placement facts (scene R=100 = 6371 km)
| Thing | Value | In scene |
|---|---|---|
| Airglow green layer | ~90 km | R·1.0141 |
| Aurora curtains | 100–320 km | R·1.0157 → R·1.050 |
| Aurora oval | ~67° mag lat (Kp=0) → ~58° (Kp=6) | 23° from pole, tilted 9.7° |
| L4/L5 | 60° from Moon, Moon distance | rotY(moonPos, ±60°) |
| Kordylewski patch | a few ° at Moon distance | ~R·2.6 spread |

## Anti-patterns / Honest Gaps
- **L4/L5 plane approximation**: rotation about scene Y (spin axis) as orbital-normal proxy; true lunar orbital plane is ~5° off ecliptic. Exact fix: compute orbital normal from successive Moon positions. Sub-degree cosmetic.
- **Splats over raymarch, deliberately**: both council LLMs confirmed additive gaussian splats beat raymarched FBM for the mobile budget. Raymarched nebula tier = heavy-desktop option, later.
- **Kimi harness lesson**: Kimi k2.6/k2.7/k3 are REASONING models emitting into `reasoning_content` with `content` empty — `server/services/kimi.js` falls back to reasoning_content, token cap 2k→8k, timeout 60s→180s.

## Key Takeaways
1. Real astronomy grounds the dream — every organ has a citation and a scale row.
2. Per-splat tau phase = the idiom for "transient" matter (breathe, twinkle, librate).
3. Faint-by-design + additive + null-guarded: sky organs must never dominate or crash the scene.
4. Live data (Kp index) makes the sky *actually real*, not just realistic.

## Connects To
- **Ch 1**: these organs are elemental fields (dust=density, aurora=plasma/charge) in practice
- **4DGS-RND-PLAN**: the tau doctrine these clouds implement
