# VR control indicators — status + the real frontier (R&D, 2026-07-06)

> Tree's top quest ([oracle·ballroom]): "hand cntrol in vr to SEE button + thumbstick indicators change
> colour when pressed + some properties; classify ctrls and assign function." Also: "Auto check hand ctrl
> works in every scene." Assessed against the code — most of it is already BUILT; here's what's real.

## Already built — `controller-indicators.js`
It does the quest for CONTROLLERS: a row of dots (trigger · grip · thumbstick · A/X · B/Y) that **glow
gold when pressed** (continuous, by `button.value` / stick deflection via pure `readPad`), each with a
**canvas label classifying its function** (select/grab/menu/move/turn/A/B via pure `classify`). Only visible
while presenting. So "change colour when pressed + classify + assign function" ✓ for controllers.

## Gap 1 — coverage ("every scene") → CLOSING
Mounted in 9 scapes (ballroom, roundtable, dojo, farmforge, dreamballforge, starseed, worlds, atrium,
ballroomdevterm) but MISSING in **devfield** and **skygraph3d** (both real VR scapes). Fix: include +
mount + `update()` in their loops. (start = menu page, blenderz = not our lane — skip.)

## Gap 2 — labels are static defaults, not the live action-map (minor)
The DEFAULTS (select/grab/menu/move/turn) already match `input.js` BINDINGS closely, so it reads right. A
nicety: derive labels from `Input.BINDINGS` (invert vr-ctrl: trigger→SELECT, grip→GRAB, A→PRIMARY…) so a
scape that rebinds shows the true function. Low priority — defaults are honest today.

## The REAL frontier — HAND-TRACKING has no gamepad → indicators are blank in hand mode
`controller-indicators` reads the XR **gamepad** (buttons/axes). A tracked HAND exposes NO gamepad — so in
hand-tracking mode the dots show nothing. Yet the quest is literally "hand cntrol in vr to see." The answer
isn't buttons; it's **gesture-state indicators**: `handinput.js` already classifies **pinch / fist(grab) /
point / open** with hysteresis + fires pinchstart/grabstart/point. So the hand equivalent of "a button
glows when pressed" is **the current GESTURE lights up + shows its function**:
- a small ring/label at each wrist: ● pinch = SELECT · ✊ fist = GRAB · 👉 point = AIM · 🖐 open = idle
- the active gesture glows gold (like a pressed button) — same visual language, hand-native
- classify = map gesture → action (from the same action-map), so hands + controllers read consistently

This unifies with plan 51 (target-and-select for both modes) and finally makes "controls visible in VR"
true for HANDS, not just controllers. That's the build worth doing (plan 53 sketch below).

## Plan 53 (sketch) — hand gesture indicators
- **H1** `hand-indicators.js`: reads `handinput` gesture state (or the joints) per hand → a wrist HUD ring
  + label that glows on the active gesture, labelled with its action. Pure classify (gesture→action) tested.
- **H2** mount alongside `controller-indicators` in VR scapes (one shows for controllers, the other for
  hands — auto by which input source is present, reuse `input.js` detect).
- **H3** coverage sweep: every VR scape mounts BOTH (the "auto check hand ctrl works in every scene" quest).

## Done in this pass
Close Gap 1: add `controller-indicators` to devfield + skygraph3d. Open plan 53 for the hand frontier.
Ties [[unified-input]] [[roundtable-scene]] (plan 51). Sources: the quest board + the code itself.
