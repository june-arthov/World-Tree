# 🌍 DREAMFIELD EARTH / ATMOSPHERE R&D
*(Fable · 2026-07-22 · from the public-demo polish thread: fix the star-dome overdraw, then evolve the blue marble toward game-dev planet rendering.)*

This doc ties together the live bug, the existing architecture (`rnd/WORLDSCALE.md`, `rnd/STARSKY.md`, `rnd/VOLUMETRICS.md`, `rnd/ANCHOR-EARTH-PLAN.md`, `rnd/FIRMAMENT.md`), and a research-backed roadmap for a convincing planet-scale Earth + atmosphere.

---

## 1 · THE STAR-DOME OVERDRAW BUG (fixed)

### Symptom
The NASA star / space HDRI dome appeared to render **on top of** foreground objects (Earth, Moon, XELA) instead of behind them.

### Root cause
`public/farmforge/lib/field-sky-env.js` set the camera-locked domes to:

```js
material.depthTest = false;
material.depthWrite = false;
material.transparent = true;
material.renderOrder = -1e6;
```

The intent was "render first, so objects draw over it." But in Three.js the render list is split into **opaque** and **transparent** passes. Because `transparent = true`, the dome is sorted into the **transparent pass**, which runs **after all opaque objects** regardless of `renderOrder`. With `depthTest = false`, the dome then unconditionally overdrew every opaque object that had already been rendered.

### Fix
Keep the domes transparent (needed for distance-driven opacity fade / light-pollution) but turn `depthTest` back **on**. The dome still draws in the transparent pass, but now the depth buffer written by opaque foreground objects rejects the stars where they are in front. `renderOrder = -1e6` keeps the dome behind other transparents. `depthWrite` stays off so it cannot accidentally occlude transparent overlays.

Changed in `public/farmforge/lib/field-sky-env.js`:

```js
material.depthTest = true;  // was false
material.depthWrite = false;
```

This fixes both `/dreamfield/` (r128) and `/field/` (r168) because they share the same `FieldSkyEnv` dome setup.

---

## 2 · WHAT "GAME-DEV PLANET RENDERING" MEANS FOR US

We are not building a full space simulator — we are building a **shared dream field** whose anchor is the real Earth. The rendering must be:

1. **Believable from orbit** (the current demo view) — correct limb, atmosphere glow, day/night terminator, phase-locked Moon, Sun disc.
2. **Scalable** — the same Earth should still look good when you fly in close, without rebuilding the scene.
3. **Astronomically honest** — Sun/Moon positions, scale ratios, and orientation are already real; the *surface and sky* should match that rigor.
4. **Browser-budget aware** — WebGL2 primary, WebGPU optional (`?gpu=webgpu`), mobile/low-tier fallbacks.

The existing foundation is solid: `R=100` scene units = 6371 km (`WORLDSCALE.md`), real celestial engine, NASA GIBS/Black Marble textures, real star map. The next jumps are **atmosphere scattering**, **PBR Earth**, and **LOD for close approach**.

---

## 3 · TECHNICAL RESEARCH DIRECTIONS

### 3.1 Scale & precision
| Problem | State of the art | Our path |
|---|---|---|
| Float32 jitter near surface | 64-bit CPU positions + camera-relative GPU (Star Citizen, SpaceEngine) | Keep lat/lon/alt as doubles, ECEF as double, rebake a camera-relative float32 scene per frame (`>10 km` rebase) |
| Depth precision across 1 unit to 10⁴ units | Logarithmic depth buffer (`gl_FragDepth = log(z)*C`) | Add a `logdepthbuf` shader chunk on close-approach materials; disable on distant/orbit views where it costs early-Z |
| Seamless orbit → surface | Floating origin + LOD sphere (Kerbal/Outerra) | Rebase origin when camera moves; swap Earth mesh/texture detail based on altitude band |

### 3.2 Atmospheric scattering
Three practical tiers, cheapest first:

| Tier | Technique | Look | Cost | Reference |
|---|---|---|---|---|
| **A** — Limb glow shader | Analytic `pow(1 − |V·N|, n)` tinted by sun angle | Good from orbit, fake from close | 1 draw call | Current `dreamfield/index.html` atmosphere shell |
| **B** — Single-scattering analytic | Rayleigh + Mie phase functions, optical depth along view ray | Blue limb, red sunsets, soft terminator | Per-pixel in fragment shader | O'Neil 2005 "Accurate Atmospheric Scattering" |
| **C** — Precomputed LUTs | Transmittance + multi-scattering + sky-view LUTs | UE5/SpaceEngine quality, fly-through skies | ~4 256×128 LUTs, one 3D volume | Bruneton & Neyret 2008; Hillaire 2020 (UE5 SkyAtmosphere) |

**Recommended demo path:** ship **Tier B** now (a single custom shader replacing the current `ShaderMaterial` atmosphere shell), then move to **Tier C** when WebGPU is the primary path.

Existing usable references / ports:
- `wwwtyro/glsl-atmosphere` — small Bruneton-style GLSL atmosphere for WebGL.
- `three.js` `examples/jsm/objects/Sky.js` — Hosek-Wilkie / Preetham analytical sky, good for in-atmosphere view.
- `simondevyoutube/...` and `tannerhelland` ports of O'Neil.
- UE5 source paper: Sébastien Hillaire, *A Scalable and Production Ready Sky and Atmosphere Rendering Technique* (2020).

### 3.3 Earth surface rendering
Current state: `MeshStandardMaterial` with one `earth-bm.jpg` diffuse map and a hand-tuned roughness. Upgrade path:

| Map | Source | Effect |
|---|---|---|
| Diffuse / albedo | NASA GIBS Blue Marble (daily) + VIIRS true-color | Day side color |
| Normal / bump | Copernicus DEM GLO-30 or Mapzen Terrain Tiles | Mountains catch light, ocean flat |
| Roughness / specular | Derived from land/water mask + glint model | Ocean sun glint, land matte |
| Night emissive | NASA Black Marble | City lights on night side |
| Cloud albedo | NASA MODIS/VIIRS cloud fraction | Lit clouds over day side, shaded at terminator |
| Cloud alpha | Same as above, pre-multiplied | Soft cloud edges |

Combine them in a single **custom physical fragment shader** (or a `MeshPhysicalMaterial` with all maps) driven by the same sun direction used for the directional light. The night-emissive map should fade out on the day side using the N·L dot product.

### 3.4 Clouds
| Tier | Approach | Cost | Notes |
|---|---|---|---|
| **A** — Shell + alphaMap | One sphere slightly above surface, MODIS cloud texture | 1 draw call | Already in `field-dreams.js`; improve texture + lighting |
| **B** — Parallax/raymarched shell | 2D noise + height map, fake volume at terminator | Fragment-heavy on close views | Fast fake volumetrics |
| **C** — Full volumetric | 3D Worley/Perlin noise, ray-marched in fragment shader | High desktop, too slow for mobile | Horizon Zero Dawn / Schneider approach |

Public demo target: **Tier A/B**. Full volumetric clouds are an R&D WebGPU milestone.

### 3.5 Terrain LOD for close approach
Current Earth is a 96×96 sphere. To land on it we need a chunked sphere:

- **Quadtree on a cube-sphere** or **CDLOD on a geographic grid**.
- Height source: Copernicus DEM GLO-30 via AWS Open Data, or Mapzen Terrain Tiles.
- Tile a 2ⁿ×2ⁿ heightmap onto each chunk; morph LOD at edges to prevent cracks.
- Switch on only when camera altitude drops below ~2× Earth radius; keep the simple sphere for orbit.
- Normals from heightmap; use the same albedo/roughness/night textures, sampled at higher zoom.

Reference implementations:
- **CesiumJS** — full globe quadtree + 3D Tiles (open source renderer; use only as a reference or optional streamed layer, not a hard dependency).
- **Outerra** — procedural + real-data planetary engine.
- **Kerbal Space Program 2** — scaled-body + terrain shader approach.

### 3.6 Sun / Moon / shadow consistency
- Keep the Sun as a **0.53° disc** at a planetarium distance (already implemented). Do not render it at 1 AU — that destroys depth precision.
- Add a **lens-flare / glare** pass driven by the angle between view and sun direction; cheaper than a giant sprite.
- Lunar phases: the Moon should receive the same directional light as Earth, with its phase determined by the Sun-Earth-Moon angle (already partly correct via `moon.illum`).
- **Eclipses**: a shadow cone from Earth onto the Moon (and vice versa) can be faked with a dark cap mesh aligned to the shadow axis; accurate umbra/penumbra requires ray-casting the Sun disc.

### 3.7 Post-processing & camera
- **Fixed exposure + threshold bloom** (space-game doctrine; already in `/field/`). ACES/AgX tone map. No auto-exposure.
- **Atmospheric extinction** should dim distant objects near the horizon (use the same transmittance LUT as the sky).
- **Speed effects**: radial streaks / chromatic aberration when thrusting fast (`field-warp.js` already started).
- **VR**: keep the single dolly + camera; atmosphere/clouds must be stereo-safe (no screen-space tricks that break in VR).

---

## 4 · TIERED ROADMAP

### T0 · Public-demo hotfix (done / now)
- [x] Fix star-dome `depthTest = false` overdraw.
- [ ] Replace the flat atmosphere shell in `dreamfield/index.html` with a Tier-B Rayleigh/Mie analytic shader.
- [ ] Combine day + night + specular into one Earth shader driven by `sunDir`.
- [ ] Verify the fix in both desktop and VR (composer is bypassed in XR, so depth behavior is the same).

### T1 · Believable orbit (next 1–2 sessions)
- PBR Earth material with NASA GIBS / Black Marble / roughness maps.
- Improved MODIS cloud shell with terminator shading.
- Sun glare / lens-flare aligned to real sun direction.
- Distance-driven star dimming (already partly wired in `field-sky-env.js` opacity fade).
- Add a "surface approach" HUD cue so players know they can fly closer.

### T2 · Close approach & atmosphere (mid-term)
- Floating-origin rebase for sub-100 km flight.
- Log-depth buffer for near/far coexistence.
- Earth quadtree LOD + Copernicus DEM normals.
- Precomputed atmospheric LUT (Tier C) for fly-through skies.
- WebGPU compute path for LUT generation and cloud noise.

### T3 · Dream-field realism (long-term)
- Volumetric ray-marched clouds (Horizon Zero Dawn style).
- Ocean FFT / waves near surface.
- Real-time weather overlay (clouds, storms) from open APIs.
- Optional Cesium/Google 3D Tiles streamed city layer (never a hard dependency; see `FIRMAMENT.md` licensing note).

---

## 5 · ASSET & DATA PIPELINE

All data sources are already inventoried in `rnd/ANCHOR-EARTH-PLAN.md` and `rnd/STARSKY.md`. Key reminders:

| Asset | Source | Cache policy |
|---|---|---|
| Blue Marble diffuse | NASA GIBS | Proxy + cache on World-Tree |
| Black Marble night | NASA GIBS | Proxy + cache |
| Cloud fraction | NASA MODIS/VIIRS | Daily fetch, cache 1 h |
| Terrain DEM | Copernicus GLO-30 / Mapzen | Tile-on-demand, cache |
| Star map | NASA SVS Gaia DR2 EXR → JPEG | Static, cache forever |
| Constellation figures | NASA SVS IAU | Static, cache forever |

**Law:** never bulk-mirror; always attribute; proxy through `/api/forge/field/...` so crews share bandwidth.

---

## 6 · RISKS & MITIGATIONS

| Risk | Mitigation |
|---|---|
| Float jitter on approach | Camera-relative rebase + double-precision ECEF |
| Z-fighting on atmosphere shell | Move to analytic ray-marching; do not rely on a geometry shell close to the camera |
| Mobile perf on LUT atmosphere | Tier A/B fallback; compute LUTs once per frame only on high tier |
| Texture memory | Progressive 1k → 4k → 8k swaps; KTX2/Basis later (`STARSKY.md` tier 5) |
| CORS / rate limits | World-Tree proxy cache (`ANCHOR-EARTH-PLAN.md`) |
| Scope creep | Earth stays a **scene in Forge**, not a new engine. WebGPU/nanite are T3. |

---

## 7 · REFERENCES

- O'Neil, S. (2005). *Accurate Atmospheric Scattering*. GPU Gems 2.
- Bruneton, E. & Neyret, F. (2008). *Precomputed Atmospheric Scattering*. SIGGRAPH.
- Hillaire, S. (2020). *A Scalable and Production Ready Sky and Atmosphere Rendering Technique*. EGSR / HPG.
- Schneider, A. (2017). *The Real-Time Volumetric Cloudscapes of Horizon Zero Dawn*. SIGGRAPH Advances.
- `wwwtyro/glsl-atmosphere` — WebGL Bruneton port.
- `three.js` examples: `jsm/objects/Sky.js`, `jsm/postprocessing/UnrealBloomPass.js`.
- CesiumJS — reference globe architecture (Apache-2.0 renderer).
- Existing project docs: `rnd/WORLDSCALE.md`, `rnd/STARSKY.md`, `rnd/VOLUMETRICS.md`, `rnd/ANCHOR-EARTH-PLAN.md`, `rnd/FIRMAMENT.md`, `rnd/SPACE-GAME-UPGRADES.md`.

---

*The blue marble is already real. Next we teach it to breathe, shine, and let us land on it.* 🜨✨
