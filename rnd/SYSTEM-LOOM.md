# The System Loom — the dojo as one connectome (2026-07-12)

Juna: "check on entire systems of classifying tech stacks — user id, VR, multiplayer, audio,
inventory, frameworks, forge, NPC copilot agents, wishing tree — upgrade all in how it's all
connected, loomed, distributed-node-connected with tributaries of function, association, context.
Upgrade x20." Then: "build visually in these mind maps for team to see connections and dimensions
of flow — blocks, meanings, energy, volumetrics on scale of data/time/collaboration — and relate to
the wishing tree to set quests, so users help build the experience layers in a multiplayer game."

x20 in the doctrine = **ALIGN not add — twenty times more ITSELF.** The upgrade is COHERENCE: not a
sixth graph, but making the whole dojo *legible as one connectome* and closing the missing tributaries.

## The finding (from a full cited connectome audit of server/** + the shared engine)

**One backbone is genuinely unified; everything else is islands with competing node models.**

- **WIRED (the real connective tissue):** the MP spine — every scape → `net.js` → `handler.js` →
  kinded-store + event log. Audio, VR, forge co-edit, seeds, portals all ride it (one wire contract).
  The event log auto-captures every reliable broadcast. `world-api` fans verbs through the same lanes
  as human edits. The council brain (`/api/brain`) grounds all personas in one Recall corpus. The
  wish↔dreamball↔forge harvest chain links by in-place mutation. `foldergraph-core.unify()` is the one
  real graph-unifier. Passport projects identikey+ranks+wishes into one card.
- **SILOED:** identity is fractured **4 ways** (`wt1` / `user:<supabase>` / `ws._id` /
  Identity.me() / free-text handle — no map between them). **6+ projection graphs** (tree, foldergraph,
  brainmap, recall/graph, skygraph, world/scene, scenestate) with **4+ competing node models** and no
  shared ids. The live kinded world is disconnected from every projection. **3 DreamBall formats**
  (catalogue `ball_*` / harvest `dreamball-*` / signed `.jelly` fingerprint) share no id. Audio nodes
  carry no owner. REALMS taxonomy is copied in 3 files.

**The spine to unify on:** `foldergraph-core.js` (canonical node — lifecycle wish→folder→built→learned,
the WHO/WHAT/WHY/WHEN/HOW-MUCH quality lens, owner-aware, dual-mode, 21 self-tests) as the node model +
`treelens.js` DIMS (anatomy/realm/arms/evidence/provenance/tributary/element) as the ONE classifier
every projection imports. The MP spine already proves the pattern: the projections just never got their
`net.js`. Keystone missing piece: **a stable global id + an identity join-table.**

## The 8 missing tributaries (the audit gaps — each a quest on the loom)

1. **Identity ⇄ MP** — a canonical identity join-table (wt1 ↔ supabase ↔ ws._id ↔ handle). Highest leverage.
2. **Wish ⇄ Forge** — a wish stamps the dreamball_id / kinded-object id it was raised from (provenance).
3. **DreamBalls ⇄ Wish** — unify the 3 ball formats onto ONE fingerprint (lifecycle states of one object).
4. **MP ⇄ Wish** — project the live kinded world (objects/rooms/players/audionodes) as first-class loom nodes.
5. **Copilot ⇄ Wish** — one shared DIMS taxonomy every projection consumes (kill the 3 REALMS copies).
6. **Copilot ⇄ MP** — ground agents in the live tree/foldergraph/world graph, not only Recall markdown.
7. **Audio ⇄ Identity** — carry by/owner on audionodes so the audio world joins ownership + the loom.
8. **Wish ⇄ Copilot** — a wish→quest promotion lane (BOOP already buckets wishes into quest realms).

## What shipped — the VISUAL System Loom (`/loom/`)

A living mind-map the team can see + quest against — the "build visually" ask, and the first real piece
of the x20 coherence:
- **Nodes = the 8 subsystems**, laid out with the MP spine at centre. **Size = live data volume** (read
  from `/api/tree`, `/api/wishlist`, `/api/recall/graph`, `/api/identikey`, `/api/forge/dreamballs` — the
  volumetrics of data/activity). **Colour = subsystem identity** (dataviz-validated 8-slot categorical
  palette, CVD-checked; every node also carries a text label so identity is never colour-alone).
- **Solid tributaries** = the 10 connections that flow today. **Dashed pulsing tributaries** = the 8
  missing links from the audit — each **clickable to plant a quest on the wishing tree** (posts to
  `/api/wishlist` with `kind:'connective-tissue'` + `from`/`to` provenance). So the connectome's gaps
  become quests the team claims — users help *weave the loom* itself.
- Pan/zoom/hover, a legend explaining size/solid/dashed, a detail panel per node/tributary.
- Pure DOM/SVG → **fully real-browser verified** (8 nodes, 10 wired + 8 quest edges render, 6 nodes
  data-sized, clicking a dashed line opens the quest panel, a quest posts to the tree). Unlike the WebGL
  scapes, this one I could actually eyeball headless.

## The x20 build plan (coherence, phased — reuse the spine, never a 6th graph)

- **SL1 — the loom page (SHIPPED)** — the visual connectome + quest-the-gaps. The map that makes the
  rest legible + drives it via the wishing tree.
- **SL2 — identity join-table (gap 1, the keystone)** — `data/identity-map.json` + `/api/identity/link`
  resolving wt1 ↔ supabase ↔ ws._id ↔ handle; passport/wish `by`/object owner all resolve through it.
- **SL3 — one DIMS classifier (gap 5)** — make `treelens.DIMS` the single import; delete the 3 REALMS
  copies (classify/foldergraph-core/treelens). Every projection tags against one lens.
- **SL4 — live world as loom nodes (gap 4)** — an adapter projecting kinded objects/rooms/audionodes
  into the `foldergraph-core` node model, so the live 3D world is first-class in the graph.
- **SL5 — wish provenance (gaps 2,8)** — `wish.js` stamps origin dreamball/object/scene id; a wish→quest
  promotion lane linking wishlist to the quest board.
- **SL6 — one DreamBall id (gap 3)** — collapse the 3 formats onto one fingerprint = lifecycle states.
- **SL7 — agent sees the loom (gap 6)** — ground `brain`/`forge-ai` in `/api/tree` + `/api/world/scene`,
  not only Recall.
- **SL8 — audio provenance (gap 7)** — `by`/owner on audionodes.
- **SL9 — one unified `/api/loom` projection** — compose tree+foldergraph+world+recall through the ONE
  node model (foldergraph-core) + ONE classifier (treelens.DIMS), the projections' `net.js` at last.

## Constraints / laws
- **No 6th graph** — unify onto foldergraph-core + treelens.DIMS; the loom page READS the existing
  endpoints, it doesn't fork them.
- **Every gap is a quest, not a mandate** — the loom hands the work to the tribe via the wishing tree
  (the "multiplayer game of building the experience layers" the user asked for).
- DOM/SVG surfaces are real-browser-verifiable; the eventual 3D loom (skygraph3d) render is headset/WebGL
  owed, like the other scapes.
- Ties: `[[tree-ontology]]` (treelens DIMS), `[[skygraph-folder-vr]]` (foldergraph-core node model),
  `[[second-brain-skygraph]]`, `[[rowboat-ingest]]` (POEM = the graph substrate), `[[graphify-ingest]]`,
  `[[nine-elements]]` (meridians = edge flows), `[[toroidal-value]]` (tributaries), `[[wish-context]]`
  (origin circuitry), `[[identikey-passport]]` (the identity keystone), `[[dreamball-encapsulation]]`.

**One line:** the dojo already has ONE unified backbone (the MP spine) and SIX un-unified projections;
the x20 is to give the projections their `net.js` — one node model (foldergraph-core) + one classifier
(treelens.DIMS) + an identity keystone — and the `/loom/` page makes the whole connectome visible and
turns each missing tributary into a quest the tribe weaves together.
