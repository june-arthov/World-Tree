# DREAMFIELD V01 — a second development line

`/dreamfield1/` stopped being an archive on 2026-08-06. It is now a **live development line**, developed in
parallel with `/dreamfield/`, which continues under its own owner.

Provenance: restored from `e710f84` (30 Jul 10:53) — the last commit before `7cfd3d8` *"cleared and rebuilt
from the galaxy down"* deleted 79% of the page (52 KB → 11 KB, 60 script tags → 5, 36 field modules → 3).
V01 is the branch of the work that kept those 36. Full restore record: `public/dreamfield1/RESTORE-NOTES.md`.

## The two lines

| | owner | path | character |
|---|---|---|---|
| **V01** (this line) | this console | `public/dreamfield1/` | the 36-module dev UX stack — cockpit, crew, roster, console, beacons, flight, warp, orrery, drydock lineage |
| **live** | the other line | `public/dreamfield/` | 18 modules — XELA, HDRI/EXR/video skies, cockpit six-pack, radar+chat |

## Why this needs no git branch

The two lines share **no module files**. Every `field-*.js` in `public/dreamfield1/` is that line's own copy,
and the page loads them by absolute `/dreamfield1/` paths. Two people editing different folders on one branch
produce zero conflicts, both deploy live at once, and neither has to rebase to see the other's work.

A git branch would add merge overhead to buy conflict-avoidance that folder separation already gives for
free. Take one only if the lines need to deploy *independently* — that is a deployment problem, not a source
problem, and it is not one we have.

## What IS shared, and how that is policed

Three things genuinely overlap. Two are fine; one needed a tool.

**1. `/farmforge/lib/` — 28 modules, the real risk.** A third of V01's layers are not in its folder at all:
`field-beacons`, `field-roster`, `field-console`, `field-flight`, `field-fui`, `field-invite`, `field-warp`,
`field-sky-env`, `field-audio`, `field-orrery`, plus `celestial.js`, `GLTFLoader`, `meshopt` and friends. An
edit made for the live field changes V01 **silently**, without a single file in `public/dreamfield1/` being
touched.

Forking all 28 would prevent that and would be the wrong fix — it freezes V01 out of every genuine shared
improvement and rots it. Instead the exact bytes are recorded in `shared-deps.manifest`, and:

```bash
node tools/check-dreamfield1-deps.mjs            # DEPS-OK | DEPS-DRIFTED (names the commit that moved it)
node tools/check-dreamfield1-deps.mjs --accept   # after deciding a change is good for V01 too
```

Drift is a **decision**, not a failure: adopt it, or copy the old blob into `public/dreamfield1/pinned/` and
repoint that one `<script src>`. The gate compares bytes, not behaviour — `check-dreamfield-live` and
`check-field-buttons` are what prove V01 still works.

**2. Server APIs — shared on purpose.** `/api/dreamfield/where`, `/api/forge/field/*`. Both lines should talk
to one backend; that is the point of running them side by side. Server changes stay in `server/**` and follow
`./safe-restart.sh` as always.

**3. `skrolls/scroll.glb`** — 7.1 MB, byte-identical, referenced from `/dreamfield/` rather than duplicated.

## Boundaries this line does not cross

- **`public/dreamfield/` is not ours.** Do not edit, restyle or "fix" it to match V01. The only touch V01 has
  ever made there is the version-switch link.
- **`web/` remains off-limits entirely** (CLAUDE.md).
- **Do not add a module to `/farmforge/lib/` for V01's sake.** If a layer is V01's, it lives in
  `public/dreamfield1/`. Shared code is shared because both lines need it, not because it was convenient.
- **Seven modules are permanently lost** — `drydock`, `ship`, `board`, `shipsys`, `designtree`, `trails`,
  `wish` were never committed on any branch. Their tags survive as `type="text/plain" data-missing-module="1"`
  with their design comments intact. Reviving one is a **rebuild from the comment**, not a recovery; do not
  spend time hunting for the files again.

## The rnd system

```
rnd/dreamfield1/
  README.md              this — charter, boundaries, how the lines stay apart
  rnd-log.jsonl          append-only record, same schema as game-workspace/rnd-log.jsonl
  shared-deps.manifest   the 28 shared blobs V01 was pinned against
```

`rnd-log.jsonl` schema — one JSON object per line, matching the existing house format:

```json
{"t":"ISO-8601","agent":"who","area":"subsystem","kind":"log|finding|decision|risk","what":"what happened","next":"what it implies"}
```

Append, never rewrite. It is the line's memory across sessions and across the drops master's phone takes.

## Task tracking

`bd` only — per CLAUDE.md, no markdown TODO lists. V01 work is tagged in the issue text so it can be filtered
from the live field's work.
