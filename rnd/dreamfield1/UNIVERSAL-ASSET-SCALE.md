# UNIVERSAL SCALE FOR LOADED ASSETS — characters, ships, floating islands
*(Fable · 2026-09-03 · dreamfield1 · master: "what we load in as characters and ships and floating
islands all have a universal scale relationship to the forge setup, so scale both automated, to context
and standard, load in with tools to scale manually")*

This is the load-side half of `REAL-SPACE-SCALE-AND-MILLION-MILE-BEAM.md`. That doc fixed what the *scene*
means; this one fixes what *every loaded thing* means. One law, three families, two automation modes, one
manual tool.

---

## THE LAW (one sentence)

**Every loaded asset carries `sizeM` — its true bounding diameter in metres, stamped by the forge. On
load into any realm, its scene scale is `sizeM × metersPerUnit(realm)`, and `metersPerUnit` comes from the
frame ladder, never from a guess.**

That is already half-built. `rnd/WORLDSCALE.md` defines `sizeM` and
`FIELD_UNITS_PER_METER = 100/6371000`, `field-lexicon.js` defines the rungs, and the forge already stamps
`userData.worldtree = { metersPerUnit:1, sizeM, dimsM, stamped }` on every export. What is *missing* is the
second half: nobody loads a character/ship/island *through* that law today — each loader hand-fits to a magic
constant. This plan retires the magic constants and makes the law load-time reality.

---

## THE THREE FAMILIES (and why their scale answers differ)

| Family | Example (real asset) | `sizeM` | true scale in observer (1 u = 63.71 km) | what the eye needs |
|---|---|---|---|---|
| **Character** | avatar helmet (1bd46c3f) | ~0.7 m | 1.1e-5 u — sub-pixel | human-scale context |
| **Ship** | XELA (52 m), miniship3 scout (~1 m) | 1–52 m | 1.6e-5 → 8.2e-4 u — invisible | readability clamp |
| **Floating island** | a km-scale world-asset | 1–100 km | 0.016 → 1.57 u — visible/navigable | usually true already |

The insight the plan rests on: **truth is family-dependent.**

- A **character** (metres) is sub-pixel at true observer scale — it *must* be context-scaled.
- A **ship** (tens of metres) is invisible at true scale — it *must* be clamped, like today's
  `MIN_APPARENT_U = 0.4`.
- A **floating island** (kilometres) is *already visible* at true scale — a 50 km island is 0.78 u, and
  flying around it at true size is the whole point.

So "automated" doesn't mean "one number for everyone." It means: **choose the rung from the placement
context, then apply the one readability clamp only where the family is sub-pixel — and never lose `sizeM`.**

---

## AUTOMATION, MODE A — STANDARD (true metre)

`scaleFactor = sizeM × metersPerUnit(realm)`.

The default for every load. This is what `field-dreams.js` already does for dreamballs
(`sizeM × FIELD_UNITS_PER_METER`), and it is the honest answer. An island loaded at its true km size is the
*only* family where standard is the natural endpoint — which is a feature, not a bug: big things are big,
small things are small, and the HUD always speaks the true number.

## AUTOMATION, MODE B — CONTEXT (readability, placed)

`scaleFactor = clamp(sizeM × metersPerUnit(realm), MIN_APPARENT_U(realm, family))`.

Context = where the thing is *placed*, which selects the rung and the clamp:

| Placement context | Rung | `1 unit =` | Clamp floor (apparent) |
|---|---|---|---|
| **surface / near-human** (on Earth, in a forge scape) | `forge` | 1 m | none — true is already right |
| **orbit / field** (dreamfield1, this line) | `observer` | 63.71 km | `MIN_APPARENT_U` per family |
| **local moons** (Moon system) | `local` | 1,000 km | family-dependent |
| **system** (planets) | `system` | 1 AU | n/a — system assets are planets |

The clamp is a **view** operation (WORLDSCALE rule 2): it changes the drawn scale only, and writes the
override into `userData.worldtree.viewScale`. `sizeM` is never touched. The HUD shows both — "true 52 m ·
drawn 0.4 u (~480×)" — exactly the `clampFactor` honesty `field-xela.js` already keeps.

### The magic constants to retire

| Today | Hard-coded | Replaces with |
|---|---|---|
| XELA ship | `fitScale(srcMax, 0.4)` | `autoScale(sizeM, 'observer', 'orbit')` |
| avatar helmet | target `0.35` | `autoScale(sizeM, 'forge'/'observer', 'surface')` |
| miniship3 scout | `TARGET_SIZE = 1.25` | `autoScale(sizeM, 'observer', 'orbit')` |

One function, `autoScale(sizeM, realm, context) → { scaleFactor, mode, trueM, drawnU, clamp }`, lives beside
`field-lexicon.js` (or in it, next to `convert()`), and every loader calls it instead of fitting to a literal.

---

## MANUAL SCALING TOOLS

Automation is the default; the hand is the override. Same toolset the forge already knows, carried to the field:

1. **Scale gizmo** — three-axis drag (forge's TransformControls pattern), live on the selected asset.
2. **Numeric entry** — type a size in metres (or a ×1.0 factor). Writes `viewScale`; the true `sizeM` stays.
3. **"Reset to true"** — one tap restores `sizeM × metersPerUnit(realm)`, clearing the override.
4. **The readout** — a scale card on every selected asset: true size, drawn size, clamp factor, rung, and the
   same distance spoken in the lexicon's registers (km / Earth radii / sacred cubits per the companion doc).

The override is always stored *as* an override (`viewScale`), never folded back into `sizeM` — because the
next person (or system) that loads the thing must still read the truth.

---

## THE DATA MODEL (extend the existing stamp, don't replace it)

```
userData.worldtree = {
  metersPerUnit: 1,            // forge export (WORLDSCALE.md, already live)
  sizeM: <true diameter m>,    // THE scale field, already live
  dimsM: [x,y,z],              // already live
  stamped: true,               // already live
  // ── new, load-time ──
  realm:      'forge'|'observer'|'local'|'system',   // selected from placement
  scaleMode:  'standard'|'context'|'manual',
  viewScale:  1.0,             // view override factor; 1 = true
  family:     'character'|'ship'|'island',
  context:    'surface'|'orbit'|'local'|'system'
}
```

Importers read this before guessing (WORLDSCALE rule 3). Exports already stamp the first four fields; the
last five are filled at load, which means **no forge change is required** — the law is client-side.

---

## WHAT "FLOATING ISLAND" MEANS HERE

A floating island is the *large* member of the family — a km-scale world-asset that obeys the same law but
usually lands in `standard` mode because it's already visible at true size. Concretely:

- It loads with `sizeM` in metres (a 20 km island = `sizeM: 20000`).
- Standard: `20000 × 100/6371000 = 0.314 u` — a navigable world you fly around at true scale.
- Context (if placed far out and it reads as a speck): clamp to a navigable floor, `viewScale` recorded.

The same anchor vocabulary (`miniship.js` `VOCAB` / `resolveAnchors`) applies — an island carries authored
landing points (SEAT/EYES equivalents, e.g. "dock", "hearth"), so the scale law and the anchor law are one
grammar.

---

## NEXT STEPS

1. Implement `autoScale(sizeM, realm, context, family)` in `field-lexicon.js` with node self-tests
   (assert the three families land at their expected drawn sizes; assert `sizeM` is never mutated).
2. Migrate the three hand-fit loaders (XELA, avatar, scout body) to call it; delete `0.4` / `0.35` / `1.25`
   literals.
3. Add the manual scale gizmo + numeric entry + "reset to true" + the scale card (reuse the forge
   TransformControls pattern and the lexicon `speak()` readout).
4. Land the first floating island as the proof — a km-scale GLB loaded through the law, anchors resolved,
   navigable at true size.

Additive, client-side, no `/dreamfield/` line touched.
