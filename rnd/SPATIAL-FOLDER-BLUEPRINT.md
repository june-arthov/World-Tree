# R&D — "3D Multiplayer Spatial Folder System" blueprint (ingested, reconciled LEAN)

> Provided by Juna/Mark 2026-07-04 (an AI-authored R&D progression). It is ~90% congruent with our
> **plan 45 (SkyGraph Folder-VR OS)** — independent convergence on the same design. We take every CONCEPT
> and REFUSE the recommended engine: the blueprint prescribes React-Three-Fiber + TypeScript + Vite +
> Zustand + Tailwind/DaisyUI + socket.io + the Yjs runtime + Supabase + Vercel/Railway. On THIS box that
> would be a whole new build stack — a direct violation of CLAUDE.md (r128 vanilla, no build/npm/ESM, our
> WS, never a parallel stack, don't touch web/). So: concepts port, engine refused.

## Phase-by-phase reconciliation (blueprint → what we already have / plan 45)
| blueprint phase | its stack | OUR reconciliation |
|---|---|---|
| P1 3D engine | Three.js **+ R3F/React** | ✅ Three.js **r128** (have) · ⛔ R3F/React — use `nodegraph.js` (vanilla grabbable renderer) |
| P1 local state | Zustand | ✅ have it plainly — SkyGraph's `folderStack`/`currentSceneID` (L2 shipped) |
| P1 multiplayer | socket.io / **Yjs runtime** | ✅ `net.js` over OUR WS + the **yjs CRDT *concept*** ([[yjs-ingest]], plan-45 F3) · ⛔ socket.io + Yjs runtime |
| P2 recursive depth (scene-in-scene) | React Context + conditional render | ✅ **this IS plan-45 F1** — folder = doorway; L2 dbl-click-enter + breadcrumb already ships the 2D form |
| P2 **portal preview** (RenderTarget in folder face) | Three.js RenderTargets | 🆕 **take** — r128 `WebGLRenderTarget`: render a folder's child field onto its face (look-before-enter). F4. |
| P3 avatars / camera sync | Yjs | ✅ have — `avatar.js` presence + `player-move` (`net.js`) |
| P3 **object locking** | y-webrtc/y-socket.io | ✅ **have** — `room-object-claim`/`release` in `handler.js` + `net.js buildClaim` |
| P3 delta compression + interpolation | — | ✅ have — `player-move` sends deltas; scapes `interp()` |
| P4 OrbitControls / Raycaster / transform | Three.js | ✅ r128 primitives; scapes already raycast + grab |
| P4 **connectors** (CatmullRomCurve3) | Three.js | 🆕 **take** — swooping edge curves between nodes (2D canvas already draws edges; add CatmullRom in 3D) |
| P4 modes (select/create/transform/teleport) | — | ♻️ SkyGraph has select/plant/drag; "teleport into folder" = our enter (L2) |
| P5 **gravity respawn** (fall below y=-50 → reset) | — | 🆕 **take** — a cheap safety in the 3D scape (F4) |
| P5 persistence + **debounced autosave** | Supabase/Mongo | ✅ JSON on disk (`/api/foldergraph`, `/api/skygraph`) · 🆕 take the **debounced autosave** pattern · ⛔ Supabase/Mongo |
| hosting | Vercel/Railway | ⛔ we're on our VPS + nginx + pm2 |

## Net-new concepts worth taking (small, sovereign, node/r128-only)
1. **Portal preview (RenderTarget)** — render a folder's inner field onto its 3D face so you see inside
   before entering (F4). Pure r128.
2. **CatmullRom connectors** — flexible curved edges between nodes (nicer than straight lines) in the 3D field.
3. **Gravity respawn** — objects below `y=-50` snap home; a one-liner safety in the 3D scape.
4. **Debounced autosave** — save the folder composition ~5s after the last edit (we save manually today).
Everything else the blueprint asks for we **already have** or it's already in plan 45.

## Hard refuse (would break the house rules)
React-Three-Fiber, TypeScript, Vite, Zustand, Tailwind/DaisyUI, socket.io, the Yjs *runtime* (we take the
CRDT *algorithm* only), Supabase/Mongo, Vercel/Railway. Standing up any of these = a parallel stack on a
box whose CLAUDE.md forbids exactly that. The `web/` SvelteKit stack is human-owned and off-limits.

## Verdict + next
The blueprint is external validation that plan 45 is the right shape. It changes **nothing** about our
stack; it adds 4 small concepts (portal-preview, curved connectors, gravity respawn, debounced autosave)
to fold into the 3D phase (F4), and confirms the pieces we've built (net.js locking, enter-UX, CRDT-concept).
**Implement now (lean):** finish plan-45 **L2 — the lens editor + 🌱 promote** (the blueprint's "Create a
Folder" primitive; a wish → a folder with contents), the write primitive recursion depends on. Then F3 CRDT.
Ties [[skygraph-folder-vr]] (plan 45) · [[yjs-ingest]] · [[graphify-ingest]] · [[uitars-ingest]] (MCP bound).
