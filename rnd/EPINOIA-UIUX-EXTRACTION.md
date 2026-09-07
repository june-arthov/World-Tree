# AEpinoia — Full UI/UX + Camera Extraction Spec

Source: `aetherpunk108/epinoia` (live at https://myscape.fun/epinoia/). This is a
hand-extraction of every system on the SkyDome "scape" page — the 9-layer onion
composer — plus the camera rig, media-composition engine, and upload tooling, so
the best parts can be ported into myscape / dreamfield.

Repo paths below are relative to the AEpinoia repo root. The SvelteKit front door
is thin (`src/routes/<route>/+page.svelte`); all real behavior lives in
`src/lib/skydome/` (the extracted engine) and `src/features/` (phase slices).

---

## 1. The whole-page layout (SkyDome route)

`src/routes/skydome/+page.svelte` is pure markup + one `onMount` that dynamic-imports
`$lib/skydome/engine.js` and calls `mount()`. The DOM skeleton:

```
<header id="topbar">          center = mode buttons, left = scene/nav, right = feature buttons
<aside id="outliner">         left rail: HDRI + 9 layer rows + add-item palette + import mount
<aside id="props-panel">      right rail: context properties (item/light/opensky/wire/camera)
<div id="layer-rings">        bottom-left: SVG concentric dial (9 layer rings + HDRI ring)
<div id="timeline">           bottom: play/stop, keyframe, ruler, tracks, playhead
<div id="three-container">    the Three.js canvas (inside-dome view)
<div id="drop-overlay">       drag-and-drop target ("Drop onto Layer N")
<div id="composition-mount">  DREAMFORGE composition HUD injection point
```

The core visual conceit: **you stand at the center of a sphere and arrange media on
9 concentric "onion-skin" wireframe domes around you.** Layers are the metaphor for
depth; each layer is a wireframe sphere at a fixed radius.

---

## 2. Camera system (the crown jewel)

### 2.1 Inside-dome orbit (default)
`src/lib/skydome/core/scene-bootstrap.js` → `setupThreeJS()`

- `PerspectiveCamera(70, 1, 0.1, 500)`, camera positioned at `(0, 0, 0.1)` — **inside** the dome.
- `OrbitControls` (three/addons), configured:
  - `enablePan = false` (you're at center; only look-around)
  - `rotateSpeed = 0.5`, `zoomSpeed = 0.5`
  - `minDistance = 0.1`, `maxDistance = 10` (tight — can't leave the shell)
  - `target = (0,0,0)`
- Renderer: `ACESFilmicToneMapping`, exposure 1.0, clear color `0x060612`, pixelRatio capped at 2.
- Lights: `AmbientLight(0xffffff, 0.4)` + cyan `PointLight(0x00e5ff, 0.6, 200)` at center.
- Ambient star field: 2000 points scattered r 170–200, color lerp cyan→violet, additive.

### 2.2 Free-roam toggle (hotkey V)
`src/lib/skydome/input/input-modes.js` → `toggleFreeCam()`

Two-state camera swap, cleanly reversible:
- **Enter free-roam:** snapshot `_insideCam = {pos, target}` → pull camera 180 units
  back along look direction, elevate +80 → unlock `enablePan=true`, `minDistance=1`,
  `maxDistance=600`, `zoomSpeed=1.2`, `rotateSpeed=0.8`, look at dome center.
- **Return inside:** restore snapshot → re-lock (`pan=false`, `minDistance=0.1`,
  `maxDistance=10`, speeds 0.5).

This is the reusable pattern: one `controls` instance whose constraint set is
swapped, plus a stored pose for return.

### 2.3 Cinematic CameraRig (ECLIPSE phase)
`src/features/eclipse/camera-rig.js`

- 5 rig types: `orbit`, `dolly`, `crane`, `fly` (fly-through), `static`.
- **Keyframe system:** each keyframe = `{time, position, target, fov, dofFocus, dofAperture}`.
- **Path interpolation:** surrounding-keyframe lookup + **smoothstep** easing between
  `position`, `target`, and `fov` (fov lerp via `THREE.MathUtils.lerp`).
- **Path visualization:** `CatmullRomCurve3` through keyframes, drawn as a
  magenta `THREE.Line` (50 samples) — you see the camera path in the scene.
- **Orbit mode:** continuous auto-orbit (radius/height/speed sliders).
- **DOF:** focus-distance + aperture settings (wired to post-FX depth-of-field).
- `serialize()` / `restore()` — full camera-preset persistence.
- `buildPanel()` renders a dynamic properties panel (sliders per rig type) — a good
  template for "context-driven form UI".

### 2.4 Focus-orbit fly (hotkey F / Escape)
`src/lib/skydome/engine.js` lines ~2751–2773

`_focusOrbit = { flyT, flyDuration, flyFrom, flyTo, targetFrom, targetTo, preCam }`.
Each frame: `flyT += dt/flyDuration`, smoothstep, then `camera.position.lerpVectors(...)`
+ `controls.target.lerpVectors(...)`. On fly-back completion it restores the full
controls constraint set from `preCam`. This is a clean "fly camera to a target then
orbit it" tween you can lift verbatim.

### 2.5 Spherical math helpers (needed by every placement)
`src/lib/skydome/core/layer-manager.js` bottom

- `sphericalToCartesian(theta, phi, r)`, `cartesianToSpherical(v)`
- `createSphericalPatch(theta, phi, angW, angH, radius, segs)` — UV-mapped curved
  quad on the sphere surface, inward-facing normals, for large media that need to
  curve to the dome.

---

## 3. The 9-layer onion composition

`src/lib/skydome/core/layer-manager.js` + constants in `core/dome-state.js`

| idx | name | color | radius |
|-----|------|-------|--------|
| 0 | CORE | #ff4466 | 15 |
| 1 | INNER | #ff6a00 | 25 |
| 2 | NEAR | #ffd740 | 35 |
| 3 | MID | #00ff88 | 50 |
| 4 | PRIME (default) | #00e5ff | 65 |
| 5 | OUTER | #448aff | 80 |
| 6 | FAR | #7c4dff | 100 |
| 7 | DEEP | #b388ff | 125 |
| 8 | HORIZON | #e040fb | 155 |
| — | HDRI shell | (outer) | 200 |

- `createDomeLayers()` builds 9 `SphereGeometry(radius, 32, 24)` wireframe meshes,
  `MeshBasicMaterial({wireframe:true, side:BackSide, transparent:true})`, opacity
  0.12 (active) / 0.03 (inactive), hidden by default (grid toggle).
- **The lockstep sync** — `setActiveLayer(i)` updates **four** surfaces at once:
  1. sphere opacities (3D),
  2. `#layer-indicator` HUD text + color,
  3. `#ring-svg` SVG dial circle,
  4. `.outliner-layer[data-layer]` row highlight.

  This 4-way lockstep is the key pattern worth reusing: one state mutation drives
  every representation of that state consistently.
- **Layer ops:** `setLayerVisibility`, `setLayerWireframe`, `rotateLayer` (rotates
  every item's theta + re-positions), `clearLayer`, `exportLayer` (JSON download),
  `importLayer` (JSON upload, re-creates items via injected `addItem`).
- **Ring-SVG dial** (`setupLayerRings`): concentric SVG circles r=`10 + i*9` (+ HDRI
  outer ring r=95), click = select layer. A cheap, beautiful layer-selector UI.

---

## 4. Media composition — items on the onion

`src/lib/skydome/items/` — the item engine + per-type renderers.

- **Item types:** `text`, `note`, `code`, `color`, `image`, `video`, `link`, `3d`
  (icons in `TYPE_ICONS`, dome-state.js).
- **Renderer registry** (`items/renderers/index.js`): `RENDERERS` maps `type` →
  `{frameless, framed}` canvas-2D draw functions. Unknown types fall back to text.
- **Two render passes:** frameless (bare) and framed (card with title bar) — media
  placeholders are drawn on a canvas, the real image/video loads async in
  `item-engine.js` (`createItemCanvas`).
- **Placement:** each item has `{theta, phi, scale, layerId}`; position =
  `sphericalToCartesian(theta, phi, LAYER_RADII[layer])`, mesh `lookAt(0,0,0)` so
  content always faces the viewer at center.
- **Blend modes** (`BLEND_MODES` in dome-state.js): `normal`, `screen` (additive),
  `multiply`, `subtract`, `overlay` (custom DstColor/SrcColor), `add-soft`
  (SrcAlpha/One). `applyBlendMode()` maps them to Three.js material blending —
  this is the "media composition" onion-layering: media blends like Photoshop layers.
- `item-engine.js` (1114 LOC) also handles: hover highlight, inline video playback,
  alpha mask, focus orbit hook, label sprites.

---

## 5. Media upload tools

- **File-drop dispatcher** (`src/lib/skydome/input/file-drop.js`): a **data-driven
  route registry** — `registerDropRoute({test(file), handle(file)})`; on drop, walk
  routes, first `test()` match wins. Drag overlay via `dragCount` enter/leave
  bookkeeping. This is the cleanest "extensible drop handler" pattern in the repo.
- **Import panel** (`src/features/import/import-panel.js`): lists uploaded models
  from `GET /api/imports` (Python sidecar returns `{files:[{name,size,modified,format,url}]}`).
- **3D file import** (`src/features/import/file-import-3d.js`): GLB/GLTF via
  `GLTFLoader`, plus FBX/STL/PLY. `_setup3DAnimMixer` wires `THREE.AnimationMixer`.
- **Focus viewer** (`src/features/import/focus-viewer-3d.js`): isolated orbit viewer
  for inspecting an imported model.
- **HDRI upload** (`src/lib/skydome/core/hdri-shell.js`): environment sphere +
  custom shader + 22-control panel (intensity, exposure, contrast, saturation, tint,
  rotation XYZ, blur, bloom, flip) + `uploadHDRI()` (RGBELoader).
- **Python sidecar** (`server/aepinoia_server.py`, port 3180): `POST /upload`
  (multipart → `assets/3d/imports/`), `GET /api/imports`, `WS /ws/blender` +
  `/ws/browser` (relay), static `core/` + `ui/styles/` + `assets/`.

---

## 6. Panels, HUD & interactions

- **Topbar** (`src/lib/skydome/ui/topbar-mount.js`, 879 LOC): mode buttons
  (place/move/rotate/scale/bridge) + freecam/focus/grid/labels/wires/opensky,
  runtime-injected feature buttons, scene-menu dropdown, ambient popovers.
- **Outliner** (`ui/outliner.js`, 377 LOC): layer list + wire-connection list +
  Open-Sky item list + light list.
- **Properties panel** (`ui/properties-panel/`): per-context forms —
  `item-props` (657), `opensky-props` (455), `wire-props` (183), `light-props` (108).
- **Timeline** (`ui/timeline-shim.js`, 199 LOC): play/stop/keyframe/ruler/tracks/
  playhead; defers to full Timeline4D when present.
- **Composition HUD** (`integrations/composition-hud.js`, 311 LOC): the DREAMFORGE
  5-stage "progressive encapsulation" pipeline (composition tabs + nesting engine).
- **Command palette** (`src/features/lattice/command-palette.js`): Ctrl+K fuzzy
  search launcher.
- **Mode hotkeys** (`input/input-modes.js`): P place, G move, R rotate, S scale,
  B bridge, V freecam, F focus-orbit, W wire toggle, Esc unfocus/cancel,
  Del/Backspace delete.

---

## 7. Design system (lift this whole)

- Signature: **cyan `#00e5ff`**, accent **violet `#b388ff`**, dark `#0a0a1a` /
  `#060612`, warn gold `#ffd740`, danger `#ff4466`, magenta `#e040fb`.
- Phase metaphor: 30 "phases" (SPARK/EMBER/FLAME/STAR/NOVA/GENESIS/NEXUS/ORACLE/
  MIRROR/COMPASS/AURORA/ZENITH/PRISM/TITAN/CRUCIBLE/ECLIPSE/CIPHER/HORIZON/VESSEL/
  ODYSSEY/AETHER/CITADEL/APERTURE/STARDUST/LATTICE/CHIME/DREAMSEED/SIGILLUM/BAZAAR/
  PULSE/SONANCE/MERIDIAN/LOOM) + "tracks" per phase — a mythologically-resonant
  taxonomy that doubles as the code's feature-grouping.
- `TYPE_ICONS` emoji glyph set, holographic HUD styling, scanlines, corner brackets,
  Orbitron-style mono labels, additive glow blending everywhere.

---

## 8. Architecture worth copying

- **DOME singleton** (`core/dome-state.js`): one plain mutable object (`window.DOME`
  alias) holds scene/camera/renderer + all layer/item state + every feature-slice
  handle. 41 contractual `PUBLIC_SLOTS` frozen Set acts as "documentation-as-code".
- **Seam extraction + DI:** engine.js (3172 LOC) was decomposed into ~20 modules
  under `src/lib/skydome/{core,input,ui,items,persistence,integrations}`. Each module
  exposes a `wireXxxDeps(deps)` injector so no module imports engine.js back (no
  reverse deps). This is the cleanest big-file-split pattern here.
- **Render loop** (`core/render-loop.js`): ticker registry — features register
  `registerTick(name, fn)`, one frame driver calls them in a documented order
  (controls.update → timeline → physics → focus-orbit tween → render).
- **Telemetry** (`core/percy-log.js`): 33ms-flush event buffer.
- **Persistence** (`persistence/save-load.js`): localStorage keys
  `aepinoia-skydome` (autosave), `aepinoia-scene-<name>`, `aepinoia-recents`.

---

## 9. Porting priorities (what to extract first)

1. **Camera: free-roam toggle + focus-orbit fly + CameraRig keyframes** — the most
   reusable, self-contained, and visually impressive. Files: `input-modes.js`
   (toggleFreeCam), `engine.js:2751` (focus tween), `eclipse/camera-rig.js` (rig).
2. **9-layer onion + 4-way lockstep sync** — the defining metaphor. Files:
   `core/layer-manager.js`, `core/dome-state.js` (constants), the ring-SVG dial.
3. **Renderer registry + blend modes** — media-as-Photoshop-layers. Files:
   `items/renderers/*`, `BLEND_MODES`/`applyBlendMode`.
4. **File-drop route registry** — the extensible upload handler. File:
   `input/file-drop.js`.
5. **Design system + HUD styling** — `ui/styles/*.css` (6 files) + the color tokens.
