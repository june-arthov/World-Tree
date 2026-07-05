# Plan 51 — Unified VR interactor: one target-ray + select for controllers AND hands

> From the R&D (`rnd/VR-INTERACTION-STANDARDS.md`): our VR UI is mode-fragile because it leans on
> `gamepad.buttons` (controller-only) + a tiny controller-mounted wrist node, while the WebXR standard is
> **one `targetRaySpace` + one `select` event** for every source (trigger OR pinch), pointing a **laser +
> reticle** at **flat panels**. Rebuild on the standard so it "just works" like every other headset app.
> Ties [[unified-input]] [[roundtable-scene]] [[hand-wrist-scenefolders-plans]].

## P1 — `xrpointer.js` (the keystone: universal laser + reticle + select)
A reusable lib. `XRPointer.mount(THREE, { renderer, scene, camera })` → `{ register(mesh, onSelect), update(), unregister, setEnabled }`.
- Each frame, for every `session.inputSources[i]`: read its **`targetRaySpace`** pose (via
  `renderer.xr.getController(i)` which IS the target-ray space in three.js), draw a **laser** + a **reticle**
  at the first hit against registered meshes; track **hover** (highlight the hovered mesh).
- On the source's **`select`** event (fires for controller trigger AND hand pinch), fire `onSelect` for the
  hovered mesh. NO `gamepad.buttons` dependency.
- Works identically for controllers and hands (hands expose the emulated ray + fire select on pinch).
- Pure helpers node-tested (e.g. nearest-hit pick, reticle placement math).

## P2 — panel menu (replace the tiny wrist node)
- Turn the wrist palette into a **flat PANEL** of buttons (canvas-texture mesh or a small 3D button grid)
  registered with `xrpointer`. Summon it with **squeeze** (both modes) — or anchor a compact always-visible
  panel near the off-hand. Point the laser, hover highlights, select clicks. Keep the wrist ANCHOR optional,
  but as a readable panel, not a 3.5cm dot.
- Each menu item = a registered mesh → `onSelect` runs the existing `paletteSelect(id)` action (terminal,
  env, etc.), so all current tools light up through the new path.

## P3 — mode awareness + retire the fragile paths
- Show the active mode (hands vs controllers) in the HUD (reuse `input.js` detect + `controller-indicators`).
- A/B/X/Y become **optional shortcuts** (keep B/Y→menu as a controller bonus), never required.
- `wristtouch` (hand-only) + the gamepad-only palette open become secondary; the pointer+panel is the spine.

## P4 — near/poke (later)
Finger-tip (or controller tip) within N cm of a panel → press, for close-range UI. Reuses `handinput` joints.

## Build order + safety
P1 `xrpointer.js` (node-test the pure picks) → P2 panel menu wired to `paletteSelect` → P3 mode HUD + demote
old paths → P4 poke. Roundtable first (Mark's headset is the test rig — VR can't be headless-verified, so
each phase is Mark-verified). Reuse libs; null-guard engine globals; keep the gate green; client-only.
Success = in EITHER controllers or hands, a laser hits a panel, hover highlights, trigger/pinch clicks —
and the terminal/tools open the same way. No more "which mode am I in?"
