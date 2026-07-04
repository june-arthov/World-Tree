# Plan 45 — SkyGraph Folder-VR OS: full-stack implementation

> Vision + guidance: `rnd/SKYGRAPH-FOLDER-VR.md` (memory: [[skygraph-folder-vr]]). This is the buildable
> full-stack plan. Principle order (never pull forward): **schema → server → 2D client → collaboration →
> 3D/VR → AI-MCP**. Reuse the existing engines (nodegraph.js, net.js, brain.js, controller-indicators);
> add NO 5th engine. Each layer ships behind its own proof. The wishing tree and the folder graph are ONE
> substrate (a wish = a proto-folder); this plan makes that literal.

## Layer 0 — the canonical NODE schema (the keystone everything speaks)
```
Node = {
  id, label, realm,                         // realm = one of BOOP's 7 (root folders)
  state: 'wish' | 'folder' | 'built' | 'learned',   // the lifecycle
  parent: id|null, contents: [id],          // folder nesting (enter → contents)
  quality: { why, what, who, when, howMuch, score },// the decision LENS = the metadata
  cx, cy, r, note, files:[], owner, creator, heat, createdAt
}
Edge = [from, to, flow?, rel?]              // unchanged from SkyGraph today
```
- **Wish → node projection:** a `wishlist.json` item → `{state:'wish', realm, quality:{why:text}, heat}`
  (wishlist already enriches `realm`/`heat`/`seed` — reuse `server/services/classify`). `seed:true` = a raw seed.
- **Folder:** a SkyGraph composition node → `{state:'folder', quality:{…full lens…}}`.
- **Promotion** = filling the lens: `wish → folder` (needs what/who/when/howMuch) → `built` (verified live) → `learned` (in Recall).
- `quality.score` = completeness×verification (drives node r/glow). Pure fn in the core lib.

## Layer 1 — DATA / SERVER
New `server/services/foldergraph.js` + pure `server/services/foldergraph-core.js` (node-testable, side-effect-free):
- **`GET /api/foldergraph`** (public read, allowlisted) — UNIFY into one `{nodes, links}`:
  wishlist items (as wish-nodes, via classify realms) + `data/skygraph/*.json` compositions (as folders) +
  optionally poemgraph knowledge (as learned-nodes). BOOP's 7 realms become the 7 root folders.
- **`POST /api/foldergraph/node`** (AUTH) — create/update a folder node → canonical store `data/foldergraph/graph.json`.
- **`POST /api/foldergraph/promote`** (AUTH) — `{wishId, quality}` fills the lens, writes a folder node,
  marks the source wish `status:'promoted'`. Returns the new node.
- **`POST /api/foldergraph/propose`** (AUTH, rate-limited — the AI lane) — creates a `state:'wish'` or a
  `proposed`-flagged folder that requires a human promote. Never auto-builds.
- Auth gating in `server/index.js`: `GET /api/foldergraph` public; the three POSTs `requireAuth+mutationLimiter`
  BEFORE the allow-list (the `/api/brain/config` pattern). Persistence writes ONLY under `data/foldergraph/`.
- Tests `test/foldergraph.test.js`: schema validate · wish→node projection · promote transition · score fn.

## Layer 2 — CLIENT 2D (SkyGraph, `public/skygraph/index.html`)
- **F0** — node objects carry `state/contents/quality/realm`; load from `/api/foldergraph`. Render by state:
  wish = small realm-tinted **seed**, folder = **branch** disc, built = **fruit** (glow), learned = faint halo.
- **F1 · entry-UX** — enter a folder (dbl-click / ⏎) → push a `folderStack`, render `node.contents` as the
  field; **breadcrumb** bar + back; empty folder = "plant the first entry". Persists per composition.
- **F2 · quality + promote** — on select, a LENS editor (why/what/who/when/howMuch) → `POST /api/foldergraph/node`;
  score → node r/glow. A **🌱 promote** button on wish-nodes → `POST /api/foldergraph/promote` (wish→folder).
- Reuse the existing draw/select/inspect + the `queryOn` spotlight (ask-the-graph already shipped).
- Proof: `eyecheck skygraph` console-clean; the click paths lightly eyes-owed.

## Layer 3 — COLLABORATION (F3, the CRDT weave — unifies the live wishing tree)
- **`net.js`** — stamp `{client, clock}` (Lamport: clock = max-seen+1) into `buildObjectSync`/`buildClaim`;
  add `applyRemote(state, op)` = add-wins **LWW-Element-Set** (higher `(clock,client)` wins) + tombstones.
- **`server/ws/handler.js`** — relay the `clock` field verbatim (server stays a dumb relay; no logic added).
- **SkyGraph weaving** — `skyPublish` carries the clock; remote apply uses the CRDT compare (no clobber).
  Plant a wish → all clients see the seed; BOOP's heartbeat feeds new seeds; the AI drafts their WHAT.
- Tests `test/net-crdt.test.js` (pure clock-compare + tombstone) — locks it like `net-contract.test.js`.
- Proof: **2-client verify** (owner + MERLIN edit one folder, no dupe/clobber — the farmforge-mp method).

## Layer 4 — DIMENSIONALITY (F4 3D · F5 VR)
- **F4** — a 3D field via `nodegraph.js` (already the grabbable renderer): folders = walkable discs/rooms,
  **enter = descend** (camera dive / child-field swap). Reuse `net.js` presence + `avatar.js`. New surface
  `public/foldergraph/` OR a `◈ 3D` toggle in skygraph. Proof: `eyecheck` 3D chip (△>0).
- **F5 · VR grab-edit (SG4)** — `controller-indicators` (shipped) + grab a folder (`nodegraph.nodeObjects`),
  wire = create edge, point-and-enter = teleport into the child field. Proof: **headset eyes-pass**.

## Layer 5 — AI-with-MCP (F6, bounded)
- `brain.js` (sovereign, shipped) + MCP tool bindings so the AI can: **LEARN** `GET /api/foldergraph` +
  `harness-retro`; **SHAPE/ADD** via `POST /api/foldergraph/propose` (creates wishes / proposed folders).
- **Hard bounds:** no computer-use on the prod root box ([[uitars-ingest]]); writes go through the same
  auth + gates; AI output is **proposed**, never auto-promoted — a human fills/approves the lens; verify-after.
- The AI must answer WHO/WHAT/WHY/WHEN/HOW-MUCH before proposing (the lens gates the AI too).

## Build order (dependency-correct) + gate ladder
1. `foldergraph-core.js` + schema + `test/foldergraph.test.js` *(node-test)*
2. `foldergraph.js` endpoints + allow-list + auth *(curl: public GET, POST 401 unauth)*
3. SkyGraph F0 load-unified + state-based render *(eyecheck console-clean)*
4. F1 entry-UX + F2 lens editor + promote *(eyecheck)*
5. F3 CRDT (net.js + handler.js) + `net-crdt.test.js` *(node-test + 2-client)*
6. F4 3D + F5 VR *(eyecheck 3D + headset)*
7. F6 AI-MCP *(human-approved, rate-limited)*
Each step = one `bd` epic; commit per step behind its proof; `/archimedes` before each commit. Nothing skips a gate.

## Risk / boundaries
- Never touch `web/` (the human stack). SkyGraph writes stay under `data/skygraph/` + `data/foldergraph/`.
- Don't break June's live dashboard or the existing `/api/wishlist` (project them, don't rewrite).
- MP + AI layers are the sharp edges — 2-client verify (F3) and human-approve (F6) are non-negotiable.
