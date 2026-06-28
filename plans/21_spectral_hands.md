# 21 — SPECTRAL HANDS & WebXR hand systems (+ the honest Unity verdict)

Forge the **power blue spectral hand** for WebXR, with **auto-detection of handtracking vs
controllers** in every scape — and set the record straight on Unity.

## ═══ GROUNDED — shipped ═══
- **Continuous hand auto-check** (`scapecheck` v3): polls input mode every 3s while in VR and
  toasts on **handtracking↔controller switches** mid-session — not just on entry. All scapes.
- **`lib/spectralhands.js`**: rides `renderer.xr.getHand(i)`'s auto-positioned joint Object3Ds
  (three handles the coordinates) and attaches a **glowing blue sphere per joint + bright
  fingertips** — a living spectral hand when hand-tracking is active; controllers fall back to the
  scape's ray (additive). Mounted on the dolly in all 5 spine scapes.
- **`lib/handtest.js`** (earlier): measured capability baseline (joints/buttons/axes/handedness).

## ⚠️ The Unity verdict (honest)
**Unity Asset-Store OpenXR kits + demo scenes do NOT port into our stack.** Unity is a separate
C#/IL2CPP engine; a "Unity WebXR" project compiles to a **standalone WebGL build** (its own
megabyte app + canvas), not a Three.js module you can drop into a scape. You can't lift a Unity
hand-interaction kit's prefabs/scripts into `r128`. Options if Unity is ever wanted: ship a
*separate* `/unity-<x>` standalone build (its own page, like Duke's lens is its own stack) — never a
blend. **The right lane for us = native WebXR + Three**, which this plan forges.

### Real open resources for OUR stack (the correct "kits")
- **Native WebXR Hand Input API** — `XRHand` (25 `XRJointSpace`s), `frame.getJointPose` — what
  spectralhands uses (via three's getHand). No download needed; it's the platform.
- **three.js webxr examples** — `webxr_vr_handinput*` (sphere/profile/cube hand models), the
  pinch/grab patterns. Reference, not import (newer-three).
- **Open hand GLBs** — Quest/Oculus + Meta provide hand meshes; any rigged hand GLB loads via our
  GLTFLoader if we want a skinned hand instead of joint-spheres.
- **WebXR Input Profiles** (immersive-web/webxr-input-profiles) — controller models/mappings.

## ⏭ The ralph plan (SH)
- **SH1 — joint spheres** ✅ (spectralhands, this pass).
- **SH2 — bones + pinch glow.** Draw lines between joints (skeleton) and brighten on pinch
  (thumb-tip↔index-tip distance) → a reactive spectral hand. *(cold-ish; headset to tune.)*
- **SH3 — peer finger-sync.** Send a few key joints (wrist + 5 fingertips) over the `xr.h` field so
  PEERS see your fingers, not just a controller point. Bandwidth-bounded (6 pts/hand). *(net +
  avatar upgrade; 2-client verify.)*
- **SH4 — skinned hand GLB.** Optional: a rigged hand mesh driven by joints instead of spheres
  (prettier; heavier). *(isolate-first.)*
- **SH5 — IK arms / lip-sync** (the `agent-drxr-avatar-rig` backlog) — forearms from
  wrist+elbow-hint; voice-driven jaw. *(NORTH.)*

## The law
Native WebXR + Three only · handtracking auto-detected, controllers always work · additive (never
break the controller path) · don't pretend Unity merges · verify in-headset before calling the
render "done."

Scrolls: `lib/{spectralhands,handtest,scapecheck,avatar}.js`, memory `agent-drxr-avatar-rig`,
`20_devterm_dreamball`.
