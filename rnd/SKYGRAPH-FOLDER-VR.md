# SkyGraph → the Multiplayer-VR Folder OS — R&D guidance + the ralphed plan

> Direction set by Juna/Mark 2026-07-04. SkyGraph today = a 2D node-graph editor. The destination = a
> **spatial folder system for project management**, walkable in **multiplayer 3D VR**, with a **full-MCP AI**
> that can shape, learn, and add. This doc is the guidance (dev-architecture priorities + a decision lens +
> how we think) and the phased plan. It is POEM guidance, not a build order to rush — each phase earns its place.

## The vision (what it becomes)
Nodes become **folders you ENTER**. Each folder has a **name + quality aspects** (its metadata) and, on entry,
reveals its **inner field** (nested folders/entries). Folders = domains / projects / tasks / scapes. The graph
is walkable — first 2D, eventually **multiplayer 3D VR** where you and teammates move through the folder-space
together. An **AI co-worker with full MCP connections** lives in the space: it can propose and wire folders,
read the graph + traces to suggest priorities, and add real artifacts through its tools — bounded by our
safety law. One spine (the graph), many surfaces (2D canvas · 3D field · VR), one brain.

## Unified systems — the WISHING TREE *is* the folder graph
The wishing tree (`/api/wishlist` + BOOP's 7-realm quest-board + the in-scape wishwells + the wishing-tree
heartbeat) and the folder graph are **not two systems — they are one substrate at different maturity**:
- **A wish is a proto-folder.** It has answered **WHY** (an intent) but not yet WHAT/WHO/WHEN/HOW-MUCH. The
  decision LENS *is the promotion path*: fill the lens → a wish becomes a **folder/quest** → build it →
  it's **done**. One node type, a lifecycle: `wish → folder → built → learned`.
- **BOOP's 7 realms = the top-level folders.** Cartograph/Wayfare/Fellowship/Forge/Dreamfield/Sifu/Foundation
  are the root folders; every wish AND every folder sorts into one → a single shared taxonomy, not two.
- **One data spine, unified.** `/api/wishlist` (wishes) + `/api/skygraph` (compositions) + `poemgraph`
  (knowledge) converge: a wish, a folder, and a knowledge-node are the **same node** at different states.
  BOOP curates the wish-end; SkyGraph shapes the folder-end; Recall/brain grounds the learned-end.
- **Multiplayer makes it a living tree.** Wishes/folders weave live (F3 CRDT) — a teammate plants a wish and
  everyone sees the seed appear; the AI proposes its WHAT; BOOP's **heartbeat** is the graph's pulse (new
  seed-folders arrive on a timer, the AI drafts the lens, humans approve the promotion).
So the same field shows **wishes as seeds, folders as branches, built work as fruit** — the wishing-tree
mythos and the project-management folder OS are literally the same walkable, multiplayer, VR space.

## Dev-architecture priorities (the ORDER, and why)
The through-line: **data model → single surface → collaboration → dimensionality → AI agency.** Never pull a
later layer forward before the earlier one is proven (verify-after law). In priority order:
1. **The folder data model first.** Everything hangs off the shape — get an enter-able node with `contents`
   + quality metadata right *once* ([[rowboat-ingest]]: one graph, many surfaces). Model before pixels.
2. **Reuse, never multiply** (CLAUDE.md law). The pieces already exist — 2D canvas + `nodegraph.js` (3D) +
   `net.js` (MP) + `brain.js` (AI) + `controller-indicators.js` (VR). The folder OS *composes* them; it adds
   **no 5th engine**. Adding a parallel system is the disease, not the cure.
3. **Presence before features** (the meeting north-star): a shared folder-entry two people feel together beats
   a richer solo folder. Collaboration is a first-class layer, not a bolt-on.
4. **Safety + sovereignty hold at every phase.** No SaaS; local + our WS. The MCP AI is *bounded* (below).
5. **Legibility is a feature.** The folder's own metadata (the lens below) makes the project self-documenting —
   the graph explains itself.

## The decision lens — WHO / WHAT / WHY / WHEN / HOW-MUCH (+ quality)
A reusable rubric for every feature AND the literal metadata a folder carries (so the graph *is* the project
plan). Nothing gets built — by human or AI — until it can answer these:
- **WHY** — the intent/outcome; which north-star / pillar it serves. *No why → don't build.*
- **WHAT** — the single concrete buildable thing (scope = one logical change).
- **WHO** — the owner/lane (Juna=framework · Mark=MP/UX · AI=shape/add) **and who verifies** (a *separate* lane — Archimedes; author ≠ critic).
- **WHEN** — the phase it belongs to + what unblocks it (don't drag F5 work into F0).
- **HOW MUCH** — effort · blast-radius · value; must clear the substantive-value bar (CLAUDE.md commit standard).
- **QUALITY** — "done" = **alive · honest · shared · legible** *and verified live* (the creed). A folder's
  "quality aspect" is this, scored — and that score can drive its size/glow on the field.

## Considered processes of thought (how we decide, already lived)
- **Concepts port, engines don't** — the ingest law (8 repos proven).
- **Measure, don't guess** — Archimedes; `harness-retro` (learn from our own traces); `eyecheck` (proven render).
- **Author ≠ critic** — a separate verify lane before every commit.
- **Small · verified · committed** — the gates (secretscan→compile→lint→test); file deferred work as `bd`, not TODOs.
- **The loop** — build → ship → learn (retro) → upgrade. Nothing "done" until observed live.

## The AI-with-full-MCP role — shape · learn · add (BOUNDED)
The AI = the sovereign brain (`brain.js`, any model) + MCP tool connections, acting as a co-worker *inside* the
folder space:
- **SHAPE** — propose / create / wire folders, fill metadata (grounded in Recall, never invented).
- **LEARN** — read the graph + traces (`harness-retro`) to suggest the next priority.
- **ADD** — create real artifacts through its MCP tools.
Hard bounds (non-negotiable): **no computer-use / GUI-control on the production root box** ([[uitars-ingest]]),
read-only ingest of anything untrusted, **verify-after** every change, the gates hold, and any irreversible /
outward action is **human-approved**. The AI answers the same WHO/WHAT/WHY/WHEN/HOW-MUCH lens *before* it acts.

## The plan (ralphed) — phases F0 → F6
Each phase ships behind its own proof (the discipline in parentheses).
- **F0 · folder MODEL (unified with wishes)** — a node gains `{state:'wish'|'folder'|'built', contents:[childIds],
  realm, quality:{why,what,who,when,howMuch,score}}`. A wish = state:'wish' (only WHY filled); promoting =
  filling the lens → state:'folder'. `/api/wishlist` items map to wish-nodes; BOOP realms = root folders.
  Save/load + the lifecycle transitions. *(pure, node-testable)*
- **F1 · folder ENTRY UX (2D)** — enter a folder (dbl-click / ⏎) → zoom into its child field; breadcrumb + back;
  nested compositions persist. This is the "entry + entry-UX + name" ask, in 2D first. *(eyecheck console-clean)*
- **F2 · QUALITY aspects** — a folder shows name + quality chips; an editor for the WHO/WHAT/WHY/WHEN/HOW-MUCH
  rubric; the quality score drives node size/glow. *(eyecheck; the lens becomes visible)*
- **F3 · MULTIPLAYER (CRDT) + live wishing tree** — folder/wish edits weave conflict-free via the yjs Lamport
  concept ([[yjs-ingest]]); add-wins + tombstones over `net.js`. A teammate plants a wish → the seed appears
  for all; BOOP's heartbeat feeds new seed-folders; the AI drafts their WHAT. *(2-client verify — the farmforge-mp method)*
- **F4 · 3D field** — `nodegraph.js` renders folders as walkable discs/rooms; entering = descending. *(eyecheck 3D chip)*
- **F5 · VR grab-edit (SG4)** — enter + wire folders in VR with `controller-indicators`. *(headset eyes-pass)*
- **F6 · AI-with-MCP** — `brain.js` + MCP shapes/adds folders *through the lens*, bounded + verify-after. *(human-approved)*
Gate at every phase: model node-testable → UI eyecheck-clean → MP 2-client → VR headset → AI human-approved.
File each phase as a `bd` epic when it's picked up; don't front-load.

## Ties
[[skygraph]] · [[fusion-dashboard-skygraph]] (June's dashboard = the structured twin) · [[yjs-ingest]] (F3) ·
[[uitars-ingest]] (the MCP bound) · [[hermes-agent-ingest]] (the brain) · [[rowboat-ingest]] (one graph, many
surfaces) · [[halo-ingest]] (learn-from-traces) · [[weave-codex]] · [[pillars-a-i]] (which pillar each folder serves) ·
[[boop-wish-curator]] (BOOP curates the wish-end + the heartbeat) · [[dream-economy]] (seeds→fruit, the wishing-tree value spine).
