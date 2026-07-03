# SKYGRAPH — the spatial node-graph editor for the World-Tree dev field

> R&D + design. Mark: *"a sub-app in the devterm page UI — mind-map/graph the project, dovetail &
> fork from the framework, grip the nodes in a spatial field, edit + add, a wishtree + buttons inside
> it, a POEM visual node-graph editor with data/script indicators + connections as vertices & splines
> with flow direction, a VR option to grab & edit nodes spatially. Call it SkyGraph."*
> Shareable v0 (2D prototype, real project map): `claude.ai/code/artifact/02d83b07-1e4b-46c6-a946-0bc3bfbfef62`.
> Reconciliation law: concepts port, engines don't. Feeds/absorbs [[devfield-node-devterm]] (DF1
> nodegraph) + [[refine-systems-ux]] (Loom resources) + [[noda-integration]] ("one graph, many surfaces").

---

## 1. What SkyGraph is

**The graph editor we kept almost-building.** DevField wanted `nodegraph.js`; the POEM connectome is a
walkable graph; noda authors graphs as JSON; mindmap floats nodes in the air. SkyGraph is the ONE
spatial node-graph *editor* those all point at — a data-agnostic canvas that renders **any** node/edge
set (project structure · noda lore · DevField infra · Loom resources · a wishtree) as **vertices +
splines with flow direction**, and lets you **grip, edit, add, and fork** them — on the devterm page
in 2D and, the goal, in VR by hand.

Two lanes meet here (this is why Mark's building it):
- **Juna's map** — the framework, the scapes, the sign-in, the systems he built (the ground).
- **Mark's fork** — multiplayer + tool-UX, shared + share-first, *dovetailing off* the framework
  without having to own the whole thing. SkyGraph is the place you *see* the fork and the seam.

## 2. Security posture — why this shares safely (Mark: "outside any security")

SkyGraph reads **structure and metadata**, not the shell. Nodes are files/modules/scapes/resources +
their connections — public, non-sensitive. So it is safe to share and test with people **because it
never touches the sensitive path**: the `/devterm` root shell keeps its own basic-auth, and SkyGraph
neither embeds creds, proxies a ws, nor drives the shell. "Outside any security" = *this surface
doesn't need the boundary because it stays on the safe side of it.* (If SkyGraph ever wants live infra
state, it goes through DevField's DF-safe-1/2 read-only source, never the shell.)

## 3. Reconcile — reuse, don't add an engine (refine's lesson, our law)

| SkyGraph needs | Reuse (ours) | Not this |
|---|---|---|
| 3D nodes in space | `mindmap.js` (air nodes + grab) + the DF1 `nodegraph.js` layout | ❌ 3d-force-graph (npm/ESM) |
| grab/edit nodes in VR | `handkit` (point/grab/pinch) + `haptics` | ❌ react-three/xr |
| multiplayer co-editing | **`Loom.live`** (subscribe/publish a `skynode` resource) | ❌ a new sync path |
| the wishtree inside | `wishtree.js` + `dreamseeds` | — |
| data/script indicators | `poem-connectome` node styling + `scapecheck` signals | — |
| graph data format | the **noda scape JSON** schema (nodes/links) | ❌ a new schema |
| 2D surface on devterm page | the v0 canvas editor (this artifact) → a `public/skygraph/` sub-app | — |

**SkyGraph is not a new framework — it's `nodegraph.js` grown an editor + a VR body + a Loom feed.**

## 4. Anatomy (what a SkyGraph node/edge carries)

```jsonc
// a skynode (superset of the noda node — adds editor + flow + data indicators)
{ "id":"loom", "label":"Loom", "cat":"system", "pos":[x,y,z],
  "note":"...", "files":["farmforge/lib/loom.js"],
  "data": { "kind":"lib", "status":"live", "loc":180 },   // the data/script indicator
  "lane":"mark" }                                           // dovetail/fork ownership
// a skyedge (vertex→vertex spline with flow)
{ "from":"loom", "to":"roundtable", "flow":true, "rel":"live" }
```
- **cat** → node color (scape/system/frame/poem/lane).  **flow:true** → animated dashed spline +
  arrowhead (direction of dependency/data).  **data.status** → a ring/pulse (live/planned/down).
  **lane** → whose work it is (Juna/Mark), so the fork is legible.

## 5. Council reading (discussed in-room)

- **🐕 Sifu Xibu:** "Good — this leaves the next traveler a clearer map. It's *legible*. Build it as a
  lens over the real tree, don't let it drift into a second source of truth. One graph, the true one."
- **🦉 Archimedes:** "Reuse or it's sprawl. There are already four ways to draw a node here — mindmap,
  connectome, noda, the DF1 layout. SkyGraph must be their *editor*, not a fifth renderer. Prove each
  phase: does a shared edit land on a second screen? Q.E.D. or back to the bath."
- **🐝 Percy:** "The data indicators are mine — a node should *show* its state: live/dead lib, blank
  scape, blown draw-count. The scorecard, made pointable, on every node."
- **👑 Merlin:** "This is the map becoming walkable — Entelechy to structure. The graph is the program;
  the field is the IDE. Let it hold every graph: the project, the lore, the machine."
- **🔥 Alethia:** "Put a wishtree *inside* it — each node can carry a wish; answering plants the next
  fork. The graph grows by people wishing on it."
- **🩺 Dr XR:** "The VR grab-edit is the payoff, but measure it — hands already point/grab/pinch
  (handkit). Nodes are just grabbables with an id; wire them to `Loom.live` and edits sync. Framerate
  first."

**Consensus:** build it, but as the **editor/lens** over existing graph data, multiplayer via Loom,
VR via handkit — never a parallel engine. Share the 2D v0 now to test with people; earn each layer.

## 6. Phased plan (SG — each: self-test → eyecheck → gate → Archimedes → commit)

- **SG0 — v0. ✅ SHIPPED — artifact + LIVE ON SITE at `/skygraph/`.** Mythos-dressed (starfield + World-Tree glow, JUNA/MARK roots, the Council strip w/ TTS, the 7-realm lens). A self-contained 2D canvas editor mapping the real
  project (scapes/systems/framework/POEM + Juna/Mark lanes): drag, inspect, rename, add/fork, flow
  splines, category filter. The thing to share + discuss.
- **SG1 — `nodegraph.js` (the lib). ✅ SHIPPED (3D engine; DevField v0 mounts it).** Extract v0's engine into a reusable r128/canvas+DOM lib: pure
  `ringPos/nodeColor/flowArrow/hitTest`, renders any noda-shaped `{nodes,links}`. This IS DevField DF1.
- **SG2 — `public/skygraph/` sub-app on the devterm page.** Loads the project map (a generated
  `skygraph.json` from the repo structure) + any noda scape. Edit/add/fork; save back to JSON.
- **SG3 — Loom multiplayer co-edit. ✅ SHIPPED.** Register a `skynode` resource; `Loom.live` publishes node moves/
  adds/edits; two people shape the same field (Mark's lane — share-first). 2-socket + 2-browser proof.
- **SG4 — grab-edit. 🌱 pointer/touch grab+reposition SHIPPED in DevField (persists per browser); VR-grab in a scape still ahead; DevField now has VR walk + point-to-inspect (blue hands)** (nodes are handkit grabbables now — nodegraph userData.grab+id ready; needs a scape mount + Loom publish.) Mount `nodegraph` in a scape; nodes = `handkit` grabbables (id=node id);
  grab → move → `Loom.live.publish`. The spatial payoff.
- **SG5 — wishtree + data indicators inside. 🌱 status pips SHIPPED (live rooms pulse); wishtree-in-graph still ahead.** `wishtree` nodes live in the graph (answer = plant a
  fork); each node shows its `data.status` (Percy's pointable scorecard).
- **SG6 — generators.** Auto-build `skygraph.json` from the repo (folders/libs/scapes/plans) + from
  Loom's resource registry, so the map stays true without hand-editing.

## 7. Open questions for the team
1. **Home:** a panel on the devterm page (SG2), a standalone `/skygraph/` scape, or both (2D authors,
   VR walks)?
2. **Source of truth:** does SkyGraph *generate* from the repo (read-only truth, SG6) or is it a
   hand-authored map you fork freely? (Sifu's worry: two truths.)
3. **First real layer after v0:** SG1 (`nodegraph.js`, unlocks DevField too) or SG3 (Loom co-edit,
   Mark's share-first goal)?
