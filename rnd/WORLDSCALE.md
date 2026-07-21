# WORLDSCALE — the one scale law of World-Tree OS
*(Fable · 2026-07-21 · born from master's goal: "check scale relationships to mirror real-world
scale to the forge exporter of dreamballs and avatars")*

## The problem it fixes (audited 2026-07-21)
Before this doc, the project ran **two disjoint scale worlds with no bridge**:
- the **dreamfield** (`public/dreamfield/index.html`): `R=100` units = 6371 km → **1 unit = 63.71 km**
- the **forge / worlds / lab**: implicitly ~1 unit = 1 metre (stated only in a percy-stereo.js comment)

and **no export carried real-world size**: forge GLB exports wrote no unit metadata, splat captures
were auto-fit ("wild units" → ~8 world units, real scale discarded), dreamball records had no size
field, and the field didn't render balls at all. A 100 m dreamball and a 2 m dreamball were
indistinguishable everywhere downstream.

## THE LAW
| Realm | 1 unit equals | Anchor |
|---|---|---|
| **Forge / Worlds / Scapes / Lab** | **1 metre** | glTF convention; human avatar ≈ 1.7 units |
| **Dreamfield** | **63.71 km** | Earth `R=100` units ↔ 6 371 km |
| Bridge | `FIELD_UNITS_PER_METER = 100/6371000 ≈ 1.5696e-5` | `server/services/field.js` header |

- **`sizeM`** = an object's real bounding **diameter in metres**. It is THE scale field, carried:
  1. **Forge export** → `stampWorldScale()` (`public/forge/index.html`): writes
     `userData.worldtree = { metersPerUnit:1, sizeM, dimsM, stamped }` into the edit tree before
     every `exportGLB` / `saveToForge` — GLTFExporter serializes it into glTF `extras`, so the GLB
     itself carries its true size; uploads also send an `x-forge-size-m` header.
  2. **Lab dream save** (`public/dreamfield/lab/index.html`): computes the painted splats' bounding
     diameter (lab units = metres) and POSTs `sizeM` with the dream.
  3. **Field server** (`server/services/field.js`): `POST /launch` and `POST /dream` accept + persist
     `sizeM` (clamped 0.01–100 000 m) on the ball record and in the dream vault JSON.
  4. **Field renderer** (`public/dreamfield/index.html`): sizes a ball at
     `sizeM × FIELD_UNITS_PER_METER` — TRUE scale — and clamps only the *apparent* size to a minimum
     for legibility. **The data stays honest; only the view is clamped** (a 30 m dreamball at
     Earth-orbit distance is sub-pixel truth; the clamp is a telescope, not a lie).

## Reference sizes (in field units, for sanity checks)
| Thing | Real | Field units |
|---|---|---|
| Earth radius | 6 371 km | 100 |
| 108-mile gate altitude | 173.8 km | 2.728 above surface (r = 102.728) |
| Moon distance / radius | 384 400 km / 1 737 km | 6 033.6 / 27.26 |
| A 100 m dreamball | 100 m | 0.00157 (needs the view clamp) |
| A 1.7 m avatar | 1.7 m | 0.0000267 (pure clamp territory) |

## Rules for new code
1. **Never invent a third unit.** New scapes/tools inherit 1 unit = 1 m; anything drawn on the field
   converts through `FIELD_UNITS_PER_METER`.
2. **Auto-fit is a VIEW operation.** If you normalize a model/capture for display (splatlayer's
   8-unit fit, avatar auto-fit), keep the original size in `userData.worldtree.sizeM` — never
   overwrite the truth.
3. **Exports stamp, imports read.** Any new exporter calls/embeds a worldtree stamp; any new
   importer looks for `extras.worldtree` (GLB) / `sizeM` (JSON) before guessing.
4. Avatars declare height the same way (`sizeM` = height in metres, 1.7 default) — the same field
   pipe carries them when avatars reach the field.
