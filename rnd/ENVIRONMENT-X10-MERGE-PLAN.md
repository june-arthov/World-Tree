# ENVIRONMENT-X10-MERGE-PLAN.md — Canonical scapelight.js Consolidation Plan

**Date:** 2026-08-26  
**Status:** Plan only — NO production code modifications  
**Doctrine:** x10 — ALIGN not add. One coherent environment system, not N copies.

---

## 1. Audit: All Duplicate HDRI/Environment Loaders

| # | Owner | File | Lines (≈) | Loader Chain | IBL? | Skydome? | EXR? | Video? | MP Sync? | UI? | Disposal? | Notes |
|---|-------|------|-----------|---------------|------|----------|------|--------|----------|-----|-----------|-------|
| 1 | **env.js** | `public/farmforge/lib/env.js` | 259 | RGBELoader → HalfFloatType → Equirectangular → PMREM → skydome + scene.environment | ✅ | ✅ (rotatable) | ✅ (dynamic import) | ❌ | ✅ serialize/applyRemote | ✅ (full panel) | ✅ | **Canonical candidate.** Most complete module. Gradient fallback, rotation, exposure, envMapIntensity, emission, UI, upload. IIFE + module.exports. |
| 2 | **app.js** (dashboard builder) | `public/js/app.js` lines 10743–10950 | ~200 | RGBELoader → HalfFloatType → Equirectangular → PMREM → scene.background (raw tex) + scene.environment (PMREM) | ✅ | ✅ (scene.background) | ❌ | ❌ | ✅ room-hdri-set WS + REST | ✅ (preset menu + custom URL + file upload) | ✅ | Preserves raw tex as background for sharp sky; separate PMREM for IBL. 6 Poly Haven presets. |
| 3 | **app.js** (enviro panel — legacy) | `public/js/app.js` lines 13827–13838 | ~12 | RGBELoader → Equirectangular → scene.background + scene.environment (raw, no PMREM) | ❌ (raw) | ✅ | ❌ | ❌ | ❌ | ✅ (minimal) | ❌ | **Broken** — sets raw equirect as both background and environment without PMREM. Upload handler (line 13838) also broken: claims .exr accept but uses RGBELoader for all. |
| 4 | **forge/index.html** | `public/forge/index.html` lines 1733–1783 | ~50 | RGBELoader → Equirectangular → PMREM → scene.background + scene.environment | ✅ | ✅ | ❌ (stub: "EXR not yet supported") | ❌ | ✅ forgeworld WS broadcast | ✅ (World tab dropdown) | ✅ | Also supports .jpg/.png/.webp via TextureLoader. RoomEnvironment preset. Upload to /api/public/upload. |
| 5 | **field-hdri.js** | `public/dreamfield/field-hdri.js` | 991 | RGBELoader (vendored) / EXRLoader (ES module shim) / TextureLoader / VideoTexture → PMREM (non-video) → skydome + scene.environment | ✅ (non-video) | ✅ (zoomable skydome) | ✅ | ✅ (skydome-only) | ❌ | ✅ (full picker panel) | ✅ | Most feature-rich single file. Zoom, pan, crisp filter, texel readout, library API. No MP. No envMapIntensity. |
| 6 | **env-layers.js** | `public/farmforge/lib/env-layers.js` | 142 | RGBELoader / TextureLoader / VideoTexture → in-shader blend (4 layers) on skydome | ❌ | ✅ (shader-blended dome) | ❌ | ✅ | ✅ serialize/applyRemote | ❌ (roundtable wires it) | ✅ | **Compositor, not IBL.** 4-layer dome with Hydra blend modes, audio reactivity, crossfades. Does NOT set scene.environment. |
| 7 | **scapeenv.js** | `public/farmforge/lib/scapeenv.js` | 84 | Canvas gradient → Equirectangular → PMREM → scene.environment (+ optional background) | ✅ | ✅ (optional bg) | ❌ | ❌ | ❌ | ❌ | ✅ (minimal) | Minimal procedural-only IBL. `applyEquirect()` documented but no caller found. No loader — just gradients. |
| 8 | **field-sky-env.js** | `public/farmforge/lib/field-sky-env.js` | 171 | DataTexture (procedural sun) → PMREM → scene.environment | ✅ | ✅ (self-lit star domes) | ❌ | ❌ | ❌ | ❌ | ✅ | Astronomically-correct sun HDRI for space scene. Camera-locked star domes. Sun heat-bloom. |
| 9 | **upload-tool.js** | `public/js/upload-tool.js` lines 152–159 | ~8 | RGBELoader/EXRLoader → Equirectangular → scene.environment + scene.background (raw, no PMREM) | ❌ (raw) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | **Only real EXRLoader user.** But no PMREM — raw equirect as env map is lower quality IBL. |
| 10 | **theater/app.js** | `public/theater/app.js` | ~5 | Canvas gradient → Equirectangular → PMREM → scene.environment | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | Gallery floor reflections. Procedural gradient only, like scapeenv. |
| 11 | **aepinoia/app.js** | `public/aepinoia/app.js` | ~6 | RGBELoader / EXRLoader (dynamic import) / TextureLoader → Equirectangular | ✅ (via env-layers) | ✅ (env-layers dome) | ✅ | ✅ (env-layers) | ✅ (object-sync via Loom) | ✅ (outliner rows) | ✅ | Uses env-layers for compositing; own loadEquirect for initial fetch. Round-trips with env-layers via toEnvLayers/fromEnvLayers. |
| 12 | **barehands/index.html** | `public/barehands/index.html` line 981 | ~1 | PMREMGenerator.fromScene(RoomEnvironment) → scene.environment | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | One-liner RoomEnvironment preset. No loader. |
| 13 | **gateway/index.html** | `public/gateway/index.html` | ~10 | RGBELoader (ES module import) → PMREM → scene.environment + scene.background | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | Uses r168 ES module imports (three/addons). Sky drift rotation. Most divergent Three.js version. |
| 14 | **shellcheck/index.html** | `public/shellcheck/index.html` | ~2 | PMREMGenerator.fromScene(RoomEnvironment) → scene.environment | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | One-liner. |
| 15 | **dreamfield1/lab/index.html** | `public/dreamfield1/lab/index.html** | ~2 | PMREMGenerator.fromScene(RoomEnvironment) → scene.environment | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | One-liner. |
| 16 | **field/index.html** | `public/field/index.html** | ~3 | field-sky-env + inline Equirectangular canvas texture | ✅ | ✅ (star domes) | ❌ | ❌ | ❌ | ❌ | ✅ | Uses field-sky-env.js for astronomical IBL + inline procedural gradient as initial env. |
| 17 | **loadercheck/index.html** | `public/loadercheck/index.html** | ~2 | PMREMGenerator.fromScene(RoomEnvironment) → scene.environment | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | One-liner. |
| 18 | **blocks/js/texturing/texture_groups.js** | `public/blocks/js/texturing/texture_groups.js` | ~1 | PMREMGenerator (preview only) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Preview context only. |
| 19 | **Ad-hoc flat backgrounds** | Many scapes | ~1 each | `scene.background = new THREE.Color(...)` | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | Not loaders, but they set scene.background without any IBL. |

**Duplicate count: 8 substantive independent implementations** (entries 1–8 above, each with its own loader chain). Entries 9–18 are either consumers or one-liners that would collapse into the canonical module. Entry 19 is a pattern (flat background) not a module.

---

## 2. Capability Matrix

| Capability | env.js | app.js (main) | app.js (legacy) | forge | field-hdri | env-layers | scapeenv | field-sky-env | upload-tool |
|---|---|---|---|---|---|---|---|---|---|
| .hdr loading | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | ✅ |
| .exr loading | ✅ (dynamic) | ❌ | ❌ | ❌ (stub) | ✅ (ES module) | ❌ | ❌ | ❌ | ✅ |
| .jpg/.png/.webp | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | — | — | — |
| .mp4/.webm video | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Procedural gradient | ✅ (3 themes) | ❌ | ❌ | ❌ | ❌ | ❌ (shader) | ✅ (custom) | ✅ (sun) | ❌ |
| PMREM IBL | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ |
| Skydome (rotatable) | ✅ | ❌ | ❌ | ❌ | ✅ (zoom+pan) | ✅ (shader) | ❌ | ✅ (self-lit) | ❌ |
| scene.background | ❌ (uses dome) | ✅ (raw tex) | ✅ (raw) | ✅ (PMREM) | ❌ (uses dome) | ❌ (uses dome) | ✅ (optional) | ❌ | ✅ (raw) |
| envMapIntensity | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Rotation | ✅ | ❌ | ✅ (backgroundRotation) | ✅ (environmentRotation) | ✅ (zoom+pan) | ✅ (per-layer yaw) | ❌ | ❌ | ❌ |
| Exposure | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Emission boost | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Audio reactivity | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Multi-layer blend | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ (5 Hydra modes) | ❌ | ❌ | ❌ |
| MP sync | ✅ (env) | ✅ (room-hdri-set) | ❌ | ✅ (forgeworld) | ❌ | ✅ (env-layers) | ❌ | ❌ | ❌ |
| UI panel | ✅ | ✅ | ✅ (minimal) | ✅ (World tab) | ✅ (picker) | ❌ | ❌ | ❌ | ❌ |
| Upload | ✅ | ✅ | ✅ (broken .exr) | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| Library API | ❌ | ❌ | ❌ | ❌ | ✅ (/api/public/env-library) | ❌ | ❌ | ❌ | ❌ |
| Zoom/Pan | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| HalfFloatType | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Texture disposal | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Node-testable | ✅ (10/10) | ❌ | ❌ | ❌ | ✅ (core) | ✅ (9/9) | ❌ | ✅ (4/4) | ❌ |
| r128 globals | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## 3. Divergences That Break Frame-Parity

| Divergence | Files Affected | Impact |
|---|---|---|
| **Exposure baseline** | forge=1.1, app.js=1.0, roundtable=0.95 | Same HDRI looks different per surface |
| **outputColorSpace** | Only app.js sets it | Others leave it at default → colour shift |
| **Background vs skydome** | app.js uses raw tex as background; env.js uses skydome; forge uses PMREM tex | Sharpness, rotation, zoom all differ |
| **EXR support** | env.js ✅, field-hdri ✅, aepinoia ✅, upload-tool ✅, app.js ❌, forge ❌, env-layers ❌, scapeenv ❌ | Upload succeeds but renders differently (or fails) per surface |
| **MP schema** | 3 incompatible: forgeworld, room-hdri-set, env serialize/applyRemote | Peer's sky looks different or is silently dropped |
| **PMREM vs raw** | upload-tool, legacy app.js panel skip PMREM | Lower quality IBL reflections |
| **envMapIntensity** | Only env.js walks materials | Other surfaces have no IBL strength control |
| **Video as environment** | Only field-hdri and env-layers | Other surfaces silently ignore video uploads |

---

## 4. Canonical Module: scapelight.js

### 4.1 Design Principles

1. **Extend env.js** — it is the most complete module (IIFE + module.exports, gradient fallback, rotation, exposure, envMapIntensity, emission, UI, serialize/applyRemote, upload, node self-test). The canonical module starts from its shape and absorbs the unique capabilities of the others.
2. **IIFE global + module.exports** — r128 CDN globals pattern (already in env.js).
3. **No new global dependencies** — THREE is the only required global. EXRLoader and RoomEnvironment are lazy-loaded.
4. **One PMREM, one skydome** — the module owns both scene.environment and the visible sky, with a single consistent pipeline.
5. **Composable** — layers, sky-only mode, and procedural are opt-in, not always-on.

### 4.2 API Surface (extends env.js)

```js
// scapelight.js — canonical environment module
(function (root) {
  'use strict';

  var Scapelight = {
    mount: mount,          // → { setTheme, loadURL, loadFile, setRotation, setExposure,
                           //     setEnvIntensity, setBackgroundVisible, setEmission,
                           //     setZoom, setPan, setCrisp, setLayers,
                           //     serialize, applyRemote, mountUI, openUI, dispose, ... }
    // Pure helpers (node-testable)
    skyStops: skyStops,
    clamp: clamp,
    THEMES: THEMES,
    // From field-hdri
    envKindOf: envKindOf,
    canDecode: canDecode,
    rankEnvItems: rankEnvItems,
    prettyBytes: prettyBytes,
    // From env-layers
    BLENDS: BLENDS,
    blendId: blendId,
    // From scapeenv
    lerpHex: lerpHex,
    toCss: toCss,
    // From field-sky-env
    uvToDir: uvToDir
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Scapelight;
  else root.Scapelight = Scapelight;
})(typeof window !== 'undefined' ? window : globalThis);
```

### 4.3 Module Structure

```
scapelight.js
├── Pure helpers (node-testable, no DOM/THREE)
│   ├── skyStops, clamp, THEMES               ← env.js
│   ├── envKindOf, canDecode, rankEnvItems     ← field-hdri.js
│   ├── lerpHex, toCss                         ← scapeenv.js
│   ├── blendId, blendName, BLENDS             ← env-layers.js
│   ├── clampIntensity, clampZoom              ← field-hdri.js
│   ├── prettyBytes, base64Bytes, withinCap     ← field-hdri.js
│   ├── uvToDir                                ← field-sky-env.js
│   └── videoIsSkyOnly, videoHasPicture         ← field-hdri.js
│
├── mount(THREE, opts) → API object
│   ├── opts: { renderer, scene, theme?, hdrUrl?, toast?, upload?, onSave?,
│   │          getCamera?, getSunDir?, audioBus? }
│   │
│   ├── Core pipeline (env.js shape, extended)
│   │   ├── ensureSky()            — rotatable skydome (env.js)
│   │   ├── ensurePmrem()          — lazy PMREMGenerator
│   │   ├── apply(tex)             — skydome map + PMREM → scene.environment
│   │   ├── applyIntensity()       — walk materials for envMapIntensity
│   │   └── applyProcedural(opts)  — gradient → canvas tex → apply
│   │
│   ├── Loaders (absorbs field-hdri + env.js)
│   │   ├── loadURL(url, ext?)     — .hdr / .exr / .jpg/.png/.webp / .mp4/.webm
│   │   ├── loadFile(file)         — File → object URL → loadURL
│   │   ├── loadLibraryItem(item)  — from /api/public/env-library
│   │   └── Lazy loader fetch      — RGBELoader (vendored global), EXRLoader (dynamic import)
│   │
│   ├── Controls (env.js + field-hdri)
│   │   ├── setTheme(name)         — field / dusk / void
│   │   ├── setRotation(deg)       — yaw rotation on skydome
│   │   ├── setExposure(v)         — renderer.toneMappingExposure
│   │   ├── setEnvIntensity(v)     — material.envMapIntensity walk
│   │   ├── setEmission(v)         — emissive boost (VR-safe)
│   │   ├── setBackgroundVisible(b)— skydome on/off
│   │   ├── setZoom(v)             — texture.repeat zoom (from field-hdri)
│   │   ├── setPan(u, v)           — texture.offset pan (from field-hdri)
│   │   ├── setCrisp(b)            — magFilter nearest/linear (from field-hdri)
│   │   └── setToneMapping(mode)   — ACESFilmic / Linear / Reinhard / AgX
│   │
│   ├── Layer compositor (env-layers absorption)
│   │   ├── setLayer(i, opts)       — per-layer url, opacity, blend, rotation, react
│   │   ├── setFade(v)              — master fade-to-black
│   │   ├── crossfade(i, to, ms)    — timed transition
│   │   └── listenMic() / tapAudio(bus) — audio reactivity
│   │
│   ├── Sky environment (field-sky-env absorption)
│   │   ├── setSunDirection(dir)    — procedural sun HDRI
│   │   └── refresh()               — rebuild sun PMREM
│   │
│   ├── MP sync (unified schema)
│   │   ├── serialize()            → { version:1, theme, hdri, rotation, exposure,
│   │   │                            intensity, emission, bg, zoom, panU, panV, crisp,
│   │   │                            layers:[], tone, kind }
│   │   └── applyRemote(state)      — consume peer state without re-broadcast
│   │
│   ├── Upload + Library (field-hdri absorption)
│   │   ├── uploadFile(file)        — → /api/public/upload → loadURL
│   │   └── fetchLibrary()          — GET /api/public/env-library → ranked items
│   │
│   ├── UI panel (env.js shape, extended with field-hdri's picker)
│   │   └── mountUI(opts) → { el, open, close, toggle }
│   │
│   └── dispose()
│
└── Self-test (`node scapelight.js`)
    ├── env.js tests (10/10)
    ├── env-layers tests (9/9)
    ├── scapeenv tests (5/5)
    ├── field-sky-env tests (4/4)
    └── field-hdri core tests (~50 assertions)
```

---

## 5. Merge Phases (ROI-ordered, each independently shippable)

### Phase 1: Create scapelight.js — Consolidate pure helpers + core pipeline
**Goal:** One file, all pure helpers + the env.js mount() core, working in both node and browser.

- Extract all pure helpers from env.js, field-hdri.js, env-layers.js, scapeenv.js, field-sky-env.js into the top of scapelight.js.
- Copy env.js `mount()` as the base, adding:
  - EXR dynamic import (from env.js, already there).
  - Video support (from field-hdri.js `apply()` — VideoTexture path, sky-only logic, videoHasPicture guard).
  - Zoom/pan/crisp controls (from field-hdri.js).
  - Tone-mapping setter.
- Merge the node self-tests into one block.
- **Verify:** `node scapelight.js` passes all combined assertions.
- **Verify:** Replace `<script src="/farmforge/lib/env.js">` with `<script src="/farmforge/lib/scapelight.js">` in roundtable — roundtable still works identically.
- **No other files change.**

### Phase 2: Absorb the layer compositor
**Goal:** env-layers capabilities become an opt-in mode of scapelight, not a separate module.

- Port env-layers.js `mount()` shader, uniform system, and audio reactivity into scapelight's `setLayer(i, opts)`, `crossfade()`, `setFade()`, `listenMic()`.
- The layer compositor activates when `setLayer(1, ...)` is called (or `opts.layers: true` at mount).
- Keep `serialize()/applyRemote()` extended with `layers[]`.
- `EnvLayers.mount()` continues to work as before (the old file stays) but roundtable switches to `Scapelight.mount({ layers: true })`.
- **Verify:** roundtable's existing VJ session round-trips identically via the new API.

### Phase 3: Absorb the sky environment (field-sky-env)
**Goal:** Astronomical sun IBL becomes an opt-in mode.

- Port field-sky-env.js `buildEquirect()` and `refresh()` into scapelight's `setSunDirection()` / `refresh()`.
- Activates when `opts.sun: true` or `setSunDirection()` is called.
- Camera-locked dome management stays in field-sky-env.js (it's star-field specific); scapelight only absorbs the PMREM sun HDRI.
- **Verify:** `/field/` still looks identical with `Scapelight.mount({ sun: true })`.

### Phase 4: Absorb the picker + library (field-hdri)
**Goal:** The HDRI browser/picker panel and library API integration become part of scapelight's UI.

- Port field-hdri.js's picker panel, rankEnvItems, zoom/pan UI, source-size tracking into `mountUI()`.
- The library panel is built alongside env.js's existing sliders; they share the same DOM container.
- Upload flow (field-hdri's `/api/public/upload` + env.js's `uploadFn`) unify into one path.
- **Verify:** Dreamfield can replace `<script src="field-hdri.js">` with `<script src="scapelight.js">` and `Scapelight.mount(THREE, { renderer, scene, ... }).mountUI({ picker: true })`.

### Phase 5: Consolidate consumers — app.js
**Goal:** Replace the 3 duplicate HDRI loaders in app.js with Scapelight.mount().

- Replace `applyHdriToScene()` (line 10765) + `_ensurePmrem()` (line 10757) + `HDRI_PRESETS` (line 10743) with `Scapelight.mount(THREE, { renderer: builderRenderer, scene: builderScene, toast: showNotification })`.
- Replace the legacy `applyEnviroHDRI` (line 13827) and `uploadEnviroFile` (line 13838) with calls to the scapelight instance.
- The `room-hdri-set` WS schema maps to scapelight's `serialize()/applyRemote()`.
- Poly Haven presets move into scapelight's THEMES or a presets list.
- **Verify:** Dashboard builder's HDRI menu, preset grid, upload, and remote sync all work.

### Phase 6: Consolidate consumers — forge
**Goal:** Replace forge's `applyHDRIFromUrl()` + `loadCustomHDRI()` + `setEnvironment()` with Scapelight.

- Replace forge's inline RGBELoader + PMREM chain (lines 1757–1783) with `Scapelight.mount(THREE, { renderer, scene, toast })`.
- EXR support arrives automatically (no more stub message).
- The `forgeworld` WS schema maps to scapelight's `serialize()/applyRemote()`.
- Forge's RoomEnvironment preset stays in forge (it's a Three.js addon, not an HDRI).
- **Verify:** Forge World tab dropdown, upload, and MP sync all work. EXR loads correctly.

### Phase 7: Consolidate remaining consumers
**Goal:** Replace all remaining one-off PMREM/loaders with Scapelight or its lightweight stub.

- **upload-tool.js:** Replace `applyEnvironment()` with `scapelight.loadURL(url)`.
- **theater/app.js:** Replace inline gradient+PMREM with `Scapelight.mount()` using a custom theme.
- **barehands/shellcheck/loadercheck/dreamfield1/lab:** Replace `PMREMGenerator.fromScene(new RoomEnvironment())` one-liners with `Scapelight.mount(THREE, { renderer, scene, theme: 'void' })` or keep as-is (these are test/lab pages; low priority).
- **gateway/index.html:** This uses r168 ES modules — it's a different Three.js version. Leave it until the rendering upgrade roadmap addresses the r128→r168 migration, then port.
- **Ad-hoc flat backgrounds:** These (`scene.background = new THREE.Color(...)`) are not loaders and don't need scapelight. They're color choices, not environment systems.

### Phase 8: Unify the MP sync schema
**Goal:** One `env-state` contract, consumed by all three current sync paths.

- Define a versioned schema: `{ version: 1, theme, hdri, rotation, exposure, intensity, emission, bg, zoom, panU, panV, crisp, layers:[], tone, kind }`.
- `forgeworld` WS messages carry this schema (forge already broadcasts `env` in its world look).
- `room-hdri-set` WS messages carry this schema (app.js builder rooms).
- `env`/`skylayers` object-sync messages carry this schema (roundtable/aepinoia).
- Each consumer's `applyRemote()` deserialises the same schema.
- **Verify:** Two browsers on different surfaces (forge, roundtable, builder) see the same sky when one changes it.

---

## 6. File Inventory After Merge

| File | Action | Phase |
|------|--------|-------|
| `public/farmforge/lib/scapelight.js` | **CREATE** — canonical module | 1–4 |
| `public/farmforge/lib/env.js` | Keep (soft-deprecated); consumers migrate to scapelight | 1, then delete in 8 |
| `public/farmforge/lib/env-layers.js` | Keep until roundtable migrated; then delete | 2, then delete in 8 |
| `public/farmforge/lib/scapeenv.js` | Keep until consumers migrated; then delete | 1, then delete in 8 |
| `public/farmforge/lib/field-sky-env.js` | Keep until field/index.html migrated; then delete | 3, then delete in 8 |
| `public/dreamfield/field-hdri.js` | Keep until dreamfield migrated; then delete | 4, then delete in 8 |
| `public/farmforge/lib/vendor/RGBELoader.js` | Keep (vendored global for r128) | — |
| `public/dreamfield/vendor/EXRLoader.module.js` | Keep (ES module shim for r128) | — |
| `public/js/app.js` | Replace 3 loader sections with Scapelight calls | 5 |
| `public/forge/index.html` | Replace inline loader chain with Scapelight | 6 |
| `public/js/upload-tool.js` | Replace `applyEnvironment()` with Scapelight call | 7 |
| `public/theater/app.js` | Replace inline gradient+PMREM with Scapelight | 7 |
| `public/aepinoia/app.js` | Replace own `loadEquirect()` with Scapelight; keep env-layers bridge until Phase 2 completes | 2, 7 |
| `public/roundtable/index.html` | Switch `<script>` from env.js to scapelight.js | 1 |
| `public/field/index.html` | Switch to Scapelight + `opts.sun: true` | 3 |

---

## 7. Constraints

1. **No 5th of anything.** Extend env.js (the most complete module). Do not write a new environment engine from scratch.
2. **r128 globals.** THREE is a global. RGBELoader is a vendored global. EXRLoader is a dynamic ES-module import. All module code uses the IIFE pattern for browser, `module.exports` for node.
3. **Server Node 20.** The self-test block runs under `node scapelight.js` with no browser APIs.
4. **FORGE-RULES.** Forge is under separate review governance. Phase 6 requires a reviewed patch, not an autonomous edit.
5. **r168 surface (gateway).** Left alone until the rendering-upgrade roadmap addresses the version split.
6. **Each phase is independently shippable and verifiable.** No phase depends on a later phase.
7. **env-layers round-trips are lossless.** The aepinoia↔env-layers bridge (`toEnvLayers/fromEnvLayers`) must survive Phase 2 unchanged until Phase 8 unifies the schema.

---

## 8. Risks and Mitigations

| Risk | Mitigation |
|------|-----------|
| env.js's IIFE pattern conflicts with field-hdri's browser-only state | Pure helpers are extracted first; browser-only code is guarded by `typeof document !== 'undefined'` (already the pattern in env-layers and scapeenv) |
| Video texture lifecycle (pause/play on visibility) | Inherited from field-hdri's proven `videoShouldPlay()` guard |
| Two PMREMGenerators from different consumers | scapelight owns exactly one PMREM (lazy, shared). Consumers call `scapelight.loadURL()` instead of creating their own. |
| forge's RoomEnvironment preset | It's `new RoomEnvironment()` from Three.js addons, not an HDRI. scapelight offers it as a named preset, but the addon import stays in forge. |
| env-layers audio reactivity depends on `Audiobus.ctx()` | scapelight accepts an `audioBus` opt; if absent, it creates its own AnalyserNode (as env-layers does now). The `audiobus.js` singleton is plan 63 E1. |
| Video + PMREM cost (~1.3s per frame) | field-hdri's `videoIsSkyOnly()` pattern is inherited: video drives dome only, IBL stays on the last still frame. |

---

## 9. Verification Checklist (per phase)

- [ ] Phase 1: `node scapelight.js` passes all self-tests (env + field-hdri core + env-layers + scapeenv + field-sky-env). Roundtable renders identically with scapelight.js replacing env.js.
- [ ] Phase 2: Roundtable's 4-layer VJ session round-trips via `serialize()/applyRemote()`. Audio reactivity pulses layers identically.
- [ ] Phase 3: `/field/` space scene renders identical sun IBL + star domes. `refresh()` updates sun direction live.
- [ ] Phase 4: Dreamfield picker loads and applies HDRIs from `/api/public/env-library`. Zoom, pan, crisp filter all work.
- [ ] Phase 5: Dashboard builder's HDRI menu, presets, upload, and remote sync work via Scapelight.
- [ ] Phase 6: Forge World tab dropdown, upload, EXR, and forgeworld sync work via Scapelight.
- [ ] Phase 7: Upload-tool, theater, and other one-off pages work via Scapelight.
- [ ] Phase 8: Two browsers on different surfaces see the same sky when one changes it.