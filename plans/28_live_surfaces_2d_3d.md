# 28 — LIVE SURFACES: the 2D⇄3D layer doctrine (making /devterm functional in 3D)

> *A window is not a picture of a thing — it is the thing, still alive, set into the world. The
> terminal must still type, the page must still scroll, when it hangs in the air over the table.
> We stop pretending a screenshot is a screen. We render the living surface and place it in space.*

Juna's ask: make **`xibudojo.com/devterm/`** genuinely functional **in the 3D scene**, mixing our
best practices — define the 2D-over-VR and 2D-to-3D layers, then phase the upgrade. Grounded in deep
open-source research (three.js, immersive-web, xterm.js).

## ═══ THE FOUR UI LAYERS (the definitions you asked for) ═══
Every surface in our world is one of these. Naming them ends the confusion about "what can be live in 3D."

| Layer | What it is | Lives in VR? | Live web/iframe? | Our use |
|---|---|---|---|---|
| **L-FLAT — dom-overlay / DOM** | 2D HTML drawn flat over the view (or the page on flatscreen) | ✅ (flat HUD) | ✅ (real iframe) | current devpanel, all our control panels |
| **L-SURFACE — CSS3DRenderer** | a REAL DOM element (incl. `<iframe>`) positioned/rotated in 3D, composited over the WebGL canvas | ❌ **immersive VR loses it** (three.js #22786 open) | ✅ fully interactive | **flatscreen/phone/AR**: the live /devterm *in 3D depth* |
| **L-WORLD — WebGL mesh / CanvasTexture** | a texture/canvas WE render, on a mesh in true 3D depth | ✅ | ✖ not an arbitrary iframe — only canvas/video WE draw | radio/media/term-anchor; **xterm→canvas = a live terminal in VR** |
| **L-COMP — WebXR Layers (XRQuadLayer)** | a sharp flat quad the headset compositor draws at a 3D pose, from a WebGL texture or `<video>` | ✅ (crisp, no aliasing) | ✖ texture/video only | future high-fidelity panels/screens in VR |

**The load-bearing truth (why we never faked it):** a **live cross-origin iframe cannot be textured
onto a WebGL plane** — there is no DOM→GPU path for arbitrary pages. So a live web surface in 3D is
EITHER L-SURFACE (CSS3D, flatscreen only) OR you render the content yourself into L-WORLD/L-COMP.

## ═══ THE DEVTERM-FUNCTIONAL PATH (two real techniques, by mode) ═══
- **Flatscreen / desktop / phone → L-SURFACE (CSS3DRenderer).** Mount a second `CSS3DRenderer` layered
  over the scape's WebGL canvas (shared camera); place the **actual /devterm `<iframe>`** as a
  `CSS3DObject` in 3D on the table. It TYPES, SCROLLS, is fully live — no security change (same iframe,
  same basic-auth, just 3D-positioned). Caveats (researched): occlusion vs WebGL meshes is imperfect
  (DOM draws over), and interaction has blind angles — keep it facing-ish the user (billboard).
- **Immersive VR → L-WORLD (xterm.js → canvas → texture).** The iframe can't enter VR, so we render the
  terminal OURSELVES: `xterm.js` + `@xterm/addon-webgl|canvas` draws to a canvas WE own, connected to
  **ttyd's websocket** (same-origin), then that canvas → `CanvasTexture` on the table screen (works in
  VR today) and later → `XRQuadLayer` (sharper). vrkeys feeds keystrokes. This is a REAL live terminal
  in the headset — because the pixels are ours, not a cross-origin iframe.
  - **🔒 SECURITY GATE:** /devterm is a ROOT shell behind basic-auth. Driving ttyd's ws from the scape
    must NOT weaken/proxy that auth (memory: keep its basic-auth; never expose creds). This phase needs
    a design review before any prod wiring — researched + planned here, NOT rushed.

## ═══ OPEN-SOURCE RESEARCH (github — looked deep) ═══
- **three.js CSS3DRenderer** ([docs](https://threejs.org/docs/pages/CSS3DRenderer.html)) + the open XR
  request [mrdoob/three.js#22786](https://github.com/mrdoob/three.js/issues/22786) (confirms: no
  immersive-XR support) + occlusion/blind-spot issues [#26583](https://github.com/mrdoob/three.js/issues/26583).
  → use it for flatscreen L-SURFACE only.
- **immersive-web/layers** ([explainer](https://github.com/immersive-web/layers/blob/main/explainer.md),
  [quad-layer sample](https://github.com/immersive-web/webxr-samples/blob/main/layers-samples/quad-layer.html))
  + [W3C WebXR Layers](https://www.w3.org/TR/webxrlayers-1/) / [MDN XRQuadLayer](https://developer.mozilla.org/en-US/docs/Web/API/XRQuadLayer).
  → the crisp in-VR panel compositor (L-COMP) for canvas/video.
- **xtermjs/xterm.js** ([repo](https://github.com/xtermjs/xterm.js/)) + `@xterm/addon-webgl` (renders to
  a canvas/webgl2 we own) + [cool-retro-term-webgl](https://github.com/remojansen/cool-retro-term-webgl)
  (proves custom canvas/CRT rendering of xterm). → the live-terminal-in-VR engine (L-WORLD).
- **ttyd** (already running our /devterm) exposes the shell over a websocket xterm.js can attach to.

## ⏭ The ralph plan (TL — terminal / live-surface)
- **TL1 — CSS3D live surface (flatscreen). ✅ SHIPPED `5a5401f`.** `lib/css3dlayer.js`: a second CSS3DRenderer over the scape,
  camera-synced; mount the real /devterm `<iframe>` as a billboarded CSS3DObject on the table — live,
  typeable, in 3D, on desktop/phone. Auto-hide on entering immersive VR (fall back to the L-WORLD anchor
  + dom-overlay). *(no security change; cold + flatscreen-verifiable.)*
- **TL2 — live terminal in VR. ✅ SHIPPED (`d94f6b3`, GO'd via plan 29 Approach A).** `lib/xterm3d.js`:
  in VR, MIRROR the SAME-ORIGIN already-authed /devterm iframe — read its `window.term` text BUFFER
  (renderer-independent; NOT drawImage, which ttyd's default webgl renderer reads back blank) → our
  CanvasTexture; forward keys via `window.term.input()` (the proven devpanel contract) + vrkeys. ZERO
  auth change (iframe authenticates via ttyd basic-auth as today; we never touch the cred), no ws
  proxy, LOCAL-ONLY (no send path — shell never crosses the multiplayer WS), safe-degrade if unauthed,
  kill-switch `localStorage wt_tl2='off'`. Wired into roundtable (reuses liveterm's iframe; ttyd's
  `tmux main` makes TL1/TL2/devpanel one shell). Security gates 2/3/4/5 verified headless; gate-1
  runtime + zero-Uncaught + visual = Juna's Quest eyes (plan 29 scoped). *(rejected the old "open
  ttyd ws directly" idea as cred-touching.)*
- **TL3 — XRQuadLayer upgrade.** Promote the L-WORLD canvas/video screens to crisp XRQuadLayers where
  supported (feature-detected; fall back to textured plane). *(sharper terminal + share-screen in VR.)*
- **TL4 — One live-surface widget.** Fold the term anchor (plan 27 termconsole) + CSS3D + xterm3d behind
  one `LiveSurface` API that picks the right layer per mode (L-SURFACE flat, L-WORLD/L-COMP in VR) — the
  bridge-UI doctrine (plan 27) applied to live surfaces.

## The law
Name the layer (L-FLAT/L-SURFACE/L-WORLD/L-COMP) before building a surface · live web in 3D = CSS3D on
flat, render-it-yourself in VR — never fake an iframe onto a WebGL texture · the root shell's basic-auth
is untouchable (TL2 gated on review) · flatscreen verify first · reuse termconsole/devpanel/vrkeys ·
`web/` untouched.

## Next
Build **TL1 (CSS3D live /devterm on the table, flatscreen)** — real, safe, immediately functional on
desktop/phone, and it makes the terminal genuinely live-in-3D today. **TL2** (the in-VR live terminal)
follows a short security design review. See [[roundtable-scene]] · plan 27 (modes & bridge-UI) ·
[[node-vr-swisscheese]] (portals/holes).
