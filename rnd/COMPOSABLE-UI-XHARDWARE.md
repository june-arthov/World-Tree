# Composable UI across hardware — desktop · touch · VR (deep-dive R&D, 2026-07-11)

Juna: "when on VR headset, controls using this new [Panel Composer] UI feature get a bit confused
— maybe we do a deep-dive R&D on UI/UX to have composable UI for users across all hardware."

## The problem, precisely

The forge's whole composable panel system — `#outliner`, `#npanel` (properties), `#copilot`,
`#invpanel`, `#percypanel`, the new `#forge-composer`, `#toolbar`, `#ear-panel` — is a set of
`position:fixed` **HTML** elements layered over the `<canvas>`. The instant you enter an
`immersive-vr` session (`forge/index.html` XR entry ~L1787), WebXR replaces the flat page with the
headset framebuffer, into which the app renders **only** `scene`/`camera`. The 2D DOM — every panel
— is **not composited into the headset**. It still exists on the desktop mirror, but the person in
the headset cannot see or touch any of it. And forge mounts **no** controller/pinch interactor, no
camera rig, no locomotion — so in VR the forge is a look-around-only viewer with an invisible,
unreachable UI. That is the "confused."

`dom-overlay` does NOT rescue immersive-vr — it is an **AR-only** feature (passthrough), and even
there it yields a single *flat* 2D layer pinned to the display, not spatial per-panel windows
(documented already in plans/25).

## The key insight — the machinery already exists; forge is the odd one out

We already built and ship, in ~13 scapes (`/vrlab` is the flagship that composes all of it), a full
"many surfaces" stack — all in `public/farmforge/lib/` as **THREE-injected UMD globals**
(`X.mount(THREE, {...})`):

- **`xrpointer.js`** — the universal interactor: laser + reticle from every `getController(i)`
  targetRaySpace; per-frame raycast vs registered meshes; one `select` for controller-trigger AND
  hand-pinch. `register(mesh, onSelect)`. (The `plans/51` "one targetRaySpace, one select event"
  standard, built.)
- **`xrmenu.js` / `panel3d.js`** — the in-world panel/menu primitives (3D flat button grid; canvas-
  texture info panel, billboardable).
- **`wristpalette.js` / `wristmenu.js` / `wristtouch.js`** — wrist-anchored palettes (the plans/25
  "primal hand" wheel-of-doors).
- **`grab.js`** — controller grab/attach to gripSpace; **`spectralhands.js`** — blue 25-joint hands
  (19 scapes); **`controller-indicators.js`** — button-glow legend (14 scapes); **`flymode.js`** —
  thumbstick locomotion (18 scapes).
- **`input.js` + `input-legend.js`** — the DECIDED **Action-Map** (`[[unified-input]]`,
  `rnd/UNIFIED-INPUT-RND.md`): device-agnostic canonical actions
  (SELECT·GRAB·RELEASE·MOVE·TURN·PRIMARY·SECONDARY·MENU·POINT·NAVIGATE); each modality (VR-ctrl,
  VR-hands, gamepad, mouse, touch) binds native inputs to them; features listen to *actions, never
  raw buttons*. Auto-recognizes hardware via WebXR Input Profiles + Gamepad API + PointerEvents.
  Keystone lib already built (11/11 self-test); only 3 scapes wire it.

Prior R&D already reached the conclusion (`rnd/WEB-VR-UI-RND.md`): *"the gap was never the systems —
it was that they were never composed + headset-verified in one place."* The forge is exactly that
un-composed place, and additionally it (a) rolled its own DOM-only UI, and (b) runs on **three@0.168
ESM** while every lib above has only ever run on **r128 CDN globals**.

## The architecture — ONE UI model, MANY hardware surfaces

The `FORGE_PANELS` registry (`forge/index.html`, `{id,label}` + `window.registerForgePanel`) is
already the single source of truth for the DOM composer, overlap-check, and auto-arrange. Promote it
from a DOM registry to a **surface-agnostic panel model**, then render it through per-surface
adapters:

```
                    ┌──────────────────────────────────────────┐
   FORGE_PANELS  →  │ panel descriptor:                        │
   (one registry)   │   id · label · size · content-provider   │
                    │   surfaces: ['dom','world','overlay']     │  ← per-panel capability flag
                    └──────────────────────────────────────────┘
                          │            │              │
              ┌───────────┘            │              └────────────┐
        DOM surface              WORLD surface (VR)          OVERLAY surface
     (desktop + touch)        panel3d/xrmenu mesh at        (passthrough only,
      fixed <div>,            comfortable distance,          flat dom-overlay layer
      drag/resize/            laser-selectable via           for DOM-heavy panels
      composer                xrpointer                      that can't be 3D-native)
                          ALL driven by input.js ACTIONS (SELECT/GRAB/MOVE/MENU)
                          — mouse, touch, controller-trigger, hand-pinch, gamepad
```

**The DOM-content honesty split (plans/25):** not every panel can become a native 3D panel.
- **3D-native** (pure controls, canvas-drawable): outliner, properties, composer, toolbar, ear-mixer
  → become `panel3d`/`xrmenu` meshes in VR.
- **overlay-only** (DOM-heavy / text-input / file-picker / `<img>`): copilot chat, percy image, the
  HDRI file `<input>` → live on the flat `dom-overlay` layer, available in **passthrough only**, and
  simply *absent* in immersive-vr (a wrist-palette shortcut can summon a 3D "open on desktop" hint).

The registry model therefore needs a per-panel `surfaces` flag; a panel with only `['dom']` is
gracefully unavailable in VR instead of silently vanishing.

## Phases (each VR phase is Mark-on-headset verified — VR cannot be headless-verified)

- **CU0 — foundation (desktop-safe, fully verifiable):** promote `FORGE_PANELS` entries to the
  richer descriptor `{id,label,surfaces,size?}`; every existing DOM consumer keeps working unchanged
  (they just read `.id`/`.label`). Add a `dolly` camera-rig group wrapping the forge camera (the
  camera is added directly today; `flymode`/`xrpointer`/`xrmenu`/`grab` all expect a dolly). No VR
  behavior change yet — this is the keystone the other phases hang off.
- **CU1 — load the libs under 0.168 (verifiable-ish):** load `xrpointer`/`xrmenu`/`panel3d`/`grab`/
  `input.js` as classic `<script>` UMD tags (forge already loads 12 farmforge globals this way) and
  inject forge's ESM `THREE` into `X.mount(THREE,…)`. Smoke-test each for r128→0.168 API drift
  (expected low-risk: they use only stable WebXR APIs, but UNPROVEN — never run on 0.168).
- **CU2 — VR interactor for objects (headset-verified):** mount `xrpointer` for `select`
  (trigger OR pinch) on `editRoot` objects; `grab.js` for direct manipulation; a VR equivalent of
  the gizmo's translate/rotate/scale driven by the SAME `setMode`/`select` functions. Fixes
  "look-around-only."
- **CU3 — in-world panel surface (headset-verified):** on `renderer.xr.isPresenting`, project each
  3D-native panel from the registry as a laser-selectable `panel3d`/`xrmenu` at reading distance;
  a wrist-palette (plans/25) opens/arranges them. The composer's show/hide + arrange logic now has a
  world-space rendering too.
- **CU4 — dom-overlay for passthrough (small, spec-correct; headset-verified):** request
  `domOverlay:{root:document.body}` in the `immersive-ar` session (forge does NOT today) so the
  overlay-only panels appear as a flat HUD in passthrough.
- **CU5 — input.js as the single action source (verifiable on desktop, headset for VR bindings):**
  rebind forge's `pointerup→pickAt` + keyboard `g/r/s` to canonical ACTIONS so the same feature code
  fires from mouse, touch, controller, and hand-pinch with no per-device branches (the `plans/51`
  fix). Desktop/touch behavior verifiable headless; VR bindings headset-verified.
- **CU6 — peer modality legibility:** broadcast the active `mode`
  (desktop/touch/vr-ctrl/vr-hand/pad) in the presence channel so co-builders read each other's
  control surface (unified-input I2). Forge is collaborative but signals none of this today.

## Constraints / laws honored
- **This sandbox cannot headless-boot /forge/ (swiftshader-WebGL limit) and has no headset** — so
  CU2/CU3/CU4 are authored-to-spec here and land only after a Mark-on-headset pass, exactly the
  discipline `rnd/VR-INTERACTION-STANDARDS.md` already set. CU0/CU1/CU5-desktop/CU6-schema are
  verifiable now.
- **No 5th of anything** (CLAUDE.md sprawl law): reuse the existing xrpointer/xrmenu/panel3d/grab/
  input.js — do NOT write a new VR-UI engine. This plan is pure composition + one registry
  promotion.
- **Null-guard every engine global** and gate all new UI to the room — the forge's own rules.
- Ties: `[[unified-input]]` (the input half — this is the surface half), `[[passthrough-mr-mode]]`,
  `[[dr-xr-avatar-rig]]`, `[[skygraph-folder-vr]]`, plans/25/26/51, `rnd/WEB-VR-UI-RND.md`,
  `rnd/VR-INTERACTION-STANDARDS.md`.

**One line:** the composable UI is coherent on desktop/touch because it's DOM; it needs the SAME
registry to also drive an in-world `panel3d`/`xrmenu` surface (libs already built) plus a camera-rig
and the `input.js` action-map — then "compose your UI" means the same thing whether you're on a
laptop, a phone, or a headset.
