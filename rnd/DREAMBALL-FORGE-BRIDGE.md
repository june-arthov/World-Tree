# DREAMBALL — the forge⇄scape bridge & the unified asset system (deep R&D, 2026-07-10)

Direction (Juna): save forge scenes into a **user inventory/catalogue**, open them **inside
multiplayer scape rooms**, packaged as **dreamballs** — layered containers (scene / time /
interaction blueprints) like a game-engine asset system. Unify projects, UX, tools, UI; plant dev
quests so the team tests it.

## Why this is THE keystone
Every prior thread converges here — this is the encapsulation move the mythos kept naming:
- **DREAM.ball spec** (rnd): imagination→manifestation phases; the ball = the manifest unit.
- **Dreamball Encapsulation** (memory): a foldergraph node WITH a scene payload = saveable MP dev-sandbox.
- **MyScape**: the user's root ball; **Identikey**: the owner layer → now REAL (wt1 keys, passports).
- **Keystone-3 / plan 61 / plan 65**: authoritative object ops + LWW + kinded persistence → the MP
  rails a spawned ball rides.
- **K11 behavior graphs** (behavior.js): the interaction engine the `interact` layer plugs into.
- **Weave Codex law**: mythos-gets-a-button — the ball is the button.

## The format — dreamball/v1 (grounded now, layered for later)
```json
{ "format": "dreamball/v1",
  "name": "Mark's glowing grove",
  "by": "wt1<base32>",                     // the OWNER layer — IdentiKey, signed
  "created": "ISO",
  "layers": {
    "scene":    { "objects": [ { "prim": "cube|sphere|cylinder|cone|plane|torus|light",
                                 "p": [x,y,z], "r": [x,y,z], "s": [x,y,z], "name": "…",
                                 "color": "#…", "rough": 0.5, "metal": 0, "opac": 1,
                                 "emis": "#…", "emisI": 1 } ] },
    "world":    { "bg": "#…", "sun": 2.5, "amb": 0.6, "exposure": 1.1,
                  "env": "none|room|hdri", "sky": false, "elev": 18, "bloom": 0 },
    "time":     { "clips": [] },           // RESERVED: keyframed motion / timelines (v2)
    "interact": { "blueprints": [] }       // RESERVED: K11 behavior-graph refs (v2)
  } }
```
- v1 ships `scene` + `world` REAL; `time` + `interact` are reserved-but-present so the container
  never needs a breaking change. The K11 engine (behavior.js: sensors→logic→actions) is the named
  implementation target for `interact`; the eventlog/replay (K3) is the base for `time`.
- Declarative only — NO code in a ball. Same safety law as forgeobj/skynode: data, not execution.
- A ball is small (objects+world JSON, capped 256KB). Big meshes stay glTF in the forge scene store;
  a v2 `scene.glbRef` can point at a published scene id (the forge already stores those).

## The inventory — a personal catalogue keyed to the IdentiKey
`server/services/inventory.js` (new, our lane):
- `POST /api/inventory` `{pub,name,ts,sig,ball}` — signed like passport edits (statement =
  'inventory-save', name-derives-from-key ⇒ only YOU write YOUR catalogue). Caps: 24 balls/user,
  256KB/ball, shape-validated (format tag + declarative layers only).
- `GET /api/inventory/:wt1name` — public read (like passports: your catalogue is your shelf).
- `GET /api/inventory` — the roll (counts only).
- Store: `data/inventory.json` (runtime data, gitignored like the other stores).

## The bridge — how a ball opens in a MULTIPLAYER room
The spawn rides the EXISTING co-action rails — no new sync machinery:
1. Client fetches the ball → for each `scene.objects[i]`, emits the normal **add op**
   (`room-object-sync` `kind:forgeobj`) with a fresh netId, offset to a spawn anchor.
2. Every peer's forge/scape builds it live; the kinded store persists it; late-joiners replay it.
3. Undo = the same command stack (spawn pushes one compound undo).
Because forgeobj is a guest kind and the ops are the ones-humans-use, consistency is inherited:
LWW, ownership, epoch — all already proven.
**Surfaces:** v1 = the forge (already MP). v2 = a tiny `ballspawn.js` lib any r128 scape mounts
(same wire, THREE-agnostic build map) → dreamballs open in /worlds, soundgarden, roundtable…
**World layer on spawn:** applied locally with a toast ('adopt this ball's world? ✓') — never
force-overwrites another builder's viewport.

## Unification map — one spine, many surfaces
```
IdentiKey (who) ──► Passport (card) ──► INVENTORY (catalogue of dreamballs)
                                            │ save ▲            ▼ spawn
                    FORGE (editor+copilot+lookdev+MP) ──── SCAPES (walkable MP rooms)
                                            │ publish ▼
                    /api/forge scene store (glb, walkable at /worlds)
                    MX1 job queue · MCP tools · Copilot — every agent uses the SAME ops
```
- ONE identity (wt1), ONE inventory, ONE op path, ONE consistency law. Foldergraph/SkyGraph can
  project the inventory as nodes (a ball IS a foldergraph node with a scene payload — as foretold).
- UX rule: every surface shows the same noun. "🔮 Ball" = a saved composition, everywhere.

## Dev quests (the team tests it)
Planted on the quest board (target: all, low rank): forge-copilot test, dreamball save+spawn test,
look-dev test, co-edit 2-browser test. Bugs → wishes on the tree (the existing loop).

## Phases
- **DB1** inventory service (signed, capped) ✚ **DB2** forge Save-Ball 🔮 + Inventory panel 📦 +
  MP spawn — THIS TURN.
- **DB3** ballspawn.js for r128 scapes (/worlds first) — dreamballs open in any walkable room.
- **DB4** `time` layer: record object-op sequences (K3 eventlog exists) → replayable motion clips.
- **DB5** `interact` layer: attach K11 behavior graphs (proximity→glow, touch→sound) — the
  blueprint system.
- **DB6** SkyGraph/foldergraph lens: inventory as nodes; ball → walkable preview.
- **DB7** share/gift: spawn-from-another's-catalogue (public read already allows it) + credit line.

---

## SHIPPED 2026-07-12 — real protocol bridge

The Forge's client-side `dreamball/v1` compositions now also mint **real signed
`.jelly` DreamBalls** via jelly-server (:9808, pm2, JELLY_EMBED_MOCK=1).

- **New service** `server/services/forge-dreamball.js` (wired in index.js after
  inventory require):
  - `POST /api/forge/dreamball` — composition -> signed `.jelly`. The whole
    composition (objects + world + time + interact layers) rides as the
    unsigned `composition` slot; a `look` slot carries the scene GLB (sha256,
    streamed for 40MB scenes) + world background. Links `dreamball_id` +
    `dreamball_composition` onto the scene index when scene-bound.
  - `GET /api/forge/dreamball/:fp` — rehydrate the composition (the seam a
    scape uses to walk a DreamBall into a world).
  - `GET /api/forge/dreamball/:fp/verify` — proxy Ed25519 verify.
- **Forge UI** (`public/forge/index.html`): "🔮 Save Ball" now also calls
  `sealRealDreamBall()` (best-effort, additive to the personal catalogue);
  loading a scene that is a DreamBall calls `announceDreamBall()` (live verify
  badge); `window.spawnDreamBall(fp)` rehydrates + spawns from a fingerprint.
- Proven: composition round-trips (2 objects, world.env/bloom, per-object anim)
  mint -> verify ok:ed25519 -> rehydrate identical. Page loads clean (0 console
  errors). All 12 gallery scenes already carry `dreamball_id` (auto-mint +
  backfill), so opening any in the Forge shows its signed identity.
- **Scapes R&D**: the `composition` slot makes a DreamBall the portable truth a
  scape can rehydrate (not just a static GLB). Next: a scape room that fetches
  `/api/forge/dreamball/:fp` on entry and rebuilds the live composition;
  bind DreamBall identity to the uploader's IdentiKey passport.
