# NAV-UX-PLAN — The Child's Door: orbit→street, hand-bridges, wrist domains, field palette

Mark's vision, 2026-06-25, synthesized. The experiential navigation spine of FarmForge /
Dreamfield: *any device, child-simple — fall from a satellite view onto Oregon, zoom down
LOD levels, teleport between worlds with your hands, carry a mini-menu of domains/scapes/
folders on your wrist, and a field palette to upgrade systems from within.*

Honest tags: **[BUILT]** real + verified · **[WIRE]** pieces exist, needs connecting ·
**[NORTH]** roadmap, not faked.

## The five systems

### 1. The Entry Ladder — orbit → Oregon → street (the "child attention span" zoom)
The dream: tap once → you're in space → it focuses on Oregon → you fall through LOD levels to
the field, no thought required.
- **[BUILT]** `WorldCamera` (lib/camera.js) — one altitude-adaptive brain (orbit/fly/walk), 31/31 tested.
- **[BUILT]** `descent.html` — NASA planet → spline dive to Pryor Farms. `earth.html` — terrain + GIS.
- **[WIRE]** Unify the three surfaces under ONE WorldCamera + ONE scene so the zoom is continuous
  (no page hops): planet → Oregon → tiles → field, one render context.
- **[NORTH]** Tile-LOD streaming (quadtree, screen-space-error select, Web-Worker tile picker) so
  detail loads as you fall. Then **Gaussian-splat / nanite-in-browser** as the far render tier
  (gsplat.js + 4DGS-as-LOD). Big — the BDF cathedral.

### 2. The Bridge — VR hand-controller teleport between worlds
The dream: point with a controller, a teleport arc lands on a target, trigger → you bridge there
(within a scape, or *across* domains/scenes).
- **[BUILT]** VR controllers + trigger/grip + aim-ray (in /farm), World Doors (scene→scene nav).
- **[WIRE]** Teleport-arc locomotion: parabolic ray from controller → ground hit → trigger moves the
  dolly there (in-scape). Reuse the controller ray already drawn.
- **[WIRE]** Door-as-teleport-target: point at a World Door glyph → trigger → bridge to that scape
  (the door system already navigates; bind it to controller-select).
- **[NORTH]** Cross-device bridge state (you teleport, peers see you arrive) via the protocol.

### 3. The Wrist Launcher — mini UI of domains · scapes · folders
The dream: a small menu on your wrist/hand — domains (FarmForge, Dojo, Egg…), scapes within them,
and folders of options — selectable by ray, on any device.
- **[BUILT]** the egg has a wrist-menu pattern (buildWristMenu); the tool rail (Pin/Drop/Percy/
  Layers/Voice) is its flatscreen cousin.
- **[WIRE]** A hand-anchored 3D panel (sprite/quad grid) listing domains→scapes→folders, controller-
  ray + trigger to pick; flatscreen = the same panel as a corner menu. One data model (a JSON tree
  of domains/scapes/folders) drives both.
- **[NORTH]** Folders of *options* that mutate live state (see §5). Identikey-gated per user (Duke).

### 4. The Field Palette — canvas UI to upgrade systems from within
The dream: an in-world palette/canvas where you tweak and add — change the field, the breathing,
the layers, drop tools — *from inside* the experience, no code.
- **[BUILT]** Layers toggle, Pin verb, Drop→bloom, Percy — the first "verbs."
- **[WIRE]** A floating **palette panel** (canvas-texture UI): sliders/toggles for breathing speed,
  exaggeration, layer visibility, lattice density; buttons to spawn pins/markers. Read/writes the
  scene's live params. Works flatscreen (DOM/canvas) + VR (controller-ray on the quad).
- **[NORTH]** Palette edits broadcast (shared editing, CRDT) + saved (persistence).

### 5. Cross-device doors & scenes (the substrate)
- **[BUILT]** `/start` hub, World Doors, guest-WS presence, per-scape `animState`, VR enter, the
  cache-bust discipline. Pages serve no-cache; libs versioned.
- **[WIRE]** One **scene-loader** contract every door uses: detect device (phone tap / desktop click
  / VR teleport), load the target scape, keep presence. The "child-simple" promise = one tap in,
  graceful on every device.

## RALPH — ordered, each a verified loop (small first, cathedral last)
- **P1 [WIRE] Teleport-arc on VR controllers** in /farm — parabolic aim + trigger to move the dolly.
  (Lowest-risk, highest "hands" payoff; verify wiring, confirm in headset.)
- **P2 [WIRE] Wrist launcher** — hand-anchored domains/scapes/folders menu (one JSON tree drives
  flatscreen + VR); doors become launcher entries.
- **P3 [WIRE] Field palette** — canvas panel of live sliders/toggles (breathing, layers, density).
- **P4 [WIRE] Unify the Entry Ladder** — descent+earth+field under one WorldCamera/scene so the
  orbit→street zoom is continuous (no page hops).
- **P5 [NORTH] Tile-LOD streaming** — quadtree + screen-space-error + Web-Worker picker (real
  Google-Earth-style refinement as you fall).
- **P6 [NORTH] Splats / nanite-in-browser** — gsplat.js + 4DGS-as-LOD render tier. The cathedral.

## The law (so this stays child-simple, not a control panel)
One tap to enter. One ray to point. One trigger to act. Every new UI is **touchable, not nested**;
flatscreen + VR from the same data; verified small before the next. Don't build the menu-of-menus.

See ../../FARMFORGE-RND.md, lib/camera.js, [[farmforge-dreamfield]], [[world-doors-unification]],
[[agent-drxr-avatar-rig]], DREAMBALL-RENDERING-SPEC (the splat north-star).
