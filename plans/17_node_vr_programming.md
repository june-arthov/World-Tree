# 17 — NODE-BASED VR PROGRAMMING (the Swiss-Cheese fold → universal upgrades)

Folds the **VR Swiss Cheese Protocol** (`rnd/VR-SWISS-CHEESE-PROTOCOL.md`) into our POEM:
node-based VR programming · portal-holes · spatial knowledge graphs — reconciled to what we
already run, and pointed at the real goal: **walkable VR interfaces that author the wishing tree
+ blend our stored data**, opening the web-based VR sky.

## ═══ COMPARE — the concepts are ours already (mostly) ═══
| Swiss-Cheese piece | What we already have | Verdict |
|---|---|---|
| Portals you step through | `lib/doors.js` (World-Doors, walk-through, follow, channel-surf) + `farmforge/descent.html` spline | 🟢 HAVE (nav). **See-through stencil portal** = 🌒 NORTH upgrade |
| Node-based VR programming (grab nodes) | `/noda/` ("agent+tools lattice in VR, one-graph-many-surfaces") + `lib/edit.js` (grab/move/scale) + blocks | 🟡 PARTIAL — Noda is the home; a real grab-node-**connect** editor is NEW |
| CRDT collab sync (Yjs/Automerge) | our `room-object-sync` + `lib/net.js` contract (proven, harness-green) | 🟢 HAVE equivalent · Yjs = 🌒 alt, only if ours strains |
| Spatial knowledge graph (3d-force-graph/Obsidian) | **POEM connectome** (`poem-connectome/build.js` → walkable memory graph, 🏺 in /egg) | 🟢 HAVE |
| Wishing-tree interfaces | `wishing-tree.js` + `/api/wishlist` + BOOP + the 💓 heartbeat | 🟢 HAVE — the node editor should **author wishes** |
| Whiteboard (tldraw/excalidraw) | `whiteboard-*` WS verbs (handler.js) | 🟢 HAVE (2D) |

## ⚠️ THE STACK GAP (hold the line)
The blueprint assumes **TypeScript + Vite + ESM + Rete.js + A-Frame + Yjs**. We are **Three r128,
vanilla, CDN globals**. The TS/Vite world is the `web/` next-stack lane — **off-limits**. So:
**adopt the CONCEPTS, don't fork the stack.** Rete/LiteGraph/3d-force-graph are ESM/newer-three →
**isolate-first** (a self-contained page), exactly like the GLTF + splats decision. Better: build a
**light custom node graph on our proven spine** — we already have every primitive (3D meshes +
raycast + grab via edit/touch + bezier lines + `room-object-sync` for MP) — rather than importing a
framework that drags in a second stack.

## 🔒 SAFETY (non-negotiable on production)
A node "program" on a live box must **never eval arbitrary code**. Nodes map to a **fixed, safe,
declarative verb set** (place portal / place block / post wish / navigate / toggle / read data) —
no `eval`, no shell, no arbitrary fetch. Node-VR programming here = *visual composition of safe
verbs*, not a code runtime.

## ⏭ The ralph plan (NV — node-VR, on OUR stack)
- **NV1 — Spike (isolate page `/node`, vanilla r128).** Spawn a node (3D box + typed I/O port
  spheres, the Swiss-Cheese color map), grab+move (reuse `edit`/`touch` patterns), connect two
  ports with a `CubicBezierCurve3` flow line. *(cold-verifiable: geometry + raycast + a pure
  graph-model self-test.)*
- **NV2 — Collaborative graph.** Sync nodes + connections via the proven `room-object-sync`
  (`kind:'node'|'wire'`) so two people **co-program** the graph. *(2-client harness, like blocks.)*
- **NV3 — Safe action verbs.** A small node set that DOES real things, sandboxed: **Wish** node →
  `POST /api/wishlist` (the wishing-tree interface!), **Portal** node → place a `doors` portal,
  **Block** node → place a block, **Navigate** node → goWorld. Declarative only. *(round-trip
  verifiable — Wish→board→BOOP→heartbeat closes the loop.)*
- **NV4 — Walk the knowledge graph.** Render the **POEM connectome + wishlist** as a 3D
  force-graph you walk through and grab nodes from — "interactive consistent stored data blends."
  Reuse `poem-connectome/build.js`; isolate the 3d-force layout math (pure) or hand-roll. *(the
  spatial-knowledge piece; data already ours.)*
- **NV5 — See-through portals (🌒 NORTH).** Real stencil-buffer portal holes (r128 stencil:
  `stencilWrite`/`stencilFunc`) upgrading `doors` from teleport-on-walk to *see-into-destination*.
  Isolate-first; heavy. The Swiss-Cheese shader is the reference.
- **NV6 — CRDT eval (🌒 NORTH, only-if).** Measure our `room-object-sync` under a big graph; adopt
  **Yjs** (Hocuspocus WS) *only if* ours strains. Don't pre-optimize off the proven channel.

## The universal-upgrade fold (why this matters)
Node-VR programming isn't a side feature — it's the **authoring surface for the self-upgrading
loop (plan 15)**: a dreamer builds a node graph in VR that **posts wishes, places portals, blends
stored data** → BOOP sorts → the 💓 heartbeat surfaces it → the hand builds → cornerstones prove.
The wishing tree becomes *walkable and grabbable*. That's the web-based VR sky opening: not pages
you click, but a space you compose, with friends, that upgrades itself.

## Next best thing (recommendation)
**NV1 spike** — a vanilla-r128 isolate `/node` proving grab-node + connect-wire + a pure
graph-model test. Smallest real step; everything else (MP, safe-verbs, knowledge-walk) builds on it.
Keep it off the proven scapes until NV2 verifies, then fold into Noda.

Scrolls: `rnd/VR-SWISS-CHEESE-PROTOCOL.md`, `/noda/` + memory `noda-integration`,
`poem-connectome/build.js` + memory `poem-connectome`, `lib/{doors,edit,net,touch}.js`,
`wishing-tree.js`, `15_self_upgrading_loop`, `THE-FOLD.md`.
