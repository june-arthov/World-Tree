# R&D assigned to the V01 scape system

`rnd/` holds 142 documents. Most belong to other lines — the forge, the Mirror, the economy, the agents.
This is the subset the **V01 scape system** is actually accountable to: the skydome, the onion layers, omni
placement, the Helm, and the Codex.

Assignment means two things, both of them real:
1. **This line reads it before building in that area** — a doc here is not background, it is a constraint.
2. **`tools/build-codex-index.mjs` pulls it into the node graph**, so the Codex shows the reading as part of
   the scape rather than as something filed elsewhere and forgotten.

Nothing here is *moved*. These documents belong to the whole project and stay where they are; the assignment
is a reading relation, not ownership. Where a doc is another line's canon, that is said in its row.

## Tier 1 — direct constraints on what is already built

| doc | why it binds V01 |
|---|---|
| `WORLDSCALE.md` | **"The one scale law of World-Tree OS."** V01's own code cites it — `field-dreams.js` carries `FIELD_UNITS_PER_METER = 100/6371000` with the comment "rnd/WORLDSCALE.md bridge". It exists because the project ran "two disjoint scale worlds with no bridge": the forge at ~1 unit = 1 m and the dreamfield at 1 unit = 63.71 km, so a 100 m dreamball and a 2 m dreamball were indistinguishable downstream. **This is the single most relevant scale document to this line and I missed it on the first pass** — it was not in any tier until the lexicon work walked into it. |
| `SKY-LAYERS-PHOTOSHOP.md` | Opens with "reconsider how we build the world shader/HDRI module — a deep-dive refresh on layers". This is the aepinoia onion-stack question stated before I asked it. **Read before touching the layer model.** |
| `DREAMFIELD-EARTH-ATMOSPHERE.md` | 202 lines, "fix the star-dome". The largest doc on the exact object V01 draws. |
| `STARSKY.md` | Automated HDRI from NASA telescope captures — the source pipeline behind the skydome the HDRI panel loads. |
| `VOLUME-SDF-VDB.md` | Cinema4D-style volume modelling. The **VOLUME trit** in aepinoia is the cheap version of this; the doc is where the real one is specified. |
| `SPLAT-LAYER-PLAN.md` | "scan your room → walk in it with friends" — phone capture to `.ply/.splat`. What a VOLUME placement becomes when it holds real captured geometry. |

## Tier 2 — the frame the scape sits inside

| doc | why it binds V01 |
|---|---|
| `DREAMFIELD-ADDRESS.md` | "Stone 1 of the Four Pillars… boring and sacred." Addressing is how a place is *named*. The Helm's spawn mark invents its own address format and should be reconciled with this one. |
| `DREAMFIELD-GRIMOIRE.md` | Physics-as-poetry. The eleven shells carry a musical note and a Schumann value each — that convention is from here, not from me. |
| `DREAMBALL-ENCAPSULATION-RND.md` | "one idea at different scales: a node that can be entered." The Codex draws nodes; this says what entering one means. |
| `DREAMFIELD-LAB-PHASES.md` | "the 3D/4D paint studio and its road into the Forge" — the gaussian 4D brush, and the merge path the study is exploring. |
| `SPLAT-EARTH-RESEARCH.md` | Cited by the design comments of the seven permanently-lost modules. If any is ever rebuilt, the intent is recovered from here. |

## Tier 3 — read before crossing a boundary

| doc | why |
|---|---|
| `DREAMFIELD-LEDGER.md` | Born after "the xela-pilot × space-game UI collision — two dev c…". Two lines colliding over one surface is precisely V01's standing risk; whatever was learned there applies to this charter. |
| `ANCHOR-EARTH-PLAN.md` | Study of DREAMFIELD-os + dream-field-editor against the Forge. Relevant to the merge study, not to daily work. |
| `myscape-doctrine-v0.3.md` | Canon-candidate for the personal 3D space. V01 does not own MyScape — read it so the scape system does not accidentally reimplement it. |
| `EPINOIA-FORGE-MERGE-STUDY.md` | This line's own study; listed so the set is complete. |

## Deliberately NOT assigned

Naming these matters as much as the list above, because an unassigned doc should be unassigned *on purpose*:

- **`SPATIAL-FRONTIER-WATCHTOWER.md`** — defines the WSE and the trit, which aepinoia now implements. It is
  the **IVE programme's** doc, not the scape's. V01 *consumes* the trit definition and must not start
  editing that spec.
- **`4DGS-RND-PLAN.md`**, **`INFINITE-VOXEL-ENGINE-IVE.md`**, **`GPU-DRIVEN-ADAPTIVE-RENDER-*.md`** — the
  renderer programme. V01 is r128 WebGL with CDN globals; these are WebGPU-gated and would mislead anyone
  who took them as instructions for this line.
- **`MIRROR-*.md`**, **`HYPER-SIGIL-BRIEF.md`** — the other line's canon. The Compass reads their data
  contract and must not edit their docs.
- The remaining ~120 — agents, economy, council, hardware. Genuinely elsewhere.

## What the assignment does mechanically

`tools/build-codex-index.mjs` reads the Tier tables above, resolves each `rnd/NAME.md`, and emits it as a
Codex node in the `assigned` layer. Measured qualities come from the real file, exactly as for V01's own
docs — so a long unstructured doc looks different from a short heavily-cited one, and that difference is
visible before you open it.

If a row here names a file that does not exist, the builder **says so and skips it** rather than emitting a
node pointing at nothing. A reading list that quietly loses an entry is worse than one that complains.
