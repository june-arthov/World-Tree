# V01 — the 29 Jul dreamfield, restored

Restored from `d0a16c8` (2026-07-29 23:45, *"every button audited — 0 throwing, 0 unreachable"*), the last
commit before `7cfd3d8` (30 Jul 15:22) *"cleared and rebuilt from the galaxy down"* moved the whole UX layer
stack into `legacy/`. This is the version with the dev layers still wired in.

## What runs

20 modules mount at load: Cam · Shells · Orbits · Ovation · Planets · Suntrack · Cockpit · Xela · Dreams ·
FUI · Volumetrics · Flight · Invite · Warp · SkyEnv · Audio · Beacons · Roster · Console · Earthskin —
173 UI elements, 49 live scripts, 0 page errors, 0 failed requests.

Note that roughly a third of those layers are not in this folder at all: `field-beacons`, `field-roster`,
`field-console`, `field-flight`, `field-fui`, `field-invite`, `field-warp`, `field-sky-env`, `field-audio`
and `field-orrery` live in `/farmforge/lib/` and are **shared** with the rest of the site.

## Why two files are pinned

Of the 28 `/farmforge/lib/` modules this page loads, **26 are byte-identical** to their 29 Jul state and are
referenced live. Exactly two drifted since:

| module | 29 Jul | today |
|---|---|---|
| `celestial.js` | 11,877 B | 20,788 B |
| `field-orrery.js` | 7,329 B | 8,361 B |

Both are pinned under `pinned/` and the page points at those copies, so this archive runs period-correct
code rather than an old page quietly driven by today's shared libraries. If a future change to
`/farmforge/lib/` needs to reach V01, delete the pinned copy and restore the `/farmforge/lib/` reference —
do not edit the pinned file, it is a snapshot.

## Seven modules are permanently lost — do not go looking again

`field-drydock` · `field-ship` · `field-board` · `field-shipsys` · `field-designtree` · `field-trails` ·
`field-wish`

They were **never committed on any branch** — their `<script>` tags landed in `bbbd388` and `e6b60b3` while
the modules themselves stayed uncommitted in another agent's session and were lost with it. Verified again
during this restore: `git log --all --diff-filter=A` finds no add for any of them, and a filesystem search
across the repo, `attic/` and `.worktrees/` turns up nothing.

Commit `e25a32b` (29 Jul) chose to record the loss rather than hide it: each tag is
`type="text/plain" data-missing-module="1"`, an unsupported script type that is neither fetched nor
executed, so no 404 and no MIME error, while the tags **and their design comments survive verbatim**. Those
comments cite `rnd/SPLAT-EARTH-RESEARCH.md` and `rnd/DRYDOCK-CONCEPT.md`, so the intent is recoverable even
though the code is not. To restore one: re-add the file and delete the two attributes.

`field-lens.js` was the one recoverable case — it had a **live** tag on 29 Jul but no committed file, and a
copy appeared in `legacy/` on 30 Jul (`7cfd3d8`). That copy is restored here, so V01 is marginally more
complete than 29 Jul actually was. That is the only deliberate departure from the snapshot.

## Shared, not duplicated

`skrolls/scroll.glb` (7.1 MB) is byte-identical to the live copy, so this folder references
`/dreamfield/skrolls/scroll.glb` instead of carrying its own.

## The three versions

| | date | character |
|---|---|---|
| `/dreamfield1/` | 29 Jul | this one — the full dev UX layer stack |
| `/dreamfield2/` | 30 Jul | after the galaxy-down rebuild, before XELA and the restyle |
| `/dreamfield/` | current | XELA, HDRI/EXR/video skies, cockpit, radar+chat, phone model |

Every module path in this folder was rewritten from `/dreamfield/` to `/dreamfield1/` on restore, because
the original page loads everything by absolute path — a plain copy would have produced the old shell running
today's modules. `/api/dreamfield/where` is deliberately **not** rewritten: both the archives and the live
field should talk to the same backend.
