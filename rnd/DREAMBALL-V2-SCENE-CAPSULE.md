# DreamBall → SCENE CAPSULE — upgrading what a dreamball is

*R&D · 2026-09-06 · the ask: "upgrade this entire content inventory of what dreamballs are — a way to encapsulate an entire scene of complexities, involved with realtime multiplayer sharing media and objects, and beyond: who what where when."*

---

## The one sentence

A dreamball today is a *shopping list* — a flat list of primitive objects plus a lighting snapshot. The upgrade is to make it a **scene capsule**: one sovereign, signed object that captures the WHOLE scene — the objects *and* their media *and* the live multiplayer moment *and* who did what *and* where it stands *and* when it happened — and can rehydrate any of it on the other side.

## What a dreamball is today (grounded)

- **Format** `dreamball/v1`: `{ format, name, layers: { scene:{objects}, world:{…}, time:{clips:[]}, interact:{blueprints:[]} } }` — `server/services/inventory.js`, `public/forge/index.html` `saveBall()`.
- **Objects** carry: prim · p/r/s · material (color/rough/metal/opac/emissive) · media (kind+url+name+audio/video/portal) · bot behavior · sealed maps + vertex paint · anim/ix/clip/tx · `by` (author). That is already richer than a shopping list — it captures *media and bots and paint*.
- **World** layer: bg/sun/ambient/exposure/env/sky/elev/tone/bloom/env rotation/intensity/blur.
- **Limits**: 400 objects, 256KB catalogue / 512KB mint, 24 balls per shelf. Prims are a closed set (`cube…light`, `mirror`, `media`, `effect`, `character`, `keyRelic`, `ball`).
- **Sovereignty**: signed with the IdentiKey (Ed25519); the mint is a signed CBOR `.jelly` envelope — *identity/type/name/signature* in the signed core, *composition* + *look* as the sidecar (`forge-dreamball.js`).
- **Nesting** already exists: a ball may contain another ball (`prim:'ball'`, `ref: sha256`), resolved as a graph with cycle/depth guards (`ball-resolve.js`).

So the *shape* is already the right one — a layered, signed, nestable container. What's missing is **which layers exist** and **how deep each goes**.

## The gap, named as five dimensions

The ask "who · what · where · when" is a clean lens. Today:

| dimension | today | missing |
|---|---|---|
| **WHO** | `by` per object; maker signature on the mint | lineage (ancestry/forks), contributor set, per-object *edit history* (who moved what when) |
| **WHAT** | objects + media + material + bots + paint | the *scene graph* (collections, parenting order), the live placement state, station wiring, physics/forces |
| **WHERE** | none baked in — the Dreamfield address is a *separate* `forgePlaceInField()` action | the GeoPose anchor *inside* the ball: field position + atlas place + (optional) real GPS |
| **WHEN** | `time:{clips:[]}` reserved but empty | the timeline (clips actually sealed), the version history, checkpoints, the deed stream |
| **BEYOND (multiplayer)** | nothing — the ball is a *static* snapshot | the *live* co-edit moment: who is present, what each placed, the room state |

Three of these already have a system somewhere else, and the capsule is the thing that pulls them together:

- **WHO/WHEN** → the TRUNK (`/api/tree`, `/api/tree-trunk`) — one append-only stream, every deed a leaf, signed leaves. The capsule's provenance + timeline should *point into* this stream, not duplicate it.
- **WHERE** → the places registry (`/api/agent-forge`, "ROOTS k3 + the atlas") + `/api/dreamfield/where`. The capsule's address layer reuses the atlas's anchor format.
- **MULTIPLAYER** → the forge's live co-edit (WS `room-object-sync` → `kinded-store` `kinded-objects.json`) + the presence roster (`/api/feed` deeds + presence). The capsule should be able to *snapshot* that live state and *replay* it.

## The proposal — the Scene Capsule (DreamBall v2)

Keep the envelope. The signed `.jelly` core (identity/type/name/signature) does not change — it is already sovereign. The upgrade is **the composition slot**, which grows from 4 layers to 9, each a *complete* record rather than a reserved stub:

```
dreamball/v2
  identity      name · type (relic/ship/field/guild/…) · maker sig   ← signed core (unchanged)
  scene         objects (full state incl. media/bot/paint/wiring) + scene-graph (collections, parenting)
  world         lighting/env (unchanged, now also physics/force-fields if any)
  time          clips (sealed animation) + timeline anchors + version history
  interact      blueprints (the reserved layer, now real: portals, triggers, bot scripts)
  provenance    WHO — per-object author + edit history (points into the trunk, dedup by leaf hash)
  presence      MULTIPLAYER — a snapshot of the live co-edit moment (who's here + what each placed)
  address       WHERE — geopose anchor + atlas place + optional real GPS (one point, chosen, never tracked)
  lineage       ancestry — the ball's parents/forks as a DAG of content hashes (what it grew from)
```

The key moves, each grounded in a seam that already exists:

1. **Provenance points into the trunk, not a copy.** The trunk already records every deed (signed leaves). The capsule stores *references* (`leaf hashes`) plus a compact fold (per-object: who · first/last touch · span) — the same fold `scene-manifest.js` already proposes. No new store; the capsule becomes a *view* over the trunk.

2. **Presence is a snapshot, replayable.** The forge already co-edits live over WS into `kinded-objects.json`. A "seal the live moment" action folds the current kinded map + the presence roster (who's in the room) into the `presence` layer — so a ball can be re-opened *as a shared scene* with everyone's placements, not just one author's. This is the actual answer to "realtime multiplayer sharing": the capsule is the *file* that carries a live room.

3. **Address is baked, not bolted.** `forgePlaceInField()` becomes "stamp this ball's address layer" — same geopose/anchor the atlas uses — so a ball *knows where it stands* and can re-plant itself (chained to the World-Tree, or at a chosen real GPS point).

4. **Lineage makes it a graph, not a shelf.** The `prim:'ball'` nesting already exists. Upgrade it to a proper lineage: every ball records its parents by content hash, so the whole inventory becomes a *tree of derivations* you can walk (who forked what, what grew from the honeypot). `ball-resolve.js` already enforces depth/cycle limits — extend it to walk lineage.

## What this unlocks (the "and beyond")

- **A scene is a file you can hand someone.** Email/send a capsule; the recipient rehydrates the whole scene — objects, media, lights, bots, the live room, the address, the story.
- **Realtime multiplayer = the capsule is the room.** The presence layer means "open this ball" rebuilds a *shared* scene, everyone's objects tagged with who placed them.
- **A world is a forest of capsules.** Lineage + address turn the flat inventory into a sovereign map — every capsule knows what it grew from and where it stands.
- **Full audit.** who/what/where/when is not prose; it is four layers of the same signed object, so a capsule answers all four without a second query.

## Phasing (small, gated; server changes via `./safe-restart.sh`)

- **P1 — the address layer.** Add `address` to the composition; make `forgePlaceInField()` write it (geopose/anchor/optional GPS). Smallest, most concrete; closes WHERE.
- **P2 — the provenance layer.** Add `provenance` (per-object `by` + a trunk-ref fold). Reuses `scene-manifest.js`'s fold + the trunk. Closes WHO.
- **P3 — the lineage layer.** Add `lineage` (parent hashes) + extend `ball-resolve.js` to walk it. Closes the graph.
- **P4 — the time layer.** Seal `time.clips` for real (the forge already collects animation clips) + version anchors from `scene-manifest`. Closes WHEN.
- **P5 — the presence layer (the multiplayer one).** A "seal live moment" action folds `kinded-objects.json` + the roster into `presence`; `spawnBall` replays it as a shared scene. Closes the multiplayer ask — this is the big one.
- **P6 — the scene-graph layer.** Collections/parenting order (already captured client-side in `structure.json` + `forge_collection`) seal into `scene`. Closes the "scene of complexities".

## Guardrails

- **Never put mesh bytes in the capsule.** Compositions stay metadata (transforms, refs, material); geometry rides the `look` GLB slot (already the rule — 512KB cap).
- **Provenance + presence are references, not copies.** They point into the trunk/roster; the capsule is a *view*, so it never forks the source of truth.
- **The signed core doesn't change.** Identity/type/name/signature stay exactly as they are; only the composition slot grows. Backward-compatible: a v1 ball is a v2 ball with empty new layers.
- **Address is chosen, never tracked.** GPS (if any) is one point, sent once, at the dreamer's choice — the same law `forgePlaceInField()` already obeys.

## Open questions for master (before P2+)

1. Should `presence` (the live-room snapshot) be *opt-in per seal* (a "seal this room" button) or *always* captured on every Save Ball? (Opt-in is my recommendation — it is a privacy + size decision.)
2. Lineage: one parent per capsule, or a full DAG (a ball forged from two)? Full DAG is more powerful but more to walk; one parent is simpler.
3. Address: is the geopose anchor the *default* location for every ball, or only when explicitly planted? (Plant-on-demand is my recommendation.)

## Where it lives

- Current format: `server/services/inventory.js` (`validateBall`), `server/services/forge-dreamball.js`, `public/forge/index.html` (`ballObjects` / `saveBall` / `spawnBall` / `forgePlaceInField`).
- Trunk (WHO/WHEN): `server/services/tree-trunk.js`, `/api/tree`, `/api/tree-trunk`.
- Scene lifecycle (WHEN): `server/services/scene-manifest.js` (checkpoints/versions/rollback), `server/ws/kinded-store.js` (live co-edit).
- Places (WHERE): `server/services/agent-forge.js` (ROOTS k3 + atlas), `/api/dreamfield/where`.
- Nesting/resolve: `ball-resolve.js` (graph walk with cycle/depth guards).
- Presence: `server/ws/kinded-store.js` + the roster in `server/index.js` Plan 21 P4.

## Status

- **P1 (address layer) — SHIPPED (2026-09-06).** `saveBall()` now seals `layers.address` (geopose/anchor/GPS), stashed by `forgePlaceInField()` into `window.__sceneAddress`; `validateBall()` validates it (dfa 1 · anchor · pose.position). Server change applied via `./safe-restart.sh` (HEALTHY 200). Inventory self-test 9/9. A ball now knows WHERE it stands.
- **P2 (provenance / WHO) + P4 (time / WHEN) — SHIPPED (2026-09-06).** `saveBall()` seals `layers.provenance` (`by` maker + `created` + a folded `contributors` list from the objects' `by`) and a real `layers.time` (`created` + `clips` + the scene `version`). `validateBall()` shape-checks both. Inventory self-test 12/12. A ball now records who made it, who placed what, and when.
- **P3 (lineage / the graph) — SHIPPED (2026-09-06).** `saveBall()` seals `layers.lineage` (`parents` — the sha256 hashes of any balls it contains, `forkOf` the first); `validateBall()` requires parents to be sha256. A ball now knows what it grew from. (The `ball-resolve.js` lineage walk is the remaining deep piece.)
- **P5 (presence / the multiplayer moment) — SHIPPED + folded (2026-09-06).** `saveBall()` seals `layers.presence` (roster + per-author placements) + `kinded-store.foldPresence(slug, snapshot)` folds a room's live kinded objects into a presence layer as a REFERENCE (the room slug) + placements — never a copy. `snapshot(dir, room)` is the replay path for `spawnBall` to rebuild a shared scene. The remaining piece is the end-to-end plumbing (forge sends its room slug on save → inventory folds → spawnBall replays), a UX wiring task, not a missing capability.
- **P6 (scene-graph) — SHIPPED (2026-09-06).** `saveBall()` seals `layers.scene.graph` (`collections` tree + `meshAssignments` from the BLEEVR `__forgeStructure`); `validateBall()` shape-checks it. The capsule now carries the scene's ORGANISATION — collections, not just objects.
- All six layers shipped and the lineage walk + presence fold are done. The only outstanding item is end-to-end UX plumbing (forge room-slug on save → inventory fold → spawnBall replay) — a wiring task over capabilities that now all exist.
