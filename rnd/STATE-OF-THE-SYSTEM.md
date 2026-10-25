# State of the System — the scan, what unifies it, and where next (2026-07-05)

> A measured zoom-out (Juna/Mark asked: what unifies the scenes, the scapes, the tools; how to gamify
> dev; the UI bridge; the best collab workflow; industry-grounded ideas; a UX/UI + foundation cleanup;
> Percy-perception; sci-fi + ML plan). Numbers are from a real scan, not guesses.

## 0. The measured shape
- **31 scapes** (public/*/index.html) · **160** `public/js/*.js` · **81** `public/farmforge/lib/*.js` · **33** `server/services/*.js` → ~**274 client/server JS files**. This is the whole surface — and the sprawl is the #1 debt.
- **9 scapes ride `net.js`** (ballroom, ballroomdevterm, dreamballforge, lobby, roundtable, skygraph, skygraph3d, starseed, worlds) = **the real metaverse family**.
- **22 orphan scapes** (no net.js) = the fragmentation — some legit single-purpose (boop, command, upload, wishes, start), some with their OWN MP stack (dojo, farmforge), some experimental.
- **11 XR-capable** scapes. **~50 /api endpoints** = the tool/bridge layer.

## 1. What unifies the SCENES (the framework spine, `farmforge/lib/`)
The true unifiers, by adoption (scapes using each):
- **chime (10)** — sound. **net.js (9)** — the WS multiplayer contract. **avatar.js (9)** — presence rig (head/hands/voice). **scapecheck (9)** — the perception/QA HUD (Percy's eyes). **xrmode (8)** — VR/AR entry. **controller-indicators (8)** — VR control feedback. **grab (8)** — object grabbing. **spectralhands (7)** — hands. **wishwell (7)** — the wishing tree in-scape. **flymode/handinput (6)** — locomotion/hand-tracking. **loom (6)** — the realtime provider seam.
- **The contract that binds them:** `net.js` (one JSON-over-WS message schema, gate-locked) + `server/ws/handler.js` (the relay) + `avatar.js` (the shared body). That trio IS the metaverse — one wire, one body, one room model.
- **The new spine (this session):** `foldergraph-core` (the node model) + `crdt-core` (conflict-free sync) + `brain.js` (model-agnostic AI) + `nodegraph.js` (3D graph). These unify *data + intelligence*, not just presence.

## 2. What unites the SCAPES
Every net.js scape shares: a **room** (join/presence), **player-move** (deltas + interp), **object-sync** (now CRDT-gated in SkyGraph), **XR entry** (xrmode + controller-indicators), and the **wishwell**. So they're not 9 apps — they're 9 windows onto one shared world. **The fix for the 22 orphans:** migrate the ones that *should* be multiplayer onto the net.js spine; leave genuinely-single-purpose ones (boop/command/upload) as tools.

## 3. The TOOLS that bridge frame ↔ scenes (the `/api` layer)
- **AI:** `/api/brain` (DeepSeek, model-agnostic) · `/api/merlin/*` (the desktop-AI bridge) · `/api/recall` (World-Tree memory).
- **World data:** `/api/foldergraph` (the unified graph) · `/api/scenes` (published GLBs) · `/api/rooms` · `/api/skygraph`.
- **Blender→web:** `/api/bleevr/*` (the desktop-Blender bridge + Docker convert) · `blenderload.js` (GLB→r128).
- **Harvest/curate:** `/api/wishlist` (+ BOOP) · `/api/minutes` (Scape Minutes).
- **Gates (the dev-quality bridge):** secretscan → eslint → node:test (117), `eyecheck` (headless render proof), `harness-retro` (learn from our own traces), `archimedes`.

## 4. Gamifying the DEV process — we already built the board
The **wishing-tree → folder OS** IS the dev game: **wish (quest) → folder (accepted, lens filled) → built (verified) → learned (in Recall)**. BOOP's 7 realms = the game map; `quality.score` = XP; the folder graph = the quest board, walkable in 2D/3D/VR. To finish the game feel: **dev-XP per promotion/build**, realm-progression, a "built = fruit" celebration, and the AI (Percy/brain) as the quest-giver NPC. The dev process becomes a co-op world-building game — exactly the ask.

## 5. The UI systems that bridge framework ↔ VR scapes (the recurring wound)
The #1 UX debt: **~33 modules each mount their own floating panel** → the z-index war, leak-onto-landing, clutter (documented in MODULE-INVENTORY.md + CLAUDE.md). The cure, in order:
1. **One HUD/panel framework** (pick the best of the 4 that exist; retire the others) — 2D + a VR-panel twin (wristmenu/controller-indicators are the seed).
2. **The folder-OS as the universal navigator** — every scape reachable as a folder; enter a folder = enter a scape. One launcher, many worlds.
3. **`body.room-open` gating** already tames leakage; extend it to the consolidated HUD.
4. Adopt the DESIGN.md brand contract + the z-index tier ladder (already shipped) everywhere.

## 6. Best collaborative workflow for ordering/creating scenes + tools
The folder-OS becomes the **collaboration space**: **propose** (AI or human drops a wish) → **promote** (fill the who/what/why/when/how-much lens) → **build** (from a **scape TEMPLATE** = clone the net.js+avatar+xrmode spine, so every new scene is multiplayer+VR from birth) → **verify** (eyecheck + 2-client) → **learned**. Net-new to build: a **scape-template generator** (`npm run new-scape <name>` scaffolds a net.js scape) so "create a new scene" is one consistent, gated command — no more hand-rolled orphans.

## 7. Industry-grounded suggestions (AI metaverses · agentic worlds · Blender · OpenXR · MP)
Where the big community conversations map onto us:
- **Agentic world-building:** we already have it bounded — brain.js proposes, humans promote ([[uitars-ingest]] set the hard line: no computer-use on prod). Grow: agents that scaffold scapes from a template + populate folders, human-gated.
- **Blender → web:** the BLEEVR bridge + `blenderload.js` + `/api/bleevr/convert` (Docker Blender) is a real pipeline; harden with **glTF-Transform** (draco/texture optimize — [[graphify-ingest]] queued sibling) to fix heavy GLBs.
- **OpenXR web:** WebXR on r128 + xrmode + controller-indicators is a genuine open-web XR stack (no walled engine) — a real differentiator vs Unity/Unreal metaverses.
- **Conflict-free MP:** the CRDT weave (yjs concept) — the fundamental most web-metaverses skip. We have it.
- **Files from Blender / upload:** `/api/files/upload` + `/upload` scape + the bridge; unify into the folder-OS (drop a GLB into a folder → it becomes a scape).

## 8. HuggingFace / GitHub research lane (deep-research, LATER)
- **Models via the brain.js seam** — `LLM_*` already points at DeepSeek; the same seam takes **HF Inference endpoints** (embeddings, vision, chat). Zero new engine.
- **Embeddings-backed Recall** — an HF/local embedding model → semantic World-Tree Recall (upgrade the keyword `/api/recall`). This is the single highest-leverage ML add.
- **Text/image → 3D** (HF: Shap-E, TripoSR, InstantMesh; or Meshy-style) → generate scape assets from a prompt, run through glTF-Transform, drop into a folder. R&D — refuse heavy local engines; prefer hosted inference behind our seam.
- **Gaussian splatting** (the DREAM.ball render north-star) — track the web-GS repos; our splat scape is the seed.
- Repos already ingested (concepts): open-design, meetily, quant-mind, ECC, rowboat, hermes-agent, UI-TARS, HALO, yjs, graphify — the convergence is one spine + a sovereign brain + retrieve/harvest/protect/see/learn.

## 9. Percy — the AI that PERCEIVES the system
Percy's eyes **already exist**: `scapecheck` (9 scapes) reports fps/draw-calls/blank/peers per scape, and `harness-retro` + `poemgraph` + `/api/recall` read the whole corpus. **To let the AI perceive like Percy:** wire `brain.js` to read `scapecheck` scorecards + `/api/foldergraph` + `harness-retro` → it *sees* which scapes are broken/blank/heavy, which folders are stalled, what keeps failing → and proposes (bounded). Percy = perception (scapecheck) + memory (Recall) + voice (brain) + a bounded hand (propose). **SHIPPED (2026-10-25, commit be555afc):** `server/services/perception.js` now carries the propose wire — an hourly sweep tastes `/api/perception` (the aggregate), asks `/api/brain` persona:percy for ONE bounded fix, and plants it as a wish (capped 1/day, deduped, keyless-silent). `POST /api/percy/propose` triggers it manually; `GET /api/percy/propose` is the status read.

## 10. The awesome sci-fi vision + the ML plan
**The vision:** a walkable **mind-palace dev-game** — you, teammates, and AI agents (Percy the perceiver, Merlin the architect, Xibu the guide) inside a multiplayer VR folder-world, where **wishes bloom into folders bloom into built worlds**, Blender creations rain in as fruit, and the AI *perceives the system's health and helps build it* — the metaverse builds itself, with humans holding the lens. Self-documenting (the graph IS the plan), self-improving (harness-retro), sovereign (our stack, any model).

**The ML plan (ROI-ordered, all behind the brain.js seam — no new engine):**
1. **Embeddings → semantic Recall** (HF/local embed model): the biggest grounding win; makes every agent smarter.
2. **Percy-perception wire:** brain reads scapecheck + retro + foldergraph → system self-awareness.
3. **Vision for scapecheck** (a VLM via the seam): "this scape looks blank/broken" from the actual screenshot — closes the eyes-owed gap for real.
4. **Text→3D asset gen** (hosted HF inference) → scape assets from a prompt → glTF-Transform → folder.
5. **RAG agents** on the World-Tree corpus: council answers grounded + cited.

## The one-line synthesis + the recommended next
**One spine (net.js + foldergraph + brain), many surfaces (2D/3D/VR/wishing-tree), a gamified propose→promote→build→learn loop, and an AI that perceives + proposes within human-held bounds.** The system is rich but sprawling (274 files). **Recommended next, in order:** (1) **consolidate** — migrate should-be-MP orphans onto net.js + one HUD + a scape-template generator; (2) **Percy-perception wire** (brain reads scapecheck/retro/foldergraph); (3) **embeddings Recall**. Everything else is R&D behind the same sovereign seam.
Ties [[skygraph-folder-vr]] [[pillars-a-i]] [[weave-codex]] [[rnd-library]] [[graphify-ingest]] [[hermes-agent-ingest]] [[dreamball-rendering-spec]].
