# 31 — PASSTHROUGH / MIXED-REALITY MODE — enter a scape over your real room

> Juna's ask: on the Quest, when launching a scene, offer a **passthrough (MR) option in the UI**
> before entering — so the scape's objects (avatars, seeds, media wall, dream chest, tools) float in
> your **real room** instead of a fully-enclosed VR world.

## The WebXR facts (what makes passthrough work)
- Passthrough is a **separate session mode: `immersive-ar`** (NOT `immersive-vr`). On Quest Browser,
  `immersive-ar` grants camera passthrough as the environment; blend mode = **alpha-blend** (the real
  world shows wherever our render is transparent).
- Feature-detect: **`navigator.xr.isSessionSupported('immersive-ar')`** (separate from `-vr`).
- To reveal passthrough you must render a **transparent background**:
  `renderer` created with `alpha:true` · `renderer.setClearAlpha(0)` · `scene.background = null`.
- **The blend mode is fixed at session start** → passthrough is an **entry-time choice**, not a
  mid-session toggle. To switch, end the session and re-enter (or offer both buttons up front).
- Controllers, hands, dom-overlay, `local-floor` — all identical to our VR path.

## What occludes passthrough today (must be suppressed in MR)
Grounded in our scapes:
- **Fog** — every scape sets `scene.fog = new THREE.FogExp2(...)`; fog paints distance opaque →
  disable (or set density ~0) in MR.
- **Skydome / HDRI** — `env.js` builds an `env-skydome` mesh + PMREM; it already has
  `setBackgroundVisible(false)` → call it in MR (keep the PMREM lighting, hide the dome).
- **Floors / grids / big backdrops** — optional: keep a faint floor for grounding, or hide so the
  real floor shows. Make it a per-scape choice.
- **Renderer clear** — set `setClearAlpha(0)` + `scene.background=null` on entering MR; restore on
  exit / on VR.

## The UI (the actual ask)
- At the launch affordance, when `immersive-ar` is supported, show **two buttons**:
  `🥽 Enter VR` and `🫧 Enter Passthrough`. If only `-vr` supported → just VR. If neither → hide.
- Keep it a **bridge-UI** widget so every scape gets it from one include (don't duplicate the
  request logic 7×). Flatscreen unaffected.
- Remember the last choice (localStorage `wt_xrmode`) so the button order/highlight reflects it.

## ✅ Reuse, don't duplicate — `lib/xrmode.js`
One helper owns: feature-detection (both modes), the session request with the right mode+features,
and the MR scene tweaks + restore. Scapes call it instead of their bespoke `enterVR()`:
```
var xr = XRMode.mount({ renderer, scene, toast,
  onEnterMR: function(){ /* scape hides its floor/backdrop if it wants */ },
  onExit:    function(){ /* scape restores */ } });
xr.buttons(hostEl);            // renders 🥽 / 🫧 per support
xr.enter('ar'|'vr');           // request + setSession + apply/restore transparent bg
```
`xrmode` handles: `renderer.setClearAlpha(0)` + `scene.background=null` + fog off on MR enter;
restore fog/clear on `sessionend`. Env-skydome hidden via a callback (scape calls
`env.setBackgroundVisible(false)`), since env is per-scape.

## Multiplayer / consistency
Passthrough is a **purely local render choice** — peers still see your avatar exactly the same; no
`net`/protocol change. Two people can be in the SAME room with one in VR and one in MR. (Nice: MR
users literally host the gathering in their living room.)

## Phases (MR — mixed reality)
- **MR1 — `lib/xrmode.js` foundation.** Pure helpers (mode support → button set; session opts by
  mode) + the request/blend/restore logic. Self-tested. *(cold-buildable.)*
- **MR2 — Reference scape (roundtable). ✅ SHIPPED (renderer alpha:true + xrmode + 🫧 button).**
  VR path untouched; a 🫧 Passthrough button (shown only when immersive-ar is supported) calls
  xrmode.enter('ar') → drops fog/bg + clearAlpha 0 + hides the env skydome (floor kept). Flatscreen
  eyecheck still PASS; the MR visual is Juna's Quest eyes-pass.
- **MR3 — Rolled to the social scapes. ✅ (ballroom/starseed/dreamballforge/ballroomdevterm).** Each
  gets renderer alpha:true + a 🫧 button (feature-gated) + xrmode (nulls fog/bg + clearAlpha 0).
  Composer scapes (roundtable/starseed use lens/bloom, an opaque fullscreen pass) BYPASS the
  composer in MR so passthrough shows. farmforge = follow-up (different structure). Quest-eyes-gated.
- **MR4 — Per-scape MR polish.** Optional grounding shadow, real-room-scale object placement, a
  "recenter" and a floor-toggle in-scene.

## Risks / honesty
- **Cannot headless-verify** — `eyecheck`/headless chromium has no XR device, so MR is **eyes-gated on
  the Quest** by nature. We CAN cold-test xrmode's pure helpers + confirm flatscreen/VR paths are
  unbroken; the passthrough visual itself is Juna's Quest pass.
- `immersive-ar` support varies (Quest yes; many desktop/phone browsers no) → strictly feature-gated,
  never breaks the VR/flat fallback.
- Renderer must be `alpha:true` — a one-line change at creation per scape (harmless for VR/flat).
- Don't leave the world transparent if a session fails to start → restore on error + `sessionend`.

## The law
Passthrough = `immersive-ar` + transparent clear + suppress fog/skydome, chosen at ENTRY (blend mode
can't toggle live) · one `lib/xrmode.js`, not 7 copies · strictly feature-gated, VR/flat fallback
intact · local-only (no MP change) · restore the world on exit/error · Quest-eyes-gated by nature.
Scrolls: `lib/env.js` (setBackgroundVisible), each scape's `enterVR()`/`checkVR()`, plan 27
(bridge-UI/modes), plan 28 (live surfaces).
