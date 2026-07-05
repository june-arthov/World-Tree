# VR Interaction — industry standard vs. what we built (R&D)

> Mark (roundtable, headset): the wrist palette / A-B-X-Y approach isn't landing — "are we talking hands
> or controllers or hand-tracking? we're missing something in comparison." We are. This reconciles the
> **WebXR standard** with our code and names the gap. Sources at the bottom.

## The standard: "target and select" (WebXR Device API)
Every XR input mechanism shares ONE model — **aim in 3D, then act on the target**:
- **Every input source exposes `targetRaySpace`** — the pointing ray. This is true for controllers AND
  hand-tracking (hands get an *emulated* pointer ray matching Meta Home's pointer). `gripSpace` is separate
  (for *holding* an object; the ray is for *pointing*).
- **The `select` / `selectstart` / `selectend` events fire for the PRIMARY action of ANY source** — the
  controller **trigger** OR a hand **pinch**. Same event. This is the universal "click."
- **`squeeze*` events** = the secondary/grip action (both modes).
- **Hands appear as an `XRInputSource` alongside controllers** — you don't branch "hands vs controllers" for
  basic interaction; you iterate `session.inputSources` and use `targetRaySpace` + `select` for all of them.
- Extra buttons (A/B/X/Y, thumbstick) live in `gamepad.buttons` and are **controller-only bonuses** — never
  the path for core UI (hands have no buttons).
- **UI pattern**: a **laser from the target ray + a reticle** where it meets a **flat panel**; **hover**
  highlights the widget; **select** clicks it. Near/poke interaction (finger touches the panel) is the
  close-range variant. This is how Meta Home, Babylon WebXR, react-three/xr, and Unity XRI all do it.

## What we built (the mismatch)
- `setupXR` binds `selectstart` on `getController(i)` — GOOD, and a hand pinch fires it too. But the
  interaction *depends on more than select*.
- **The wrist palette requires `gamepad.buttons`** (A/X = select, B/Y = palette) — **controller-only**, so
  in hand-tracking there are no buttons → nothing opens. ← primary breakage.
- **The wrist node is a tiny mesh parented to `getController(0)`** — in hand mode there's no controller pose
  → the node is nowhere; with controllers it's a small, fiddly target with no laser/reticle to aim by.
- **`wristtouch`** needs hand joints (`getHand`) — dead in controller mode. So the two "menu" paths are
  split across the two input modes; whichever mode you're in, one is dead.
- **No universal laser + reticle + hover on flat panels** — the thing every standard app has.
- We never cleanly detect/annotate the active mode (controllers vs hands), so behaviour is ambiguous.

## The gap, in one line
We branched on the WRONG axis (buttons/wrist-node per device) instead of the standard axis
(**one target-ray + one `select`**, identical for controllers and hands, pointing at **flat panels**).

## The fix (see plans/51)
1. **`xrpointer.js`** — a universal interactor: for every `session.inputSources[i]`, draw a **laser** from
   its `targetRaySpace` + a **reticle** at the hit; raycast against **registered UI meshes** each frame for
   **hover**; on the source's **`select`** event, click the hovered widget. One code path → controllers
   (trigger) and hands (pinch) both work, no `gamepad.buttons` required.
2. **Menu = a flat PANEL**, not a tiny wrist node. Summon it with **squeeze** (both modes) or anchor a small
   always-visible panel; interact by pointing the laser + select. (Keep the wrist-anchor as an *option*, but
   make it a proper panel with laser aim, not a 3.5cm dot.)
3. **A/B/X/Y stay as optional shortcuts** (controller bonus), never the only way in.
4. **Detect + show the mode** (`inputSource.hand` present → hands; else controllers) so visuals match, and
   the HUD says which is active (reuse `input.js` detection + `controller-indicators`).
5. **Near/poke** as a later add for close panels (finger tip within N cm of the panel → press).

This makes VR interaction match what Mark expects from every other headset app, and it stops being
mode-fragile. Reuses `input.js` (modality), `controller-indicators` (labels), `handinput` (poke later).

## Sources
- [WebXR Device API — Input explainer](https://immersive-web.github.io/webxr/input-explainer.html)
- [MDN — WebXR Inputs and input sources](https://developer.mozilla.org/en-US/docs/Web/API/WebXR_Device_API/Inputs)
- [WebXR Hand Input — Level 1 (W3C)](https://www.w3.org/TR/webxr-hand-input-1/)
- [Meta Horizon OS — WebXR Hands](https://developers.meta.com/horizon/documentation/web/webxr-hands/)
- [Babylon.js — WebXR Hand Tracking](https://doc.babylonjs.com/features/featuresDeepDive/webXR/WebXRSelectedFeatures/WebXRHandTracking)
