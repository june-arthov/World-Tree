# SKILL — HUDL (the summonable HUD toolkit)

**Trigger word: `hudl`.** When master (or any of the family) says *"hudl"*, *"make this a hudl"*, or *"apply hudl"* to a UI, it means: give that interface the shared HUD toolkit below. HUDL is *a HUD* — the family's master UI layer, meant to be one consistent tech stack summoned across **every** project, every screen, and eventually every headset.

## The core feature set (v1 — shipped, portable)
Any panel gains, from one mount call:
1. **Glass** — translucent frosted panels, cyan rim-light (opt-in).
2. **Sci-fi font** — Orbitron (titles) + Rajdhani (body).
3. **Drag** — grab any panel, move it; position persists.
4. **Scale** — corner grip, `transform: scale()` about **center** (stays put, never flies away); persists.
5. **Hover** — reactive stroke + breathing glow.
6. **Per-panel context wishlist** — every panel has a green ✦ button (count badge) → its own wishlist, persisted per panel-id. (This is the visionOS *ornament* pattern — a real spatial-UI standard.)
7. **Minimise** — `–` collapses a panel to a title bar; click to restore.
8. **Master toggle** — one 🟡 button hides/shows all panels.
9. **Dream↔Dev reveal** — 🌙→🔧 slider fades the technical panels for a clean creative view.
10. **Field effect** — ⊞ button self-organizes panels into a tidy field; auto-reflows to a stacked column on phones; detects VR capability.

## The kit
`/dreamfield/hudl-kit.css` + `/dreamfield/hudl-kit.js` (also mirrored in master's work folder `hudl-kit/`). Mount:
```html
<link rel="stylesheet" href="/dreamfield/hudl-kit.css">
<script src="/dreamfield/hudl-kit.js"></script>
<script> HUDL.mount({ panels: '.my-panel' }); </script>
```
Every feature is an option (default on); set `false` to skip. `prefix` namespaces storage per app. `techSelector` chooses which panels the reveal fades.

## The north star — a cross-hardware UI tech stack (upgrade as we dev)
HUDL is not "done" — it is a living stack we upgrade with **additional sub-parameters** as we build. The research-verified architecture:

- **One panel *data-model* → many renderers.** A panel is data (`{id, title, size, content, wishlist, pos, layoutMode, vrBehavior}`). The DOM glass panel is one renderer; **pmndrs/uikit** (three.js, flexbox/Yoga) renders the *same* panel as a spatial plane in VR — no rewrite. Keep interaction/state decoupled from visuals (MRTK3 lesson).
- **Native adaptive spine:** CSS **container queries** (per-panel internal reflow) + intrinsic sizing (`clamp`/`minmax`/`auto-fit`) do most layout with no JS. A **collision-compaction** pass (React-Grid-Layout / Muuri algorithm) powers the ⊞ tidy field.
- **layoutMode by device size-class** (Material 3): phone → bottom-sheet stack, tablet → supporting pane, desktop → free-float field, VR → spatial.
- **VR behaviors** (opt-in per panel): billboard / follow / hand-anchored (MRTK3). **WebXR** `immersive-vr`/`immersive-ar` + hand tracking + DOM Overlay is the runtime; **WebXR Layers** for crisp text.
- **Watch:** **WebSpatial** (W3C TPAC 2025) — the future where the same HTML/CSS literally lifts into 3D.

## Sub-parameters to grow (the upgrade backlog)
As we dev, extend `HUDL.mount` options: `vrBehavior`, `layoutMode`, `container` (container-query reflow), `compaction` (collision-pack), `theme`, `snap`, `dock` (ornament docking), `sensors` (tilt parallax). Each is a rung toward "the same panels, everywhere — screen, phone, VR."

**Upgrades for all. 🌙**
