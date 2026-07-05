# Plan 50 — VR Interaction Depth: buttons, wrist sub-palette, the terminal in VR, and post-FX

> Mark, in the roundtable on a headset: the devterm terminal shows on desktop but is invisible in VR; the
> A/B/X/Y controller buttons do nothing; the blue spectral hands want a **two-finger pinch on the left
> wrist** to open a sub-palette of dev options; and post-FX (bloom / emission layers) should reach VR via
> an **👁 eye** entry in the palette. Build on what exists — don't multiply engines.
> Ties [[roundtable-scene]] [[hand-wrist-scenefolders-plans]] (plan 25 Living Hand) [[unified-input]]
> [[passthrough-mr-mode]] [[rendering-upgrade-roadmap]].

## What already exists (reuse, don't rebuild)
- **Controllers**: `setupXR()` binds trigger (`selectstart`) + grip (`squeezestart` → wrist palette). Face
  buttons A/B/X/Y are unused `gamepad.buttons[4]/[5]` per hand.
- **Hands**: `handinput.js` (plan 25 HW1) already classifies pinch/grab/point from the 25-joint WebXR hand
  and fires `pinchstart/pinchend` with `e.joints` + `e.hand`. `spectralhands.js` draws the blue hands.
- **Wrist palette**: `wristpalette.js` (HW2) — the carousel; `WristPalette.mount({host,items,onSelect})`.
- **Terminal**: `liveterm` = `CSS3DLayer` of `/devterm/` (DOM — invisible in immersive VR). `xterm3d.js`
  mirrors that iframe onto a WebGL surface (VR-visible) but only mounts if the iframe capture is available;
  `vrkeys.js` = the 3D keyboard. `devpanel.js` = a fallback dev panel.
- **Post-FX**: `lens.js` — bloom + fisheye + chromatic aberration + a 👁 View panel, but it **bypasses in
  VR** (EffectComposer and WebXR's per-eye render loop don't compose).

## The phases

### V1 — A/B/X/Y button actions (the fastest win)
Poll `session.inputSources[*].gamepad.buttons` each frame (like `xrFly` already reads axes), with
rising-edge detection. Map, per the app's conventions + `controller-indicators` labels:
- **A / X (button 4)** = SELECT / confirm (mirror trigger) — a reliable primary that isn't the trigger.
- **B / Y (button 5)** = the **wrist palette** toggle (same as grip) — a second reliable summon.
- Thumbstick press (button 3) = recenter / stand (optional).
Show the bindings on `controller-indicators`. Peer-visibility rides the existing input mode field.
*Buildable + shippable now; can't headless-verify VR — Mark confirms on the headset.*

### V2 — the wrist sub-palette (two-finger pinch on the left wrist)
A gesture on `handinput`: on `pinchstart` from the RIGHT hand, if the pinch point is within ~6cm of the
LEFT hand's **wrist joint**, open a **secondary palette** anchored at the left wrist (a "watch face").
- New lib `wristmenu.js` (or a `mode:'sub'` on wristpalette) — a small radial of **dev options**
  (👁 Post-FX · 🎛 Settings · 🩺 Diagnostics · 🔧 to-develop slots) distinct from the main carousel.
- Pure helper: `nearWrist(pinchPos, wristJoint, cm)` (node-testable). Reuse `handinput` joints + `chime`
  + `haptics` for the confirm buzz. Flatscreen fallback: a keybind opens the same menu.

### V3 — the terminal, visible in VR (fix the real gap)
The CSS3D `liveterm` can't render in immersive VR; `xterm3d` is the intended VR surface but is brittle
(iframe→texture). Make the 🖥 palette entry reliably show a terminal in VR:
- **V3a** — ensure `xterm3d` mounts + the palette `term` path opens it + `vrkeys` in VR (audit the guards:
  it currently requires `liveterm` + `wt_tl2!=='off'`). Verify the iframe→texture actually paints.
- **V3b** — if the iframe mirror is unreliable, render a **VR-native terminal panel**: a WebGL plane that
  shows the devterm output via the bridge (`/api/merlin/*` or the triangle) + `vrkeys` for input — no
  iframe. Simpler, always-visible in VR. Type with the 3D keyboard; Enter sends.
- Put **🖥 Terminal** clearly on the wrist palette so it's one grip-press away.

### V4 — post-FX in VR + emission layers (the 👁 eye — R&D)
`lens.js` bypasses in VR because `EffectComposer` doesn't run under WebXR. VR bloom/emission needs a
different path. Add an **👁 eye** entry to the palette that, in VR, drives what IS possible:
- **Now**: emissive material intensity + tone-mapping exposure + env IBL strength (real, cheap, per-object
  "emission layers" glow) — a VR-safe 👁 panel wired to `env`/material `emissiveIntensity`.
- **R&D**: true VR bloom — options to evaluate: (a) selective/threshold emissive + a lightweight additive
  glow pass compatible with `setAnimationLoop`, (b) `THREE` layers + a per-eye bloom that respects
  `xr.isPresenting`, (c) MToon/backlight tricks. Log the trade-offs; ship the cheap win first.

## R&D phases to track (Mark: "add that to rnd phases")
Append to the rendering R&D log ([[rendering-upgrade-roadmap]] / `rnd/`): **"VR Post-FX & Emission"** —
WebXR-compatible bloom/emission is unsolved on r128+EffectComposer; phased as V4 (cheap emissive/exposure
now → selective-bloom experiment → per-eye pass). Sibling to the splat/Eevee/IBL line.

## Build order + safety
V1 (buttons) → V2 (wrist sub-palette) → V3 (VR terminal) → V4 (👁 post-FX). Each: reuse the named lib,
null-guard engine globals, gate UI to the room, node-test the pure helpers, and **Mark verifies in the
headset** (VR can't be headless-checked). Client-only where possible; no `web/`; keep the gate green.
