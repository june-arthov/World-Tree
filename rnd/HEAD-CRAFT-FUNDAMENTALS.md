# HEAD CRAFT — the fundamentals of camera · face · head · FaceForge

*2026-09-03 · the canonical layer stack. One hierarchy, one camera, one face, one
composer. This is the "concepts" side; the code it names is the "fundamentals" side.*

## The five layers, bottom to top

    ┌────────────────────────────────────────────────────────────┐
    │ 5. COMPOSER — FaceForge                                    │
    │    the surface where Percy's head is BUILT                 │
    │    /polywog/faceforge.html  +  server/services/faceforge-bridge.js
    ├────────────────────────────────────────────────────────────┤
    │ 4. FACE — the living skin                                  │
    │    webcam → CanvasTexture → face-plane on the head         │
    │    facecam.js → dreamfield1-face.js (face-plane on head)   │
    ├────────────────────────────────────────────────────────────┤
    │ 3. GLTF HEAD — the skull                                   │
    │    the head model (helmet GLB, CC4 bone-driver .face.json) │
    │    public/dreamfield1/dreamfield1-avatar.js (GLB scene 1bd46c3f)
    ├────────────────────────────────────────────────────────────┤
    │ 2. HEADSET — OpenXR                                        │
    │    the XR headset pose is just another camera OWNER        │
    │    dreamfield1-headset.js (one XR owner)                   │
    ├────────────────────────────────────────────────────────────┤
    │ 1. CAMERA — the single eye                                 │
    │    one camera, one owner per frame                         │
    │    dreamfield1-camera-rig.js (owner)  +  headCamera        │
    ├────────────────────────────────────────────────────────────┤
    │ 0. ROOT NODE — the identity anchor                         │
    │    playerRoot → bodyRig → headJoint → {headCamera, headMesh, augSlots}
    │    public/dreamfield1/dreamfield1-head-rig.js              │
    └────────────────────────────────────────────────────────────┘

## The one canonical hierarchy

The whole stack hangs off ONE root node. dreamfield1-head-rig.js defines it; every
consumer (avatar, crew peers, gate, camera) reads the same grammar:

    playerRoot   — identity / the thing that moves and is synced
      └ bodyRig     — the visible body (avatar, helmet GLB mount)
         └ headJoint  — neck pivot (offset 0, 0.12, 0)
            ├ headCamera — the eye (child PerspectiveCamera)
            ├ headMesh   — the head/helmet (visible in third, hidden in first)
            └ augSlots   — antenna / wings / mask / hands (per-harness augments)

This is the "root node → camera → head" triad in one place. No other module re-creates
it; peers get the same shape via `makePeerRig()`. The CAMERA-LAYERS manifest in the same
file names the render layers for root/camera/mesh.

## The layers, honestly

- **Root node (0)** — the identity anchor. `playerRoot` is the object that moves and is
  synced across the field; everything else is a child. This is what the gate spawns, what
  crew peers mirror, what the seat parents, and what boarding re-parents into XELA's hull.
- **Camera (1)** — one camera, one owner per frame. `dreamfield1-camera-rig.js` (built
  2026-09-03) is the owner registry: `claim/release` keep a stack, and the legacy flags
  (`__onionCamOverride`, `__aboardXela`) route through it as accessors. `headCamera` is the
  first-person eye; the follow-cam, seat, walk-deck, and onion modes are all owners.
- **Headset (2)** — OpenXR. The headset pose is just another owner of the SAME camera —
  no separate camera, no fork. Consolidated 2026-09-03 into `dreamfield1-headset.js`: it
  enables the XR shell, mounts FlyMode + controller/hand indicators on `sessionstart`,
  claims/releases the camera as owner `'xr'`, and its `render(dt)` draws the XR frame
  (skipping the flat follow-cam path).
- **GLTF head (3)** — the skull. The head model loads as GLB under `bodyRig`
  (dreamfield1-avatar.js, helmet scene `1bd46c3f`), and Percy's face carries a CC4
  bone-driver sidecar (`public/forge/npc/percy.face.json`, `<model>.face.json` pattern in
  forge/index.html).
- **Face (4)** — the living skin. `farmforge/lib/facecam.js` is sovereign (getUserMedia +
  client-side ML, no data leaves the browser): webcam → processing canvas → CanvasTexture,
  with effects `raw` / `frame` (radial window) / `cutout` (MediaPipe selfie segmentation).
  Wired into dreamfield1 2026-09-03 via `dreamfield1-face.js` — mounts Facecam (consent-
  gated) and maps its texture onto a face-plane parented to the head-rig's bodyRig, so the
  avatar's helmet wears your face. Camera off by default; `window.__face.start/stop/toggle`.
- **Composer (5)** — FaceForge. `/polywog/faceforge.html` (the build surface: device
  bridge, emotion/stage/needs/audio, compass aim, KIDU export, vector pen) relayed to the
  ESP32 by `server/services/faceforge-bridge.js` (rooms `faceforge-device` ↔
  `faceforge-ui`, HTTP fallback `/api/faceforge/*`). The ESP32 is Percy's *physical* head;
  FaceForge is the surface that composes it.

## What is already fundamental (built)

- head-rig.js — root node + camera + head mesh in one canonical hierarchy.
- camera-rig.js — the single camera owner (this session).
- headset.js — the XR owner, consolidated from scattered index.html (this session).
- facecam.js — the face pipeline, node-tested.
- face.js — the face-plane wiring: webcam → head (this session).
- faceforge-bridge.js — the composer relay, wired into server/index.js.

## The honest gap (now closed)

The **headset (OpenXR) layer was scattered across index.html** — XR enable, `sessionstart`
handlers (FlyMode, controller + hand indicators), the `isPresenting` loop branch, and
ViewCam's foveation were separate inline blocks. Consolidated 2026-09-03 into
**`dreamfield1-headset.js`** — one module that enables the XR shell, wires sessionstart/end,
mounts FlyMode + controller + hand indicators on entry, and claims/releases the camera as
owner `'xr'` via CameraRig (so the "🎥 owner:" HUD reads `xr` while presenting). Its
`render(dt)` draws the XR frame and returns true, so the loop's flat follow-cam path is
skipped — the headset pose is now a first-class owner of the SAME camera, no fork. Verified
in `tools/smoke-dreamfield1.js` (mount + flat/presenting render paths).

## Slop cleaned (this session)

- 60 `server/**/*.bak*` backup files removed (3 tracked + 57 untracked).
- accidental empty file `!` removed.
- `.claude/skills/watch/scripts/__pycache__/` removed.
- `attic/` left intact — it is a deliberate (untracked) archive, not slop.
