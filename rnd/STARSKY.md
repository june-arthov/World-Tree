# STARSKY — the real sky over the Dreamfield
*(Fable · 2026-07-21 · from master's goal: automated HDRI from NASA telescope captures + astronomical
data + space-game rendering research → x50. Three deep-research sweeps distilled here.)*

## What shipped
Both field pages (`/dreamfield/` r128, `/field/` r168) now render **the actual sky**:
1. **The dome** — NASA SVS **Deep Star Maps 2020** (1.7 billion Gaia DR2 stars + Hipparcos/Tycho,
   J2000 equatorial equirect, true-HDR EXR). Server endpoint `/api/forge/field/starsky.jpg`
   (field.js): one-time fetch of `starmap_2020_4k.exr` (36 MB) → `ffmpeg -apply_trc iec61966_2_1`
   (linear→sRGB) → 4096×2048 JPEG (~2 MB), cached forever (static archive — never re-fetch).
2. **The bright stars** — Yale BSC5P catalog (9,096 naked-eye stars) vendored at
   `public/vendor/stars/bsc5p.slim.json` (390 KB: `[dirX,dirY,dirZ, flux, r,g,b]`, brightest-first).
   Rendered as gaussian points (same falloff shader as dream souls), size/alpha from real flux
   (L/d²), color from blackbody approximation.
3. **True orientation** — the whole sky group rotates `−GMST` about the polar axis
   (`GMST = 280.46061837 + 360.98564736629·(JD−J2000) mod 360`): Polaris stands over the pole and
   Orion is where Orion actually is *right now*. On `/field/` (whose globe turns artistically) the
   sky tracks `earth.rotation.y − GMST` so the ground-sky relation stays true.
4. **HDR pipeline** (`/field/`) — ACESFilmic + **fixed exposure** (space-game doctrine: no
   auto-eye-adaptation) + threshold `UnrealBloomPass` (0.55/0.4/0.82) + `OutputPass`.

### Coordinate math (calibrated against Polaris/Sirius/Alpheratz)
- BSC5P catalog axes: `x = sinδ`, `y = −cosδ·sinα`, `z = cosδ·cosα` → scene base position
  `(cz, cx, cy)`; sky group `rotation.y = −GMST_rad`.
- SVS equirect: centered RA 0h, RA increasing LEFT (inside-view convention) → three.js sphere needs
  `geometry.scale(1,1,−1)` + `side:FrontSide` (the z-mirror), then the same `−GMST` rotation.
- Ignorable at 4k: precession (~0.4°/30yr), nutation, aberration.

## Asset registry (verified fetchable)
| Asset | URL | Notes |
|---|---|---|
| Deep Star Map 2020 (celestial) | `svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/starmap_2020_{4k..64k}.exr` | true HDR, public domain + Gaia credit |
| Milky-Way-only / bright-only layers | `milkyway_2020_*.exr`, `hiptyc_2020_*.exr` | separable exposure |
| Constellation figures | `constellation_figures_8k.tif` (0.8 MB) | future overlay toggle |
| ESA Gaia DR2 colour (8k mirror) | `cdn.eso.org/images/large/ESA_Gaia_DR2_AllSky_Brightness_Colour_black_bg_8k.jpg` | galactic coords, CC BY-SA (viral — avoid) |
| ESO Milky Way (Brunier) | `cdn.eso.org/images/large/eso0932a.jpg` | CC BY 4.0, photographic look, 6k max |

**Required credit (shown in both pages):** "star map: NASA/GSFC SVS · Gaia DR2: ESA/Gaia/DPAC ·
stars: Yale BSC5P". Constellation figures (if added): IAU/Alan MacRobert, Sky & Telescope.

## The research distilled (what the space games taught us)
- **Elite Dangerous pattern**: render the true sky ONCE into a static texture, zero per-frame cost —
  exactly what NASA already did for us (catalog→PSF-splatted EXR). Hybrid with point stars for the
  bright ones = the Google Sky/ESA Sky architecture. ADOPTED.
- **UE5 space doctrine**: clamp/disable auto-exposure (Min EV = Max EV); HDR emissives + threshold
  bloom; Sky Atmosphere = Hillaire 2020 LUT scattering (planet halo from orbit). Exposure clamp +
  bloom ADOPTED; Bruneton/Hillaire-class atmosphere = future tier
  (github.com/jeantimex/precomputed_atmospheric_scattering, three.js port; or
  wwwtyro/glsl-atmosphere as the middle tier).
- **Scale/precision**: Star Citizen = 64-bit CPU positions + camera-relative GPU; KSP = floating
  origin. OUR ANSWER: scaled world (R=100) — already the architecture; log-depth only if z-fighting
  appears (it costs early-z).
- **Banding**: HalfFloat composer targets (default in r168 EffectComposer) + `material.dithering` +
  blue-noise final pass if ever visible.
- **Mobile budget**: KTX2/Basis textures are the next win (earth day/night/sky at ~10× VRAM saving);
  InstancedMesh for ball swarms; progressive 1k→4k texture swap.

## Future tiers (in order of value)
1. Constellation-figures overlay toggle — ✅ SHIPPED: /api/forge/field/constellations.jpg (NASA SVS IAU figures, TIFF→JPEG cached), additive ✧ toggle on both field pages.
2. Bloom on `/dreamfield/` (bloom-r128.js is vendored+loaded but unwired — needs composer plumbing
   in the r128 page).
3. `hiptyc`/`milkyway` split layers with independent exposure (true-HDR feel without EXR-in-browser).
4. Bruneton precomputed atmosphere (UE-grade limb).
5. KTX2 pipeline for all field textures.
6. 8k/16k starsky variants for desktop (`starmap_2020_8k.exr` = 124 MB source; serve by UA/query).
