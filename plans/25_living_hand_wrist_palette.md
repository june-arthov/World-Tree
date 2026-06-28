# 25 — THE LIVING HAND & THE WRIST-PALETTE — the blue hand as the primal tool

> *The hand is not a pointer for a menu — the hand IS the tool. You reach, you pinch, you grab the
> world. On your wrist a small page glows; you point at it and it beeps; it blooms into a wheel of
> doors — a terminal, a screen, a window, a song — and you pull whichever you want out of your wrist
> and set it in the air beside you. The blue hand of light is how a dreamer touches the dream.*

The cross-cutting upgrade the whole project has been circling: make **spectral blue hands the primal
interaction layer** in every scape, and give each dreamer a **wrist-palette** that opens panels they
grab and place in-world. Priority, per Juna.

## ═══ GROUNDED — what we have vs what's new ═══
| Need | Have | New |
|---|---|---|
| Blue hand joints (self) | `spectralhands.js` (25 joints) | — |
| Peer hands | `avatar.js` | — |
| Live input-mode detect | `scapecheck.inputMode()` + `handtest.capabilities()` | — |
| 3D wrist menu | `wristmenu.js` (rides controller, grip-ray select) | upgrade → **carousel + wrist billboard** |
| Sound cue ("beep") | `chime.js` (`ping/summon`) | + **haptic pulse** via `gamepad.hapticActuators` |
| In-scene console | `devpanel.js` + `vrkeys.js` | summon/position from the palette |
| Sky control | `env.js` v2 | grab sliders / poke in 3D |
| **Gesture classification** | — | **`lib/handinput.js`** (pinch / poke / grab / point from joints) |
| **Grab-and-place panels** | — | spawn → pinch-grab → drag → release |
| **Media / screen-share in-world** | — | image/video → texture · `getDisplayMedia` → `VideoTexture` |

## ⚠️ The honest WebGL constraint (state it, don't fake it)
A **live cross-origin iframe (the /devterm page, a URL window) cannot be textured onto a WebGL plane**
in WebXR — there is no DOM-to-texture for arbitrary pages. So:
- **Fully in-world (textured on a 3D plane):** images, **video** (`VideoTexture`), and **screen-share**
  (`navigator.mediaDevices.getDisplayMedia` → `VideoTexture`) — these are real and great.
- **Live web pages / terminal / URL windows:** shown on the **dom-overlay** layer (flat HUD in the
  headset, which we already request) — *summoned and positioned by the wrist-palette*, not textured
  into the 3D depth. An optional **snapshot** (html2canvas, same-origin only) can be placed as a 3D
  image for a frozen "window." This is the honest split; the plan builds the real parts in 3D and
  routes live-web through dom-overlay.

## The hand contract (research-grounded)
Pinch = thumb-tip↔index-tip distance < ~2.5cm → **select** (far, via index ray) or **squeeze/grab**
(near, when a grabbable is within the palm). Poke = index-tip enters a UI collider. Point = index ray
for far targets. (W3C WebXR Hand Input; the pinch=select/squeeze convention.) Feedback on every
hover/commit: a **chime + a short haptic pulse** — "point and beep."

## ⏭ The ralph plan (HW — hand & wrist)
- **HW1 — Hand-gesture lib (`lib/handinput.js`).** From XRHand joints: classify pinch / grab(fist) /
  poke / point + an index-ray. Emits hover/select/grab/release events; fires `chime.ping` + a haptic
  pulse on commit. Pure `classify(joints)` helper → node-testable. Flatscreen fallback: mouse = point,
  click = pinch (so the same code path drives desktop). *(cold-testable: gesture math.)*
- **HW2 — The wrist-palette (`wristmenu` v2).** A small **billboard page/button on the left wrist**;
  the right hand points → it **beeps** → it blooms into a **carousel** of options. Spin the carousel by
  pointing left/right; pinch to choose. Items: 🖥 Terminal · 🖼 Media · 🖥️ Screen-share · 🔗 URL ·
  🌐 Environment · 🧠 Mind-node · 🚪 Portal. *(2-client not needed; cold UI + Quest eyes.)*
- **HW3 — Grab & place.** Choosing a carousel item spawns a **panel mesh in front of you**; pinch-grab
  it, drag, release to place; it stays. Re-grab to move/resize (reuse `edit.js`). Panels broadcast
  (`room-object-sync kind:'panel'`) so the table sees them. *(2-client verify.)*
- **HW4 — In-world media & screen-share.** Media item → drop image/video onto a 3D plane (`VideoTexture`
  for video); **Screen-share** item → `getDisplayMedia` → a live `VideoTexture` panel in the air
  (fully in-world). Later: broadcast the stream id so peers see the same panel. *(real, cold+Quest.)*
- **HW5 — Terminal & URL panels (dom-overlay path).** Terminal item → summon `devpanel` (the /devterm
  iframe) on the dom-overlay layer, positioned near the wrist; `vrkeys` for typing in VR. URL item →
  dom-overlay window or a same-origin snapshot placed as a 3D image. *(honest live-web path.)*
- **HW6 — Touch the environment.** Poke the 🌐 env button; grab the sky to rotate it; grab a 3D slider
  to set exposure/bloom — `env.js`/`lens.js` controls as grabbable 3D handles, not just DOM. *(Quest.)*
- **HW7 — Make it primal everywhere.** Roll `handinput` + the wrist-palette into **every scape** (the
  universal hand layer), with the flatscreen fallback, so the blue hand is the one way to touch any
  world. Audit self+peer hands render in all (PM4 overlaps). *(sweep + verify.)*

## The law
The hand is the tool (gestures first, menus second) · point-and-beep = chime + haptic on every commit ·
fully-in-world for media/video/screen-share, dom-overlay for live web (don't fake iframe-on-WebGL) ·
reuse spectralhands/wristmenu/chime/devpanel/env/edit · flatscreen fallback for every gesture · verify
the meeting with two clients · `web/` untouched · null-guard every engine global.

## Next
Build **HW1 (`lib/handinput.js`)** — the gesture brain everything else hangs on, cold-testable today —
then **HW2 (wrist-palette carousel)**. Pairs with RT (the round table is where you'll first grab a
mind-node out of your wrist).

Scrolls: `lib/{spectralhands,wristmenu,chime,devpanel,vrkeys,env,lens,edit}.js` · `23_portal_mask_mythos`
(PM4 hands-for-all) · `24_roundtable` (RT5/RT6 input) · [[webxr-sandbox-rnd]] · [[node-vr-swisscheese]]
· refs: W3C WebXR Hand Input, vrmeup hands examples.
