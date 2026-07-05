# R&D — The Unified Input System: one Action-Map across touch · mouse · gamepad · VR · hands

> From Juna/Mark 2026-07-05 (grab works in VR now!). The ask: unify EVERY input modality — VR controllers
> (map A/B/trigger/grip/thumbstick + define functions), VR hand-tracking (blue spectral hands, pick-up/
> position), gamepad, desktop mouse+kbd, mobile touch — with **auto-recognition of the hardware**, a
> **manual switch** mid-session, a **control legend**, and **peer-visibility** (others see what you're on) in
> 2D + 3D. Find the formula, research the open source, suggest the build. Ties [[nine-elements]]
> [[dr-xr-avatar-rig]] [[passthrough-mr-mode]] [[skygraph-folder-vr]].

## The formula — an INPUT ACTION MAP (the Unity/Unreal Enhanced-Input pattern, ported to vanilla web)
Stop binding features to buttons. Instead: define device-agnostic **ACTIONS**, and let each modality **bind**
its native inputs to them. Features listen to actions, never to raw buttons. One indirection layer = every
modality "just works", switching is trivial, and legends/peer-visibility fall out for free.

**Canonical actions** (the vocabulary everything speaks):
`SELECT · GRAB · RELEASE · MOVE(x,y) · TURN · PRIMARY(A) · SECONDARY(B) · MENU · POINT · NAVIGATE/TELEPORT`

**The binding table** (native input → action, per modality):
| action | VR controllers | VR hands | gamepad | desktop | mobile touch |
|---|---|---|---|---|---|
| SELECT | trigger `buttons[0]` | pinch (index+thumb) | A / R-trigger | left-click | tap |
| GRAB / RELEASE | grip `buttons[1]` | fist close/open | L/R-trigger | left-hold on obj | touch-hold |
| MOVE | L-stick `axes[2,3]` | wrist-lean / palm push | L-stick | WASD | left virtual-stick |
| TURN | R-stick (snap/smooth) | wrist-twist | R-stick | mouse-drag / Q,E | drag / R virtual-stick |
| PRIMARY (A) | A `buttons[4]` | palm-tap | A / ✕ | E / Space | Ⓐ button |
| SECONDARY (B) | B `buttons[5]` | two-finger | B / ○ | Q | Ⓑ button |
| MENU | menu `buttons[3]`/long-grip | palm-up gaze | Start | Esc / Tab | ☰ button |
| POINT / NAVIGATE | ray + trigger | point + pinch | cursor + A | mouse + click | tap-to-move |

## Self-recognition (the hardware-awareness) — grounded in real open standards
The web already tells you what device you're on — no guessing:
- **WebXR Input Profiles** (Khronos `@webxr-input-profiles/motion-controllers`): `inputSource.profiles[]` names
  the exact device (`oculus-touch-v3`, `valve-index`, `generic-hand`…) and the registry JSON describes each
  one's buttons/axes/components (even 3D models). This IS the auto-recognition + per-device labeling gold.
- **`inputSource.targetRayMode`** (`tracked-pointer` = controllers, `gaze`, `screen`) + `inputSource.hand`
  (present = hand-tracking) → controllers vs hands, per hand.
- **Gamepad API**: `navigator.getGamepads()` + `gamepad.mapping === 'standard'` → a gamepad is present with
  the standard button map.
- **PointerEvent.pointerType** (`'mouse'|'touch'|'pen'`) + `navigator.maxTouchPoints` +
  `matchMedia('(pointer:coarse)')` → touch vs mouse, live.
**Auto-detect rule:** the modality of the *last input event* becomes active; entering an XR session switches
to VR-controllers or VR-hands based on `inputSources`. A **manual override** (in the HUD) pins a choice.

## Peer-visibility (2D + 3D) — everyone sees what everyone's on
The active modality is one string in `player-move` (a `mode` field: `vr-ctrl · vr-hand · pad · mouse · touch`).
- **3D**: a small glyph over each avatar (🎮 / 🖐 / 🎮pad / 🖱 / 📱) — you see Mark is on hands, June on touch.
- **2D**: the modality glyph on their live cursor ([[skygraph]] cursors already carry name+col — add mode).
This makes the room legible: "why is June's cursor jumpy — ah, she's on touch."

## Grounds to what we ALREADY have (compose, don't rebuild)
- `controller-indicators.js` (VR button glow + labels) → the VR modality's **legend renderer**; generalize to
  show the active binding table for ANY modality.
- `spectralhands.js` + `handinput.js` (pinch/joints) → the **VR-hands** modality + the pick-up/position upgrade.
- `flymode.js` (thumbstick) + `grab.js` (trigger/grip events) → fold their raw reads INTO the action-map.
- `touch.js` → the **touch** modality. `avatar.js` `player-move` → carries the `mode` field.
- `scape-shell.js` → hosts the **manual switch + legend** panel.

## Research to mine (concepts port, engines don't)
- **@webxr-input-profiles/motion-controllers** (Khronos) — the device→binding registry (self-recognition).
- **WebXR Gamepads Module** spec + the standard XR button map. **Gamepad API** standard mapping.
- **Unity Input System / Unreal Enhanced Input** — the action-map PATTERN (abstract actions ⟶ bindings). Concept.
- **A-Frame / PlayCanvas** input abstraction, **Hammer.js** / PointerEvents (touch-gesture concepts).
- Refuse the heavy engines; build a small vanilla `input.js` over our existing libs.

## The build plan (phases)
- **I1 · `input.js` core** — modality auto-detect (the standards above) + the canonical Action API
  (`Input.on('grab', fn)`, `Input.axes('move')`, `Input.mode()`); pure detection + binding logic node-testable.
- **I2 · peer-visibility** — `mode` in `player-move`; render the modality glyph on 3D avatars + 2D cursors.
- **I3 · legend + manual switch** — generalize `controller-indicators` to show the active binding table for the
  current modality; a switch in the `scape-shell` HUD.
- **I4 · per-scape action wiring** — scapes bind features to ACTIONS (grab/select/primary…) instead of raw buttons.
- **I5 · hand-interaction upgrade** — spectral-hands pick-up/position: pinch-to-grab a node, hold-to-move, with
  visual feedback (the "grab minor things" → "grab + position anything" refinement).

## The one-line suggestion
**Build an Input Action-Map: canonical actions, per-modality bindings, auto-recognition via WebXR profiles +
Gamepad API + PointerEvents, a manual override, and the active mode broadcast so everyone sees everyone's
controls — reusing controller-indicators (legend), spectralhands (hands), flymode/grab (reads), and avatar
(peer mode).** Start with `I1 input.js` (detect + action API), it's the keystone everything else binds to.
