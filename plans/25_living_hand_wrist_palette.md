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
- **HW1 — Hand-gesture lib (`lib/handinput.js`). ✅ SHIPPED `b2eaf20`.** From XRHand joints: classify pinch / grab(fist) /
  poke / point + an index-ray. Emits hover/select/grab/release events; fires `chime.ping` + a haptic
  pulse on commit. Pure `classify(joints)` helper → node-testable. Flatscreen fallback: mouse = point,
  click = pinch (so the same code path drives desktop). *(cold-testable: gesture math.)*
- **HW2 — The wrist-palette. ✅ SHIPPED (lib/wristpalette.js).** A small **billboard page/button on the left wrist**;
  the right hand points → it **beeps** → it blooms into a **carousel** of options. Spin the carousel by
  pointing left/right; pinch to choose. Items: 🖥 Terminal · 🖼 Media · 🖥️ Screen-share · 🔗 URL ·
  🌐 Environment · 🧠 Mind-node · 🚪 Portal. *(2-client not needed; cold UI + Quest eyes.)*
- **HW3 — Grab & place. ✅ SHIPPED `983ba92`.** Choosing a carousel item spawns a **panel mesh in front of you**; pinch-grab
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
- **HW7 — Make it primal everywhere. ✅ handinput rolled to all scapes `4382a22` (wristpalette/grab/hoverlift per-scape = follow-up).** Roll `handinput` + the wrist-palette into **every scape** (the
  universal hand layer), with the flatscreen fallback, so the blue hand is the one way to touch any
  world. Audit self+peer hands render in all (PM4 overlaps). *(sweep + verify.)*

## ═══ REFERENCE REPOS — reconciled to our stack (Juna's June-2026 deep-dive) ═══
Honest read against our constraints (r128 **global scripts**, custom WS room-broadcast, **no client
build step**, prod VPS, `web/` untouched). Most are full engines/servers that **do not port**; their
value is patterns we already largely mirror. The hand tier is where real skills transfer.
| Repo | License | Verdict | What we take |
|---|---|---|---|
| **Handy.js** (stewdio) | MIT | **ADOPT (approach)** | gesture events from the 25-joint XRHand (pinchstart/grab/point) → the brain of **HW1 `handinput.js`** (adapt the joint-distance math; it's ESM, we mirror it as a global IIFE) |
| **THREE.Interactive** (markuslerner) | MIT | concept | hover/click/**drag** events incl controller rays → HW3 grab/drag (our raycast+`edit.js` already cover most) |
| Lance.gg | Apache | concept | prediction/interp/reconciliation math — we already interp (`avatar.interpPeer`); reference for smooth throws |
| Mozilla Hubs | MPL | concept (mirrored) | the **`networked` component** + ownership = exactly our `room-object-sync` + **claim/release** |
| Ethereal Engine | MIT | study only | ECS + authoritative server — our lightweight version is object-sync; full ECS doesn't fit no-build |
| Networked-Aframe / Wonderland | MIT / propr. | **skip** | A-Frame / a different engine — not our renderer |
| Colyseus | MIT | concept | schema'd authoritative state — we have `handler.js`; informs a future state-authority pass |
| **Yjs** (CRDT) | MIT | **TEAM DECISION** | conflict-free concurrent editing for the mind-map/sandbox. Our model is last-write broadcast; Yjs adds a build step + provider — an architecture call for the human team, not a unilateral bolt-on |
| **Rapier / Cannon-es** | Apache / MIT | **TEAM DECISION** | server+client deterministic physics (grab/throw). Heavy (WASM/ESM/build) on a no-build prod stack; our objects are kinematic transform-sync today (fine for nodes/panels). Defer; human-team call |
| Third Room (Matrix) | Apache | study only | CRDT + E2E decentralised — different consistency model; reference if we ever go P2P |

**Action:** mirror Handy.js's gesture vocabulary in **HW1 `handinput.js`** (adapt, don't clone — keeps the
no-build global-script stack). Do **not** clone engines/servers onto prod. **Yjs** (CRDT sync) and
**Rapier** (physics) are flagged for the human team (June/Mark/Fred) — both change the architecture.

## ═══ THE DEEPLY-LAYERED HAND STACK (RND — each layer its own phase) ═══
Juna's ask: "ensure users' hand systems are each deeply layered for RND phases… Percy perceptional
skills could help." The hand is not one feature — it's a stack, each layer independently verifiable.
The 2026-06-28 bug ("two lines, no hands") was layer 2 missing for controllers — fixed in
`spectralhands` v2. The full ladder:

| # | Layer | Lib | State |
|---|---|---|---|
| L0 | **Presence** — is XR even on, which mode? | `scapecheck.inputMode()` + `handtest.capabilities()` | ✅ done |
| L1 | **Mode parity** — hands visible in BOTH hand-tracking AND controller mode | `spectralhands` v2 (joints OR glove) + announce | ✅ `3d7bd8d` |
| L2 | **Self-render** — my own blue hands (25 joints / glove) | `spectralhands` v2 | ✅ |
| L3 | **Peer-render** — everyone sees everyone's blue hands | `avatar.js` (xr.h field) | ✅ (PM4 audit owed) |
| L4 | **Gesture brain** — pinch/grab/point + beep | `handinput.js` (HW1) | ✅ `b2eaf20` |
| L5 | **Perception readout (Percy)** — the user always SEES mode + tracking + gesture, never confused | 🩺 `scapecheck` chip (live `🖐 L✓ R✓ · joints`) + v2 switch-announce | ✅ (reused, not a new module) |
| L6 | **Grab & place** — pinch-grab an object, drag, release | HW3 (handinput grab + edit) | ⏳ |
| L7 | **Poke / near-touch UI** — press a 3D button with a fingertip | new (handinput poke + collider) | ⏳ backlog |
| L8 | **Haptic + audio feedback** everywhere | `chime` + `gamepad.hapticActuators` | partial (HW1) |
| L9 | **Comfort** — snap-turn, handedness pref, calibration | new | backlog |

**Percy's role (L5):** Percy is our perception agent — "name what you see." Applied to hands, Percy
makes the invisible visible: a small persistent line — `🖐 hand-tracking · L✓ R✓ · 25 joints` or
`🎮 controllers · L✓ R✓` or `⚠ no hands detected — put controllers down or wake hand-tracking`. So a
dreamer is NEVER left wondering "why don't I see hands?" (the exact confusion Juna hit). It already has
the data (`scapecheck` polls `inputMode`, `handtest` reports joints) — L5 = surface it as a calm,
always-on hand-status line + a toast on every mode switch (the switch-announce shipped in v2).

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
