# V01 — the dreamfield at its pre-rebuild peak (30 Jul 10:53)

> **This is no longer a frozen archive.** As of 2026-08-06 `/dreamfield1/` is a live development line running
> in parallel with `/dreamfield/`. This file remains the *provenance* record — what was restored and what was
> deliberately changed on the way in. The line's charter, boundaries and rnd system live in
> **`rnd/dreamfield1/README.md`**. Everything below describes the starting state, not a promise that the
> files still match it.

Restored from `e710f84` *"Saturn's rings, and the Moon put where it actually is"* — **the last commit before
the major change**.

## The major change, measured

`7cfd3d8` (30 Jul 15:22) *"cleared and rebuilt from the galaxy down"* deleted 79% of the page in one commit:

| | before (`e710f84`) | after (`7cfd3d8`) |
|---|---|---|
| index.html | **52 KB** | **11 KB** |
| script tags | **60** | **5** |
| field modules | **36** | **3** |

Everything since has been slow re-accretion — 3 → 13 by that evening → **18 today**. The live dreamfield
still carries only half the modules this page had.

## Why 30 Jul 10:53 and not 29 Jul

This restore originally used `d0a16c8` (29 Jul 23:45). The peak is four hours later and strictly larger —
three commits sit between them, adding **`field-mobile.js` (327 lines, the real phone layout, which the
29 Jul build has none of)**, the published-ephemeris fix, and Saturn's rings with the Moon correctly placed.

A side effect worth noting: at 29 Jul, `celestial.js` and `field-orrery.js` in `/farmforge/lib/` differed
from today and had to be pinned. By 30 Jul 10:53 both had been updated to their current content, so **all
28 shared `/farmforge/lib/` modules are byte-identical to today** and nothing needs pinning at all.

## What runs

21 modules mount: Cam · Shells · Orbits · Ovation · Planets · Suntrack · Cockpit · **Mobile** · Xela ·
Dreams · FUI · Volumetrics · Flight · Invite · Warp · SkyEnv · Audio · Beacons · Roster · Console ·
Earthskin — 178 UI elements, 0 page errors, 0 console errors, 0 failed requests.

Roughly a third of those layers are not in this folder: `field-beacons`, `field-roster`, `field-console`,
`field-flight`, `field-fui`, `field-invite`, `field-warp`, `field-sky-env`, `field-audio` and
`field-orrery` live in `/farmforge/lib/` and are shared with the rest of the site.

## Seven modules are permanently lost — do not go looking again

`field-drydock` · `field-ship` · `field-board` · `field-shipsys` · `field-designtree` · `field-trails` ·
`field-wish`

They were **never committed on any branch** — their `<script>` tags landed in `bbbd388`/`e6b60b3` while the
modules stayed uncommitted in another agent's session and were lost with it. Re-verified during this
restore: no add in `git log --all --diff-filter=A`, and nothing in the repo, `attic/` or `.worktrees/`.

Commit `e25a32b` chose to record the loss rather than hide it — each tag is
`type="text/plain" data-missing-module="1"`, an unsupported type that is neither fetched nor executed, so
no 404 and no MIME error, while the tags **and their design comments survive verbatim** (they cite
`rnd/SPLAT-EARTH-RESEARCH.md` and `rnd/DRYDOCK-CONCEPT.md`, so the intent is recoverable even though the
code is not). That state is preserved here exactly. To restore one: re-add the file, delete the two
attributes.

`field-lens.js` was the one recoverable case — a live tag with no committed file, whose copy appeared in
`legacy/` on 30 Jul (`7cfd3d8`). It is restored, making V01 marginally more complete than the snapshot
actually was. That is the only deliberate departure.

## The badge is re-admitted on phones deliberately

`field-mobile.js` stands down every panel outside its thumb-set whitelist with an inline `display:none`
(its line 164) and re-admits its own KEEP list with `display:block!important` from a stylesheet (line 83).
This badge is not part of the archive, so it was stood down too and measured **0×0 on a phone**. Rather
than edit an archived module, the page uses the archive's own mechanism: `body.df-phone #df1-badge
{display:flex!important}` — a stylesheet `!important` beats an inline declaration that lacks one.

## Shared, not duplicated

`skrolls/scroll.glb` (7.1 MB) is byte-identical to the live copy, so this folder references
`/dreamfield/skrolls/scroll.glb`.

## The three versions

| | commit | date | character |
|---|---|---|---|
| `/dreamfield1/` | `e710f84` | 30 Jul 10:53 | **pre-rebuild peak — 36 module refs, the full dev UX stack** |
| `/dreamfield2/` | `5305064` | 30 Jul 20:04 | five hours after the rebuild — 13 modules, jelbean era |
| `/dreamfield/` | live | today | 18 modules — XELA, HDRI/EXR/video, cockpit, radar+chat |

Every module path here was rewritten from `/dreamfield/` to `/dreamfield1/` on restore, because the page
loads everything by absolute path — a plain copy would have produced the old shell running today's modules.
`/api/dreamfield/where` is deliberately **not** rewritten: the archives and the live field share one backend.
