# MASTER-ROADMAP — every phase, one ordered compass (2026-06-26)

All the scrolls' phases pulled into ONE deduped, status-tagged build order. The scrolls stay the
detail; this is the spine. Status: ✅ built+verified · ⏭ next (WIRE) · 🌒 NORTH (cathedral) ·
⛔ blocked (needs Mark/Duke).

## ✅ DONE — verified ground
- **Multiplayer core**: presence + spatial voice + spectral-blue hands (verified live 2026-06-26).
- **lib spine (38/38)**: coords · protocol · field · camera · **net** (the WS contract, bug-class killed)
  · **avatar** (the one rig).
- **Surfaces**: /farm (FarmForge field), /farmforge/earth (GIS terrain), /farmforge/descent (planet→street),
  /dreamballforge (Epinoia composer, born on the libs), + egg/dojo.
- **Data-soul**: real terrain elevation, USGS aerial, watershed, NHD creeks, SSURGO soil, PLSS sections,
  water temps — all real public data, served.
- **Blocks**: P1 place · P2 outliner · P4 save/load composition (round-trip proven).
- **Open-sky**: R1 roster (count+names) · R2 avatar→lib · R4 name box (friends show real names).
- **Skysphere v0** (onion shells + media upload, from description — reconcile w/ epinoia on access).

## ⏭ NEXT — the ordered WIRE queue (do in this order)
1. **Avatar name labels** — names float above each dreamer (not just the roster). One change in
   lib/avatar.js → every surface. *(fully verifiable cold)*
2. **GLB import/export** (SCENE-PACKAGE F2 / open-source) — block tree ⟷ .glb; drop a glb → blocks,
   export composition → portable package. *(needs an r128-compatible GLTF build; round-trip provable)*
3. **Block MP-sync** (BLOCK P3) — shared blocks via the verified `room-object-claim/sync/release`;
   build the SAME field together. *(2-client verify required — the co-creative heart)*
4. **Composition save on dreamballforge + skysphere** (extend P4) — dreamballs + sky-media persist.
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
