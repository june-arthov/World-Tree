# MASTER-ROADMAP — every phase, one ordered compass (2026-06-26)

All the scrolls' phases pulled into ONE deduped, status-tagged build order. The scrolls stay the
detail; this is the spine. Status: ✅ built+verified · ⏭ next (WIRE) · 🌒 NORTH (cathedral) ·
⛔ blocked (needs Mark/Duke).

## ✅ DONE — verified ground
- **Multiplayer core**: presence + spatial voice + spectral-blue hands (verified live 2026-06-26).
- **lib spine (44/44)**: coords · protocol · field · camera · **net** (the WS contract, now incl.
  chat/object-sync/claim/release) · **avatar** (the one rig) · **scapecheck** (hand-ctrl+stability self-test).
- **Surfaces**: /farm (FarmForge field), /farmforge/earth (GIS terrain), /farmforge/descent (planet→street),
  /dreamballforge (Epinoia composer), **/ballroom (disco XR, replaces the white-out)**, + egg/dojo.
- **Data-soul**: real terrain elevation, USGS aerial, watershed, NHD creeks, SSURGO soil, PLSS sections,
  water temps — all real public data, served.
- **Blocks**: P1 place · P2 outliner · P4 save/load (farmforge + **dreamballforge** round-trips proven).
- **Open-sky**: R1 roster (count+names) · R2 avatar→lib · R4 name box · **avatar name labels (#1)**.
- **Collaboration channel**: **chat (#39)** — world-tree `room-chat` surfaced via lib/chat.js across
  ballroom/farmforge/dreamballforge **+ the devterm**, with the `@merlin` real-AI summon. 2-socket harness PASS.
- **Block MP-sync (#3, dreamballforge)**: compose/undo broadcast via `room-object-sync`; peers rebuild
  scape-tagged objects. Harness PASS (object-sync round-trip). *(true multi-user still wants 2-client)*
- **Alethia Oracle kiosk (#22)** + **devterm 8-bit signal gauges (#40)** + **scapecheck (#24)**.
- **Skysphere v0** (onion shells + media upload; media now persists via /uploads URL).

## ⏭ NEXT — the ordered WIRE queue (do in this order)
1. ~~Avatar name labels~~ ✅ · ~~Block MP-sync (dreamballforge)~~ ✅ · ~~dreamballforge save/load~~ ✅ · ~~chat channel~~ ✅
2. **GLB import/export** (SCENE-PACKAGE F2 / open-source) — block tree ⟷ .glb; drop a glb → blocks,
   export composition → portable package. *(needs an r128-compatible GLTF build; round-trip provable)*
3. **FarmForge block MP-sync** — extend #3 to FarmForge's richer block model (folders/types/serializeScene).
   *(2-client verify required — its proven MP left intact until then)*
5. **Percy perception targeting** (EPINOIA P3) — ray an object → Percy perceives + names it.
6. **Channel surf** (BLOCK P7 / OPEN-SKY R3 / SCENE F5) — tune between scapes together; roster per channel.
7. **Edit-mode gizmo** (BLOCK P5) — move/rotate/scale + click-select/delete in 3D.
8. **Portal blocks / hand-teleport** (BLOCK P8 / NAV-UX P1) — place a portal, point + trigger → tunnel.

## 🌒 NORTH — the cathedral (real, heavy, version/asset-gated)
- Gaussian-splat render tier + splat UI tools (mkkellogg/GaussianSplats3D) — isolate-first page.
- Tile-LOD streaming (quadtree/SSE/Web-Worker) — seamless planet→street refinement.
- Timeline + keyframes (BLOCK P6 / SCENE-PACKAGE) — the 4D edit (objects keep time-signatures).
- Depth-estimation media (HF transformers.js) — dropped image → real 3D relief.
- Universal portal container (SCENE-PACKAGE F7) — open ANY package as a walkable world.
- The Lattice / MindCastle full build (TS+OpenAI+Supabase) — separate project (~2–3.5M tokens).

## ⛔ BLOCKED — needs a key from the tribe
- **Epinoia fold** (skysphere etc.) — needs repo access (deploy key offered / paste files). Mark owns it.
- **.ball browser-write + Identikey ownership** — Duke's Zig encoder + key layer.
- **Hyper-sigil store backend** — same access wall (aetherpunk108).

## The law (held across all of it)
One shared contract (net.js) · one rig (avatar.js) · per-scape presence · verify MP with two clients ·
reuse a proven channel or it's NORTH · don't fake locked repos / splats / Duke's crypto · change =
time-signature, never destroy.

Detail scrolls: NAV-UX-PLAN · BLOCK-SYSTEM-RND · THE-FOLD · SCENE-PACKAGE-RND · OPEN-SKY-MAP ·
OPEN-SOURCE-UPGRADES · EPINOIA-RND · STRUCTURE-DIAGNOSIS · FARMFORGE-RND.
