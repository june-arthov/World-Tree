# VR Paint & Sculpt Tools — R&D (Open Brush · Tilt Brush · Gravity Sketch · Vermillion · Kingspray)
*World-Tree / dreamballz.com · making the Forge/Dreamfield a WebXR art studio · researched 2026-07-21*

Goal: bring Tilt-Brush / Gravity-Sketch-class VR painting & sculpting to our browser splat/volume engine.
Primary reference: **Open Brush** (icosa-foundation/open-brush) — the open-source Tilt Brush successor
(Unity/OpenXR, MIT-ish). We steal *concepts*, not code (it's Unity; we're WebXR/Three.js).

## The core architectural lesson (adopt this)
Open Brush decouples the **stroke path** (sampled position + orientation + pressure/size per knot) from the
**generator** (the strategy that turns the path into geometry + shader). "Splat, tube, ribbon, particle,
hull" are just interchangeable generators over one path. **Our engine already fits** — a splat brush is one
generator alongside our PBR tube/ribbon and SDF/cloud volumes. Formalize a shared `Stroke` (knots with
pos/quat/pressure) that any generator consumes.

**Brush *property flags* (orthogonal toggles, not new brushes):**
- **animated** → a stroke whose generator is time-parameterized ⇒ folds into our **4D timeline**.
- **audio-reactive** → a global WebAudio `AnalyserNode` FFT uniform driving splat scale/emissive (mic or a
  loaded audio file; the browser can't tap system audio like Tilt Brush).
- **self-lit / emissive** → per-splat emissive (we have glow/metal — extend).

**Tools are a MODAL LAYER over the trigger** (not brushes): eraser · dropper · selection · mirror ·
straightedge · teleport · fly. The paint-hand trigger is reinterpreted by the active tool.

## The crown-jewel VR UX (highest leverage)
**Off-hand floating palette:** attach the colour/brush/tool panels to the *non-dominant* controller's
`gripSpace` (a Three.js UI panel in 3D), and **raycast-pick** with the dominant "paint" hand. This is Open
Brush's flagship interaction and it ports cleanly to WebXR. Everything else hangs off it.

## Signature steals from the others
- **Tilt Brush** — audio-reactive mode (one global toggle) · mirror that **snaps** (15°/axes) and docks.
- **Gravity Sketch** — **two-handed grab-to-scale/rotate** the whole artwork (both grips: distance Δ = scale,
  relative orientation = rotate) · a **spatial Layers palette** (grab objects into layer boxes) · a
  consistent-thickness "clean pass" stroke.
- **Vermillion** — a **3D mixing palette** (blend colour/material before painting) · **wet-on-wet on-canvas
  blending** (extend our smudge to average neighbouring splat colours) · pressure shapes *material*, not
  just opacity.
- **Kingspray** — **cap presets** (named footprint profiles skinny→fat, soft→hard for hose/spray) ·
  distance-to-surface modulates footprint/density + drips · **projector/stencil** reference plane to trace.

## WebXR feasibility (Three.js, today)
Each controller exposes `XRInputSource.gamepad` (via webxr-input-profiles) + a `gripSpace`:
- **trigger `buttons[0].value` (0–1) = pressure** (proxy; no true stylus force) — drives splat size/opacity.
- **grip `buttons[1]`** → grab/transform. **thumbstick `axes[2,3]`** → size scrub, panel paging, fly.
- **off-hand panel on gripSpace + raycast pick** ✓ · **two-handed grab-to-scale** ✓ · **radial menus** ✓ ·
  grip quaternion = free tilt for anisotropic splats ✓.
- Limits: no rich haptics, no system-audio capture, tighter perf (favour GPU-instanced splats, no per-frame
  CPU re-tessellation), controller-profile fallbacks (Quest/Index/WMR).

## Where we already are
✅ splat / hose / spray / smudge / PBR tube+ribbon / SDF volume / cloud+fire generators · pressure+tilt ·
anisotropic hair splats · 4D timeline + darkroom · **VR trigger paint at the controller tip** (just shipped
in the Forge palette). Gaps below.

## Phased roadmap (ranked — implement in this order)
1. **Off-hand floating palette** — mount the palette panel to the off-hand gripSpace + raycast pick. *Unlocks all VR UX.*
2. **Teleport + fly locomotion** — thumbstick fly + point-to-teleport (a room-scale splat scene is unnavigable without it).
3. **Two-handed grab-to-scale/rotate** the whole artwork (Gravity Sketch).
4. **Tools-as-modal-layer + Selection** — one trigger reinterpreted by the active tool; select/duplicate/move splat strokes as groups.
5. **Straightedge** — two-point straight splat line, thumbstick direction-lock (cheap, big precision win).
6. **Grabbable + snapping + throwable mirror** (upgrade our symmetry).
7. **Cap/profile presets** for hose/spray (Kingspray); distance-to-surface modulates density.
8. **3D mixing palette + smudge-as-wet-blend** (Vermillion).
9. **Spatial layers palette** (Gravity Sketch) — ties into 4D timeline tracks.
10. **Projector/stencil reference plane** (Kingspray) — pairs with the Corel darkroom.
11. **Audio-reactive flag** (Tilt Brush) — WebAudio FFT uniform → splat scale/emissive.
12. **Dropper** — eyedrop brush+colour+size from a stroke or reference image.

## Sources
Open Brush: https://github.com/icosa-foundation/open-brush · brushes: docs.openbrush.app/user-guide/brushes/brush-list ·
tools: docs.openbrush.app/.../tools-panel · WebXR input: immersive-web.github.io/webxr-input-profiles ·
Gravity Sketch · Vermillion · Kingspray (see research notes).
