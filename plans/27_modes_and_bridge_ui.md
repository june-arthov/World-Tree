# 27 — DEVICE MODES & THE BRIDGE-UI DOCTRINE

> *One world, many windows into it. A dreamer arrives on a phone, a laptop, or a headset — the same
> room, the same friends, the same tools. We do not build four apps. We build one core and meet each
> device where it stands. A button is a button whether you click it, tap it, or pinch it.*

How we define "dev" across modes, and how one UI bridges them. Answers Juna's question + sets the
cutting-edge-VR-interaction backlog. Grounded in what we already ship + 2026 spatial-UI practice.

## 1. The Mode Matrix (what we target)
Every scape auto-detects (`CAPS` + `scapecheck.inputMode()`) and adapts — no separate builds.

| Mode | Device | Render surface | Input | Locomotion | "Dev" means |
|---|---|---|---|---|---|
| **VR (immersive)** | Quest / headset | world-space 3D **+ dom-overlay HUD** | hands (pinch/poke/grab) **or** controllers (ray/trigger/thumbstick) — runtime-chosen | `flymode` thumbstick | spatial-first; hands are the tool; HUD on dom-overlay |
| **Web / desktop** | browser flatscreen | 3D canvas **+ DOM panels** | mouse drag-look + click, keyboard WASD | WASD fly | the proving ground; everything must work here first (cold-verifiable) |
| **Phone / touch** | mobile browser | 3D canvas **+ DOM panels** | `touch` joystick + tap | touch joystick | thumb-zone controls; big tap targets; near-zero-friction join |
| **AR (future)** | phone / passthrough | world-space + dom-overlay | tap / pinch | physical walk | passthrough overlay; same objects, real room |

**Rule:** flatscreen is the floor — if it doesn't work flat, it doesn't ship. VR/touch are *adaptations*
of the same core, never forks.

## 2. The Bridge-UI doctrine (one core, two surfaces, one input)
A feature is built as **one logic core** exposed through **two render surfaces**, driven by **one input
abstraction**. This is the pattern every module this session already follows (env, radio, terminal,
mind-map, wrist-palette):

- **Surface A — DOM / dom-overlay (the flat frame).** A normal HTML panel. Shows on flatscreen as-is
  AND inside the headset via the `dom-overlay` layer we request. Best for: dense controls, text,
  forms, sliders, and **live web / iframes** (the terminal — which *cannot* be textured into WebGL).
- **Surface B — world-space 3D mesh (the object).** A mesh you point/grab/place. Best for: spatial
  presence, shared objects everyone sees, and **affordances** (the 🌐 button, the 📻 console, the 🖥
  terminal anchor). Carries the meaning; the DOM frame carries the controls.
- **The bridge** = a feature offers BOTH (a 3D affordance that opens its DOM panel) over one core.
- **One input abstraction** (`handinput`): pinch = click/select, point = hover, grab = move; with the
  **flatscreen pointer + touch fallbacks** so the same handlers fire on every device. `scapecheck`
  reports the live mode so the user is never confused.

**The honest boundary (load-bearing):** live cross-origin web (a terminal, an arbitrary URL) lives on
**Surface A only** — it can't be textured onto Surface B. Media/video/screen-share **can** live fully
on Surface B (VideoTexture). Don't fake the former into 3D.

## 3. Cutting-edge confirmations (2026 spatial-UI practice → our backlog)
What the field does that we should adopt (sources below):
- **Respond before selection** — a button lifts/brightens as a hand or gaze approaches (hover-lift).
- **Input-agnostic** — Vision Pro = gaze+pinch (transient-pointer), Quest = hand-tracking or
  controllers; build to the abstraction, never assume one. *(we do — `handinput`.)*
- **Billboard vs head-locked vs floating** — pick deliberately: world-anchored (a placed panel),
  billboard (faces the viewer, always readable — a **share screen**), or head-locked HUD (a ring that
  follows your gaze). 
- **World-scale presence + comfortable placement** (no neck strain; reading distance).
- **Per-device LOD** — dim/cheapen on weak devices.

## ⏭ The ralph plan (MB — modes & bridge)
- **MB1 — Billboard share-screen.** ✅ ship now: a presentation screen (screen-share / image / video)
  that **billboards** — faces each viewer so it's readable from any seat (the "sovrians box" share
  screen). Per-client lookAt; grabbable; a "present" size. *(extends `mediapanel`.)*
- **MB2 — Hover-lift affordances. ✅ SHIPPED `7348257`.** 3D buttons/objects brighten + lift as the hand/ray approaches
  (pre-selection feedback). A tiny shared helper any object opts into.
- **MB3 — Near-field poke UI.** Press a 3D button with a fingertip (poke collider) — `handinput` poke
  already classifies it; wire it to buttons. The Unity-store parity item.
- **MB4 — Head-locked HUD ring.** An optional wrist/gaze-anchored ring of the core tools that follows
  you (comfort option) — complements the world-placed `dock`.
- **MB5 — Shared 3D panel kit (`lib/panel3d.js`). ✅ SHIPPED.** A reusable world-space panel widget (title bar +
  buttons + grab handle + billboard toggle) so new 3D UIs stop hand-rolling meshes — the CanvasUI/
  UIKitML idea, our-stack-sized. Folds env/radio/term faces onto one widget over time.
- **MB6 — Mode banner + adapt.** `scapecheck` surfaces the live mode plainly; touch shows the joystick,
  VR shows hands, desktop shows the keyboard hint — auto, per device.

## The law
One core, two surfaces, one input · flatscreen is the floor (verify there first) · live web = dom-overlay
only, never faked into WebGL · media/video/screen-share = fully in-world · billboard a shared screen so
all seats read it · respond before selection · reuse the spine; don't fork per device · `web/` untouched.

## Next
Ship **MB1 (billboard share-screen)** now (extends `mediapanel`), then **MB2 (hover-lift)** — the two
highest-felt upgrades. **MB5 (`panel3d.js`)** is the consolidation that pays off long-term.

*Sources:* [Spatial UI 2026 practical guide (Ripplix)](https://www.ripplix.com/blog/spatial-ui-2026-practical-xr-guide) · [Meta Horizon Spatial UI](https://developers.meta.com/horizon/documentation/web/iwsdk-concept-spatial-ui/) · [W3C WebXR DOM Overlays](https://www.w3.org/TR/webxr-dom-overlays-1/) · [IxDF Spatial UI best practices](https://ixdf.org/literature/article/spatial-ui-design-tips-and-best-practices) · [NikLever CanvasUI (three.js WebXR UI)](https://github.com/NikLever/CanvasUI) · [Android XR Spatial UI](https://developer.android.com/design/ui/xr/guides/spatial-ui). See [[roundtable-scene]] [[hand-wrist-scenefolders-plans]] [[webxr-sandbox-rnd]].
