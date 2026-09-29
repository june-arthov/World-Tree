# CAMERA SYSTEM R&D — one camera across VR · desktop · mobile

*2026-09-03 · synthesis of the dreamfield1 camera stack, the Forge's ViewCam, and how
shipped games solve the unified-camera problem. Owner: Dr XR 🩺 lane.*

## 1. What dreamfield1 already has (the good news)

There is already **one physical camera**. `index.html`:

    const cam = new THREE.PerspectiveCamera(50, innerWidth/innerHeight, 0.01, 50000);
    const dfDolly = new THREE.Group(); earthRoot.add(dfDolly); dfDolly.add(cam);
    ren.setAnimationLoop(loop) → ren.render(scene, cam)   // flat
                               → ren.render(scene, cam)   // XR (composer bypassed)

The camera is a passenger in a dolly; every "mode" is just someone writing the camera's
transform that frame. The modes:

| mode | writer | how it moves `cam` |
|---|---|---|
| free roam | index.html follow-cam | lerp `cam` toward `__dfTarget.pos/look` |
| cockpit/third/orbit | head-rig | attaches cam to headCamera / playerRoot |
| seated | field-seat | teleports `__dfTarget` to the seat head |
| walk the deck | dreamfield1-xela | sets `cam.position` at ship anchor + walk |
| aboard | boarding / interior | parents playerRoot into the hull |
| onion camera modes | field-onion-layer | orbit/spin overrides |
| frame swap | field-disengage | re-parents the dolly geo↔helio |

So the "single camera" already exists. What is **missing** is a single *owner*, and that is
exactly what produced the spin bugs (fixed 2026-09-03): ownership was a pile of implicit
flags — `__onionCamOverride`, `__aboardXela`, head-rig `_mode`, `__compassDriving`,
`_boardingState`, `_locked`, `_pilotActive` — that each module read differently, so two
owners wrote the camera at once.

## 2. The fix — two layers, never mixed

    ┌─────────────────────────────── OWNERSHIP ────────────────────────────────┐
    │  WHO moves the camera this frame. Exactly one owner; all others yield.   │
    │  follow-cam · seat · walk-deck · head-rig · boarding · onion-mode        │
    └──────────────────────────────────┬──────────────────────────────────────┘
                                       │ writes cam transform
    ┌──────────────────────────────────▼──────────────────────────────────────┐
    │  one camera (cam, in dfDolly)                                            │
    └──────────────────────────────────┬──────────────────────────────────────┘
                                       │ reads/adapts, never owns
    ┌──────────────────────────────────▼──────────────────────────────────────┐
    │  FEEL — the Forge's ViewCam, and only ViewCam:                          │
    │  device FOV · near plane · pixel-ratio · look-sensitivity · VR foveation│
    └─────────────────────────────────────────────────────────────────────────┘

**Ownership** and **feel** are orthogonal and must stay that way. ViewCam (farmforge/lib/
viewcam.js) already mounts on the single `cam` in dreamfield1 — it adapts *how* the camera
feels (fovMul per device, near, prCap, damping, `renderer.xr.setFoveation`), never *who*
moves it. Keep that. The bug class appears the moment an owner also reaches into FOV/near
or two owners both write the transform.

Concrete: replace the flag soup with one registry.

    window.__camOwner = { name: 'follow', tick: fn }   // exactly one owner per frame
    CameraRig.claim('seat')   // returns previous owner, sets you as owner
    CameraRig.release('seat') // yields back to 'follow'

The render loop asks `__camOwner.tick(dt)` instead of checking seven flags. The existing
flags remain as read-only aliases during migration so nothing breaks.

## 3. What to take from the Forge's ViewCam (the feel layer)

viewcam.js is the model to copy, not re-invent. Four things:

1. **Per-device profile table** — `PROFILES[iphone|ipad|mobile|tablet|desktop]` with
   `{ fovMul, rotate, damping, prCap, near, foveation }`. One table, applied to the one
   camera; the scape keeps its *authored* FOV and the profile multiplies it. This is the
   whole "same scape feels right on every device" trick.
2. **Device classification is pure and node-tested** — `classifyDevice(ua, touch)` +
   `profileFor`. Move this, untouched, into dreamfield1's feel layer.
3. **VR foveation is a single line** — `renderer.xr.setFoveation(prof.foveation)`. It's
   harmless flat and kicks in under XR. dreamfield1 already benefits; just confirm no
   owner clobbers the pixel ratio after ViewCam sets it.
4. **A viewer badge + properties popover** (FOV / sensitivity / quality sliders) — the
   "Dr XR" control surface. One place for the player to adjust feel, live, per device.

## 4. What to take from multiplayer / shipped studios

From **s&box's first/third-person split** (the clearest write-up found):
- **One rig, two views by boom-distance hysteresis** — zooming the chase cam fully in
  crosses into first person, with an enter/exit band so it doesn't flicker. dreamfield1's
  head-rig already has first/third/orbit; add the hysteresis band so the switch is a zoom,
  not a toggle.
- **The viewmodel is local-only** — camera-attached, never networked, "each client makes
  its own." dreamfield1's head-rig already splits local-rig vs `makePeerRig`; the lesson
  is to formalize it with render layers.
- **Per-view exclusion via tags, not shadow flags** — hide your own body from your own
  first-person camera with a render-exclude tag, so peers still see it. In three.js this
  is `camera.layers` + object `.layers`: local viewmodel/body on a layer the local camera
  disables, peers unaffected.
- **One static source of truth** — "three consumers all poll `IsFirstPerson`; never derive
  it independently or they drift." This is the same disease as dreamfield1's flag soup:
  `__aboardXela` vs head-rig `_mode` vs boarding `getState()` all meant "first person" and
  drifted. One `__camOwner` fixes it.

From **UniversalPlayer** (Unity, "one player, every input"):
- **Most-recent-meaningful-input wins** — auto-switch M&K / gamepad / VR with no menu;
  gameplay code never branches on device. In dreamfield1 terms: the owner changes, but the
  camera and the game logic don't care whether the *input* that moved it was a mouse drag,
  a thumbstick, or a headset pose.
- **Feature parity** — every interaction raises the same event on every device. A
  "board / walk / sit / forge" action should fire the same `claim('seat')` on a phone tap,
  a key, or a VR ray.
- **The project owns the game; the package owns the player** — an event channel decouples
  input from response. The dreamfield1 equivalent is `__dfTarget` / `__camOwner`: owners
  *report* intent, the loop applies it.

From the **third-person VR thesis** (Karjalainen) — the caution: **comfort/cybersickness is
the binding constraint**, and the XR Origin (not the camera) should be the thing that orbits.
dreamfield1 already parents the camera under a dolly and drives VR via FlyMode thumbstick
locomotion — keep the orbit on the dolly, not on the raw headset pose, exactly as the
thesis recommends.

## 5. The migration plan (phased, low-risk)

1. **Phase 1 — the registry** (✅ shipped 2026-09-03). `dreamfield1-camera-rig.js`:
   `CameraRig.claim/release/owner/stack` keeps an owner stack, and the two legacy flags
   (`__onionCamOverride`, `__aboardXela`) are re-defined as accessors backed by that stack —
   every existing module's `window.__aboardXela = true` still works, but the truth now lives
   in one place. A build-tier "🎥 owner:" HUD shows the live owner + stack. Loaded early in
   index.html, before the field modules. Node self-test 8/8.
2. **Phase 2 — the loop asks one thing.** `loop()` already reads the registry-backed
   `__onionCamOverride` accessor; next is making each owner call `claim/release` explicitly
   and dropping the now-redundant inline flag writes (cosmetic, no behaviour change).
3. **Phase 3 — fold feel.** Confirm ViewCam is the only writer of FOV/near/pixel-ratio;
   add the viewer badge to dreamfield1. Move the co-pilot/secondary anchor onto a *second*
   render target (already done: dreamfield1-xela-copilot.js) rather than a main-camera mode.
4. **Phase 4 — multiplayer layers.** Render-layer split for the local viewmodel/body so
   first-person never clips and peers always see you; boom-hysteresis for first/third.

## 6. Honest scope notes

- dreamfield1 is already ~90% of a unified camera; the work is **ownership discipline**,
  not a rewrite. The spin bugs *were* the missing owner, and fixing them made the ship
  stable — the same discipline, formalized, is all Phase 1–2 add.
- The secondary camera (co-pilot) is deliberately a *separate render*, not a mode of the
  main camera — a second eye is a second camera, and that is correct, not a violation of
  "one camera." One *main* camera, plus N *instruments* that render to their own targets.

## Sources

- farmforge/lib/viewcam.js — the Forge camera system (device-adaptive FOV/near/pr + foveation).
- public/dreamfield1/index.html — the single-camera render loop + XR + dolly.
- public/dreamfield1/dreamfield1-head-rig.js, field-seat.js, dreamfield1-xela.js,
  dreamfield1-xela-boarding.js, field-disengage.js, dreamfield1-xela-copilot.js — the owners.
- s&box Field Guide: first-person viewmodel + third/first split (render-exclude tags,
  local-only viewmodel, single FP state).
- Unity UniversalPlayer (lejeanf): one player every input, most-recent-input-wins, event
  channels, feature parity.
- Karjalainen, *Designing a Camera System for a Third-Person VR Game* (theseus.fi) — XR
  Origin orbits, comfort/cybersickness as the constraint.
- generalistprogrammer.com game camera systems guide — virtual cameras, state-driven
  switching, separate pos/rot smoothing, dead zones.
