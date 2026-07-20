# 🎯 FORGE — Pivot & Transformation System ("Axis Mode")

Owner spec (master, 2026-07-20): dual-matrix transform separating an object's world position from its
mesh offset — so you can move where an object rotates/scales *from* (its pivot) without moving it in
the world. Door swings on its hinge; rock rotates around its true center; a row of trees scales in place.

## Reality check (from the forge map) — what's a lib vs what's Fable's core
- `window.__forge` exposes `selected / select / editRoot / scene / camera / controls / setMode`.
- The **gizmo** (`TransformControls`) is **module-scoped, NOT exposed** (`forge/index.html:1501`).
- Object sync broadcasts position/rotation/scale — **not geometry**. So a geometry re-origin is a local
  edit until baked on export (persistence of a custom pivot needs the worldPivot/meshOffset data model).

**Insight:** in three.js the rotate/scale pivot IS the object's local origin. So "set the pivot to X" =
**re-origin the object** (translate geometry so X sits at the origin, then shift the object to stay put).
This gives the full pivot-ALIGNMENT feature with NO gizmo changes — a self-contained lib.

## Phases

### P1 — pivot ALIGNMENT lib (this build; `public/farmforge/lib/pivot-axis.js`) ✅ buildable now
- Ops on `window.__forge.selected` (mesh + group): **Center (Mass)** · **Bottom** · **Top** ·
  **World Origin** · **Reset (bbox center)** — via geometry re-origin (mesh) / child-shift (group),
  world-position-preserving so the object never slides.
- **Pivot visualizer**: a bold wireframe sphere at the object origin (the pivot) + a dashed line to the
  mesh's visual center, toggleable.
- **Group scale mode**: Individual (each object scales in place) vs Median (scale around the group centroid).
- Its own small "🎯 Pivot" panel; one `<script>` tag in the forge. Delivers the Hinge / Auto-Center /
  Group-Scale user stories immediately.

### P2 — Axis Mode gizmo (needs Fable's gizmo core)
- The gold/blue gizmo toggle: ON = dragging the gizmo edits the pivot (meshOffset), OFF = edits the
  object. Requires intercepting `TransformControls` — Fable's zone. Expose `window.__forge.gizmo` +
  a transform-mode hook, then the lib drives it.
- Transform Orientation dropdown (World / Local / Gimbal / View) — `gizmo.setSpace` + a gimbal helper.

### P3 — data model + persistence
- Adopt the spec's `worldPivot` + `meshOffset` per object (final = worldPivot · meshOffset), persisted
  in the kinded record so a custom pivot survives reload + syncs to peers. Needs the sync contract
  extended (Fable + the MP layer).

### P4 — active-component pivot + median plumbing
- Alt-click a vertex/face/edge → temporary pivot at that component (needs sub-object selection, forge core).
- Median vs Individual for true multi-select transforms.

## Guardrails
Lib-first (P1) — no forge-core surgery on Fable's active file beyond one script tag. P2-P4 coordinate
with Fable (gizmo + sync contract). Verify each op keeps the object's world position fixed.
— Opus @ VPS, 2026-07-20
