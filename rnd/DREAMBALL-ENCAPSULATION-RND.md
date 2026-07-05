# R&D (open-ended) — Dream Balls as encapsulated dev-sandboxes: MyScape · Dreamfield · sovereignty

> Exploration with Juna/Mark 2026-07-05. Experience-design vision: encapsulate complex multiplayer scenes
> as saveable **project dev-sandboxes** (Dream Seeds → Dream Balls), with layers of time / milestones /
> finance, personal inner-space UX + outward sharing, a Dreamfield GPS bridge to the real world (humanitarian
> / education / community), resources / teams / travel — all owned via Identikey (digital sovereignty).
> Open-ended; grounds to the foundation we already have. Ties [[dreamball-spec]] [[dream-economy]]
> [[captain-duke]] [[skygraph-folder-vr]] [[dreamball-rendering-spec]] [[dreamball-onboarding-plan]].

## 0. The aha — the encapsulation engine already exists (foldergraph-core)
Everything below is one idea at different scales: **a node that can be entered, that owns contents, and that
saves.** We built that this week — `foldergraph-core`: a node with `{id, owner, state, realm, parent, contents,
quality}`. So the vocabulary maps 1:1, no new engine:
- **Dream Seed** = a node in `state:'wish'` (an intention; only WHY filled).
- **Dream Ball** = a node in `state:'folder'/'built'` **with a scene payload** — an *entered* space that holds
  contents (objects, sub-balls, media) + a live room.
- **MyScape** = a user's ROOT ball — their inner space, the folder everything of theirs hangs under.
- **The Dreamfield** = the whole graph rendered spatially (2D/3D/VR — we have all three surfaces).
Encapsulation = the folder boundary. Save = serialize the node + its payload. It's already the shape.

## 1. Anatomy of a Dream Ball (the encapsulation record)
A ball extends the folder-node with the dimensions the vision needs:
```
DreamBall = Node + {
  scene:  { objects:[…], layout, env, glbRefs:[/scenes/…] },   // the 3D contents (blenderload + object-sync)
  room:   "ball-<id>",                                          // its own MP room (net.js) — enter = presence
  time:   { created, milestones:[{title,at,done}], timeline },  // layers of time
  ledger: { seeds:<value>, flows:[{from,to,amount,kind}], blocks:[…] }, // finance flows + blocks (dream-economy)
  team:   [{userId, role, assignment}],                         // roster + assignments
  geo:    { lat, lng, alt } | null,                             // the Dreamfield real-world anchor (§4)
  share:  { visibility:'private'|'team'|'public', facets:['dev','art','product','media'] }, // outward face
  owner:  <identikey>,  provenance:[…]                          // sovereignty (§5)
}
```
None of this replaces foldergraph — it's the same node with richer metadata. A ball nests balls (`contents`)
→ recursive dev-sandboxes (a project ball contains milestone balls contains task balls).

## 2. MyScape — the personal inner space (UX of the self)
Each user gets a **root ball = their MyScape**: the space they arrange, their inner-world UX. Private by
default (sovereignty). Inside, they grow seeds → balls: their dev work, art, products, media — each a nested
ball. The **inner-space design** = the user authoring their own folder-world's layout/vibe (per-camera vibe
from [[dreamball-rendering-spec]]). The dashboard/SkyGraph is the 2D face; /skygraph3d the walkable face;
MyScape is *yours*. Outward perceivability (§3) is a deliberate act, never a default leak.

## 3. Inner ↔ Outer — the share membrane (perceive-ability)
The tension the vision names: **private inner space vs. shared outward face.** Model it as a membrane on
every ball: `share.visibility` (private/team/public) × `facets` (which faces show: dev · art · product ·
media). Sharing a ball = exposing chosen facets to chosen eyes — publish your art face public, keep the dev
face team-only. This is the outward "perceive my dev/art/product" the vision asks for, owner-gated. The
portal-mask mythos ([[portal-mask-mythos]]) is exactly this: a portal is a mask/screen *between people* — a
shared ball is a portal others can look through, at the facet you turn toward them.

## 4. The Dreamfield GPS bridge — space becomes real
Flip `geo` on and a ball **anchors to a real-world coordinate**. Now the Dreamfield isn't just abstract graph-
space — it's the planet. This unlocks the vision's biggest turn:
- **Real-world challenges, gamified** — a humanitarian task, an education mission, a community build becomes a
  geo-anchored quest ball; people near it (or caring about it) join its room, contribute, see the milestones
  fill, watch the ledger flow. Space + game + users + resources + travel, all literal.
- **Travel** = moving between geo-anchored balls (physically or virtually) — a WebXR AR mode ([[passthrough-mr-mode]])
  where a ball overlays a real location.
- **Communities** form around geo-balls; **resources/materials** are ledger entries; **team assignments** are
  roster roles. The game-world and the real-world share one coordinate system.
- Foundation note: this is a `geo:{lat,lng}` field + a map surface + AR — no new engine; WebXR immersive-ar
  (we have xrmode) + the same net.js rooms. Privacy is paramount here (sovereignty §5) — geo is opt-in, per-ball.

## 5. Identikey — sovereignty as the substrate (plugs in later)
Every node already carries `owner`. Identikey ([[captain-duke]]) formalizes it into **digital sovereignty +
data ownership**: the user holds the key; a ball's data is theirs; sharing is a grant they issue, revocable;
provenance is signed. Design so this plugs in as an *auth/ownership layer under the existing owner field* — the
share membrane (§3) becomes cryptographic grants, and the ledger (§1) becomes real value the owner controls.
Until then: `owner` = the vps_token identity (Identity.me()), and we design every write to be owner-scoped so
Identikey drops in without a rewrite. **Never build a feature that assumes central ownership of user data.**

## 6. Layers of time · milestones · finance (the project-sandbox dimensions)
A dev-sandbox needs more than space:
- **Time layers** — `time.milestones` + a timeline surface; a ball can be scrubbed through its history (the
  CRDT event log is the raw material — every op is stamped, so replay = time-travel).
- **Finance flows + blocks** — `ledger` (dream-economy: seeds = value-carriers, tributaries, blocks). A flow is
  a value edge between balls; a block is a gate. Deferred to real money via Identikey; modeled now as seeds.
- **Resources / teams / assignments** — roster + material ledger entries; the who/what/when/how-much lens
  already captures ownership + effort per ball.

## 7. How a ball gets encapsulated + SAVED (the concrete seam)
We already have the save spine: `/api/foldergraph` (nodes) + `/api/skygraph` (compositions) + `/api/scenes`
(GLBs) + live-objects.json (per-room objects). Encapsulation = **one serialized record**: the DreamBall JSON
(§1) + its scene payload + its live-objects, saved under `data/foldergraph/balls/<id>.json` (owner-scoped),
GLBs in `/scenes/`. Open a ball = load the record → build the scene (blenderload) → join room `ball-<id>`
(net.js) → CRDT weave live edits. Close/save = serialize back (debounced autosave — the blueprint concept).
Export = the whole ball as a portable JSON+GLB bundle (sovereignty: your ball, your file). This is a thin
extension of L1 (`foldergraph.js`), not a new system.

## 8. Dev-team quests (the wishing-tree, pointed at THIS)
Building this IS the game. The R&D phases become wishes → folders → built:
- **Q1** DreamBall record + save/load (extend foldergraph; open a ball = scene + room). *(buildable now)*
- **Q2** MyScape root-ball per user (owner-scoped) + the share membrane (visibility × facets).
- **Q3** Time/milestones surface (timeline; CRDT-log replay = time-travel).
- **Q4** Ledger (seeds/flows/blocks) — dream-economy, value modeled, money deferred to Identikey.
- **Q5** Dreamfield GPS (`geo` + a map surface + AR overlay). *(privacy-gated)*
- **Q6** Identikey sovereignty layer (owner → cryptographic grants). *(when Captain Duke's layer lands)*
Each a wishing-tree quest, gated the usual way (node-test → eyecheck → 2-client → human).

## 9. The open question we hold (not decide yet)
How much of a ball is *world* (3D scene) vs *document* (project data)? The power is that it's **both, and the
same node** — a walkable space that is also a living project record. The R&D stance: keep them unified (one
node, many facets), let the surface decide what to show (SkyGraph shows the document face; /skygraph3d + a
future /ball shows the world face). Don't fork them. That unity is the whole idea.

## 10. The `.ball` file — a portable world-in-a-zip (Mark's refinement)
A `.ball` is a **zip archive** = a game-engine cartridge + a project record. Contents:
```
myproject.ball  (zip)
├── manifest.json        # the DreamBall record (§1): owner, roles, mythos, north-star, share, geo, ledger
├── scene/               # the 3D environment(s) — GLBs, layout, env (blenderload-ready)
├── inventory/           # asset library (models, textures, media) — the "engine assets"
├── harnesses/           # AI harness configs (brain.js personas/system prompts scoped to this ball)
├── time/                # timestamps + milestones + the CRDT event log (replay = time-travel)
├── trust/               # connections: who's in, grants, links to OTHER .balls (the trust network)
├── ledger/              # finance tributaries — flows/blocks that support both UI + humans
└── media/               # dev / art / product / doc facets
```
This makes a ball **sovereign + portable** (export/import; your ball, your file — §5) and is the concrete
form of the save seam (§7). Implementable with a client zip (JSZip) or a server bundle; `manifest.json` IS
the foldergraph node. Balls reference balls (`trust/`) → the trust network of interconnected projects.

## 11. The door — a ball is a sphere until you're let in
From outside, a ball is just **a shaded sphere** (a shader-orb in the Dreamfield). Entering runs a **door
check** — the security membrane: **who · what · where · when · data-layers** (§3 share + §5 Identikey). The
door decides not just *if* you enter but *what layer* you enter at (§12). This is the portal-mask made literal:
the sphere's surface is the mask; the door is the grant.

## 12. Inside — the empty scene + the mirrored terminal (god-mode), class-gated
The inside is deliberately an **open-ended dev question** — EXCEPT for the one fixed cornerstone: a **mirrored
UI/terminal, exactly like the devterm page**, floating in an otherwise empty 3D scene. *That terminal is the
project* — god-mode control of everything in the ball. Grounding: **we already have this pattern** — the
devterm page (terminal + injected HUD) and roundtable's `termconsole`/`xterm3d`/`liveterm` (a terminal in a
3D scene). So "terminal-in-scene god-mode" is not new; it's devterm, placed inside a ball.
- **Class-layered access** (the reveal): the terminal + UI expose different powers by the user's rank —
  **cadet → scout → guardian → captain → sifu** (the XIBU Academy ranks — [[sifu-xibu-inner-voice]]). Low
  ranks see/act on their slice; higher ranks unlock deeper decisions (who decides what, by layer). The UI is
  *secondary/progressive*, gated by class — each player's own knowledge-graph, terminology, and media surface.
  God-mode is the sifu layer; a cadet gets a safe sandbox slice. (Maps to the WHO in the lens + Identikey grants.)

## 13. The Round Table = the ball's cockpit (the axiom starting block)
**Start every Dream Ball at the Round Table** — because it already *is* the birthing engine. `/roundtable`
([[roundtable-scene]]) is a circular floor + a **3-step podium** + parametric seating + **3D mind-maps** +
termconsole. Mark's spec of "a layered stack of a podium and a table with buttons to open/create keys, text
inputs to edit AI harnesses + project mythos + north-star + roles, and a nodegraph above the table for
mind-mapping/composing media" **is the Round Table, named as the ball cockpit.** The design:
- **The table** = the control surface: buttons (open/create/new-key), text inputs that write the manifest's
  **mythos · north-star · roles · AI-harnesses** (brain.js personas scoped to this ball).
- **Above the table** = a `nodegraph.js` mind-map for composing the project's data + media.
- **The podium layers** = the class stack (§12) — you approach the depth of UI your rank grants.
- So: enter a ball → arrive at its Round Table → humans + AI compose the project from the table + the nodegraph
  above it → the ball fills with scenes/assets/harnesses → it becomes a walkable dev-world.
This gives the "open-ended inside" a **fixed, familiar starting cockpit** — the axiom 3D engine-block — while
leaving everything past it free. The Round Table is where a ball is born and governed.

## The synthesis
A Dream Ball is **an owned, saveable, multiplayer space that is also a living project** — seeds grow into
balls, balls nest into MyScapes, MyScapes anchor (optionally) to the real world, and everything is the user's
to keep, share, or export. It rides the foundation we already built (foldergraph + net.js + avatar + the three
surfaces + the gates) — the vision is not a rewrite, it's the *metadata + surfaces* layered onto the spine.
The first real step whenever we choose to build: **Q1 — the DreamBall save/load record.**
