# 03 — MYSCAPE / OURSPACE (the personal silo)

## The dream
**The personal silo:** library, wardrobe, achievements, memories, media; a treasure chest of collected
Dream Balls; a **Back Door** — transition point to the Dream Field; avatar persona tools (expression,
facing, outward representation).

## ═══ GROUNDED (what's real on the box) ═══
- **Doctrine — written.** `rnd/myscape-doctrine-v0.3.md` (the inside/outside, silo/field doctrine).
- **Persistence — proven.** Scene/composition **save+load round-trips cold**:
  `POST/GET /api/public/composition/:slug` → `game-workspace/farmforge/compositions/<slug>.json`
  (folder + cube + sphere reopened with types/positions intact). That's the inventory's storage spine.
- **Room export** exists for capturing a scape's objects.
- **Back Door — built as the World Doors** (silo↔field transition already walkable in `/egg`).
- **Persona tools — partial** → plan 05 (`lib/avatar.js` rig + name labels are the outward representation).

## ⏭ NEXT (one buildable step)
**Personal-silo UI + Dream Ball inventory shelf**: a per-user view listing their saved compositions
(`/api/public/composition` GET) as openable "balls" with a Back Door into the field. Read-path already
exists; this is a UI surface over it (gate to `body.room-open`/its own page, reuse the dark theme tokens,
no new module sprawl).

Scrolls: `rnd/myscape-doctrine-v0.3.md`, `SCENE-PACKAGE-RND.md`.
