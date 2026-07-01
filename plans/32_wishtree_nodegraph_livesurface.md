# 32 — THE WISHING-TREE NODE-GRAPH + FOLDER-SCAPES + THE LIVE-SURFACE TERMINAL

> Juna: grow Alethia's wishing tree as a **Noda-style node graph** you can read/author data in;
> let a **folder-node become a new scape**; give it a UI to add name / function / relatedness /
> text fields / a **scape-ball texture uploader**. And (re-explore) get **/devterm onto a
> WebSocket billboard** you can grab and type into with the **3D keyboard in VR**.
> Ralph it → ultrawork it → boop it.

Grounded in what's REAL: `/api/wishlist` (rich wishes: id/title/text/priority/realm/realms[]/heat/
status/agent — Alethia's data) · `/noda/` (already a node-graph of scape JSONs: world-tree-map.json,
sifu-xibu-scape.json…) · `lib/wishdance.js` (plant/answer/pair) · `lib/dreamseeds.js` (reward +
authoritative transfer) · `lib/guides.js` (Alethia narration) · `lib/keyboard3d.js` +
`lib/xterm3d.js` + `lib/grab.js` (terminal + typing) · `/api/public/upload` (now takes images+GLB) ·
SF3 kinded-store (persist/replay) · `lib/blenderload.js` · `lib/xrmode.js` (VR+passthrough) ·
`tools/eyecheck.mjs` (headless verify). Law as always: **concepts port, engines don't** —
reconcile Noda to r128, reuse our libs, one thing not 33.

## ═══ TRACK A — the Wishing-Tree Node-Graph (Alethia's domain) ═══
The tree IS the wish UI, everywhere. Wishes are nodes; the tree is the graph.
- **WT1 — `lib/wishtree.js` living tree. (ULTRAWORK now)** A 3D tree in a scape that GETs
  `/api/wishlist` and grows each wish as a glowing **leaf-node**: colour by `realm` (BOOP's 7),
  size by `heat`/`priority`, dim when `status:granted`. Point a leaf → read the wish (title/text
  panel). Reuses wishdance's answer→**pair** + awards a **Dream Seed** (dreamseeds) on fulfilment.
  Alethia (guides) narrates new blooms. Self-test pure helpers (realm→colour, layout).
- **WT2 — Answer → quest → reward loop. ✅ SHIPPED.** Answering a leaf PUTs /api/wishlist/:id
  {status:'done'} (endpoint existed, guest-reachable) + gifts a seed + Alethia narrates. BOOP's next
  sort moves it off the board. Wish→answer→reward→granted, one loop — verified live (PUT round-trip).
- **WT3 — Global + shared.** Same tree in every social scape (wishes are global via the API);
  planting/answering syncs via `room-object-sync kind:'wishleaf'` + SF3 so the tree is consistent
  for everyone in VR-MP.
- **WT4 — Plant by voice/keyboard.** Speak/type a wish into the tree (keyboard3d/vrkeys) not just a
  prompt.

## ═══ TRACK B — Noda node-graph → folders → scapes (author data in 3D) ═══
Reconcile Noda (`/noda/` scape-JSON graph) into a reusable r128 node-graph you AUTHOR in.
- **ND1 — `lib/nodegraph.js`.** Nodes + edges in 3D (reuse `mindmap.js` wiring where possible): a
  node = {id, name, fn, text[], texture, edges[]}; point to select, drag to move (grab), tap two to
  relate (edge). Synced (room-object-sync kind:'node'/'wire' — mindmap already does this) + SF3.
- **ND2 — Node authoring UI.** A panel (bridge-UI: dom-overlay + world-space) to edit a node's
  **name · function · relatedness (edges) · text fields**, and a **scape-ball texture uploader**
  (image → `/api/public/upload` → the node's `texture`/ball skin).
- **ND3 — Enter a folder-node as a NEW scape.** A node flagged `scape:true` becomes walkable: its
  data (name/fn/text/texture/children) writes a scape descriptor (like `/noda/*-scape.json`) and a
  door opens into it (reuse `doors.js`/`portals.js`). One graph, many walkable rooms.
- **ND4 — The ball texture.** The uploaded texture skins a DreamBall / the scape's sky or floor
  (blenderload material or env). "scape ball texture" = the node's identity skin.

## ═══ TRACK C — the Live-Surface terminal billboard (re-explore TL, plan 28 TL4) ═══
Get `/devterm` onto a **grabbable, WebSocket-driven billboard** typed with the 3D keyboard in VR.
- **LS1 — audit what we have.** TL1 (css3dlayer flat iframe) · TL2 (`xterm3d` mirrors the authed
  iframe's `window.term` buffer → CanvasTexture, works in VR) · `keyboard3d` (types via term.input)
  · `grab.js` (grip-move) · `termconsole` (anchor). The pieces exist — this track UNIFIES them.
- **LS2 — one `LiveSurface` billboard.** Fold anchor + xterm3d mirror + grab into a single grabbable
  terminal billboard: grip to move/scale it, `keyboard3d` to type. The "WebSocket" is ttyd's own
  authed ws inside the same-origin iframe (we mirror it) — **zero auth change** (plan 29 law: never
  proxy/expose the root-shell creds).
- **LS3 — passthrough terminal.** Use the billboard + keyboard in 🫧 passthrough (xrmode) over your
  real desk (already a wishlist item). Composer-bypass handled per plan 31.
- **Security (unmovable):** `/devterm` is a root shell behind basic-auth; we only MIRROR the
  already-authed same-origin iframe + forward keys. No cred in JS/files, no ws proxy, local-only.

## Order (ralph)
WT1 (now) → WT2 → WT3 → ND1 → ND2 → ND3/ND4 → LS2 → LS3. Verify each with self-test + `eyecheck`
(render/console) + 2-socket (sync); the VR/passthrough visuals are Juna's Quest eyes-pass by nature.
`web/` untouched · safe-restart for any `server/**` · one lib per concept, gated to the scape.
