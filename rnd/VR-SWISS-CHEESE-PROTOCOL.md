# 🧀 VR SWISS CHEESE PROTOCOL — source blueprint (ingested 2026-06-27)

> Saved to RND verbatim-faithful. Open-XR internet traversal · node-based VR programming ·
> spatial knowledge graphs. Reconciliation to OUR stack lives in `plans/17_node_vr_programming.md`.

## Concept
- **core_metaphor:** the Internet as traversable 3D space with **portal holes** between sites.
- **target experience:** walk the internet with friends in VR. Every website a 3D space, every
  link a **portal you STEP THROUGH** (not click). Build with **nodes you grab with your hands**.
  Your knowledge base surrounds you like a universe.
- **primary inspirations:** Verge3D Puzzles (node VR programming) · Obsidian (bidirectional graph)
  · Miro (infinite canvas) · Swiss cheese (porous topology).

## Open-source stack (all MIT/Apache unless noted)
| Project | Role |
|---|---|
| Three.js (MIT) | 3D rendering engine |
| A-Frame (MIT) | VR-first HTML framework |
| Babylon.js (Apache-2.0) | alt 3D engine |
| **Rete.js** (MIT) | visual programming framework |
| **LiteGraph.js** (MIT) | Blender-like node editor |
| **Blockly** (Apache-2.0) | visual programming (Verge3D Puzzles uses it) |
| **Yjs** (MIT) / Automerge (MIT) | CRDT collaborative sync |
| **GUN** (MIT) | decentralized graph database |
| Logseq (AGPL) / Trilium (AGPL) | open Obsidian-style knowledge bases |
| Excalidraw (MIT) / tldraw (Apache-2.0) | collaborative whiteboard / infinite canvas |
| **3d-force-graph** (MIT) | 3D graph visualization |
| Croquet (Apache-2.0) / Ethereal Engine (MIT) | shared-reality / metaverse engines |
| Networked A-Frame (MIT) / PartyKit (MIT) / Hocuspocus (MIT) / Liveblocks (Apache-2.0) | multiplayer infra (Yjs WS backends) |

## Research basis
- **Portal rendering** — stencil-buffer portals (SIGGRAPH); ref impl `endel/threejs-portal`.
- **CRDT for spatial data** — Yjs/Automerge applied to 3D state sync.
- **Spatial knowledge** — memory-palace technique in VR improves retention → 3D knowledge graphs.
- **Collaborative VR** — shared synchronous virtual environments (Croquet, Ethereal).
- **Node programming** — visual languages for end-user dev (Blockly, Rete, LiteGraph).

## Implementation phases (as given — TypeScript/Vite/ESM)
- **Phase 0 — Foundation:** Vite + TS project; deps three, yjs+y-websocket, @retejs/core+engine,
  3d-force-graph, partykit; structure `src/{core,portals,nodes,knowledge,whiteboard,multiplayer,vr}`.
- **Phase 1 — Portal system (`SwissCheesePortal`):** stencil-buffer portal mesh + custom shader
  (border glow, wormhole distortion, fresnel, destination-texture sampling), `checkTraversal`
  (distance + facing dot-product + front-side normal), `executeTraversal` (stretch animation →
  teleport → scene switch → auto return-portal), Yjs `createPortal`/`broadcast` sync.
- **Phase 2 — VR node editor (`VRNode` + `VRNodeEditor`):** nodes are grabbable 3D objects
  (RoundedBox body + sprite label + colored I/O port spheres by data-type), Rete.js graph under
  the hood; palette categories floating around the user (INPUT/OUTPUT/LOGIC/MATH/3D/PORTAL/DATA);
  connections = animated bezier curves (flow shader); grab/connect with VR controllers; Yjs sync
  of nodes+connections. Node types incl. `CreatePortal`, `TraversePortal`, `Teleport`, `Variable`,
  `IfElse`, math, 3D ops.
- **(implied) Phase 3+ — knowledge graph (3d-force-graph + bidirectional links), whiteboard
  (tldraw/excalidraw), multiplayer (Yjs+PartyKit/Hocuspocus).**

## Key implementation notes (portable ideas, stack-agnostic)
- Portal traversal gate = **distance < 1.5m AND facing dot > 0.3 AND approach from front
  (normal dot < −0.5)** — clean, reuse for any portal.
- Data-type → port color map (number=green, string=blue, bool=red, vector3=yellow, object=magenta,
  event=orange, flow=cyan, any=white) — a good universal node palette convention.
- Connection as **CubicBezierCurve3** with a dashed flow shader = legible data flow in 3D.
- Bidirectional auto-return portal on traversal = never get stranded.

*(The source included full TS/GLSL for the portal shader + node editor; preserved as architecture
above. Our port is vanilla-r128, isolate-first — see the reconciliation plan.)*
