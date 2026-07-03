# 44 — LAYERS — the Photoshop stack of the frame (→ node-wiring in 3D VR, across devices)

> *Every surface we've made — the tabs, the palettes, the bridge, the floating heads, the terminal
> beneath — is a layer. Give the dreamer a panel with eyes to open and close them, dials to blend
> them, and a hand to reorder them. Front is what shines; the terminal sleeps at the back; some layers
> wait hidden until their day. And because a layer is a node, one day you will reach into VR and wire
> layer to layer, node to node, on any device. The frame becomes editable from inside the frame.*

Juna's ask: a Photoshop-style **Layers module** — 👁 show/hide, blending options, opacity, reorder —
to **classify the layers of the frame** (front UX · mid · back-terminal · hidden), the front being the
prominent UX with layers to play with. The horizon: layers-as-nodes, wired node-to-node in 3D VR,
across all devices.

## Why this is the keystone (it unifies three threads)
- **Plan 28 (Live Surfaces)** already named the *rendering* layers: L-FLAT (dom-overlay) · L-SURFACE
  (CSS3D) · L-WORLD (WebGL mesh) · L-COMP (XRQuadLayer). Those are the *kinds*.
- **This plan** names the *composited stack* the user sees + controls (front→back), and gives it the
  Photoshop panel (eye/opacity/blend/order/hidden).
- **SkyGraph** is the node-graph editor. A layer IS a node → the Layers panel is a flat view of a graph
  that (horizon) becomes wireable in 3D VR. The Layers panel and SkyGraph are two views of one graph.

## The layer stack of the scroll (concrete, today)
| Layer | z / kind | What | State |
|---|---|---|---|
| **FRONT — UX** | HUD top (L-FLAT) | tab menu · palettes · 🔮 bridge · 💬 chat · toasts | the prominent, always-lit layer |
| **MID — presence/media** | HUD mid | floating AI heads · media panels · papyrus notes | dimmable, play-with |
| **BACK — terminal** | base (the ttyd page) | the live console (the dev-AI's home) | the ground; can dim/blur but rarely hidden |
| **HIDDEN — future** | off | modules parked until their day (voice, skills, seeds…) | shown when summoned |

## The Layers panel (Photoshop for the frame)
A draggable panel listing every registered layer, top = front:
- **👁 eye** — show/hide the layer (toggles the group's `display`/`visibility`)
- **opacity** slider (0–100%) — the layer group's CSS opacity
- **blend** dropdown — CSS `mix-blend-mode` (normal / screen / add / multiply / overlay) for glow/ghost looks
- **⇅ reorder** — drag to restack (rewrites the layer's z-tier) — front-to-back control
- **lock** + **solo** (show only this) + a **HIDDEN bin** for parked layers
- persists per layer (Draggable + a layers state in localStorage)

**The registry (append-don't-sprawl):** every HUD module registers its root element as a layer —
`Layers.register({ id, name, el, tier:'front|mid|back|hidden', blend? })` — so the panel is the ONE
place layer visibility/order/blend live, ending the scattered-z-index wars (CLAUDE.md's known pain).

## ⏭ The ralph plan (LY — layers)
- **LY1 — The Layers panel + registry (`lib/layers.js`, injected on the scroll).** The panel (👁 /
  opacity / blend / reorder / hidden bin) + `Layers.register(...)`; wire the existing HUD groups
  (tabs=front, palettes=front, heads=mid, terminal=back) as the first layers; persist. *(injected HUD;
  serve + self-test + eyes.)*
- **LY2 — Blend + opacity engine.** Apply `opacity` + `mix-blend-mode` per layer group; presets
  (glow=screen, ghost=multiply). *(cold.)*
- **LY3 — Classify + persist the full stack.** Every module self-registers its tier; the front stays
  prominent, back-terminal dimmable, hidden bin for parked tools; layout + visibility persist. *(cold.)*
- **LY4 — Layer = node (the bridge to SkyGraph).** Each layer exposes a node record (id, name, tier,
  links[]); the Layers panel and SkyGraph render the SAME graph — edit in one, see in the other.
  *(reuse nodegraph; no new engine.)*
- **LY5 — Wire node-to-node.** Draw a link between two layers/nodes (a dependency / a data flow / a
  "this reveals that"); links persist + drive behavior (e.g. opening layer A reveals layer B).
  *(builds on SG node/wire + kinded-store.)*
- **LY6 — 3D / VR, across devices (horizon).** The same layer-nodes become world-space panels
  (plan 28 L-WORLD/L-COMP) you grab + wire in VR; one graph, every lens (flat panel · 3D field · VR),
  per the mode matrix (plan 27). *(the dream, on the proven spine.)*

## The law
One registry for layers (kill the z-index wars) · front is prominent, back-terminal dimmable-not-killed,
hidden bin for the not-yet · a layer IS a node (Layers panel ⇄ SkyGraph = one graph) · reuse draggable /
nodegraph / plan-28 layers / plan-27 modes — no new engine · injected HUD only, root-shell auth
untouched · persist state · verify cold + eyes (ttyd not in headless).

## Next
Build **LY1 (the Layers panel + registry)** — the Photoshop panel with 👁/opacity/blend/reorder + a
hidden bin, wiring the existing HUD as front/mid/back/hidden layers. It's the frame made editable from
inside, and the first node in the graph the VR dream wires. See plan 28 (live surfaces) · plan 27
(modes) · [[skygraph]] · [[weave-codex]] · [[devterm-hud-rnd]].
