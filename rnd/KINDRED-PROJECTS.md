# KINDRED PROJECTS — open-source systems to steal patterns from
*World-Tree / dreamballz.com R&D · researched 2026-07-20 · deep web scan by the tribe*

> Kindred open-source repos & Hugging Face assets a small indie team can borrow patterns from, mapped to the four pillars (⚒️ Forge · 🜨 Dreamfield · 🗝 Framework · 🌳 Tree). Star counts approximate and drift fast. Corpses flagged so we don't copy the dead.

---

## LANE 1 — AI-Agent Orchestration + Memory Harnesses (🌳 Tree)
*Maps to the Loom router, BATON handoff, and our TF-IDF agent-memory.*

- **Letta (was MemGPT)** — https://github.com/letta-ai/letta — stateful agents with OS-style tiered memory (always-in-context core block the agent self-edits + archival vector store). ~24k★, Apache-2.0. **Steal:** the self-editing core-vs-archival memory split.
- **mem0** — https://github.com/mem0ai/mem0 — universal memory: vector + key-value + **graph**, fused retrieval (semantic + BM25 + entities). ~59k★, Apache-2.0. **Steal:** three-signal fused recall (strict upgrade to our TF-IDF) + extract-facts-on-write.
- **LangGraph** — https://github.com/langchain-ai/langgraph — agents as nodes over shared state; durable workflows, checkpoint/interrupt/resume, human-in-the-loop gates. MIT. **Steal:** the interrupt/resume gate model for the BATON verify-handoff.
- **ruvnet/ruflo (was claude-flow)** — https://github.com/ruvnet/ruflo — Claude-Code-native meta-harness: swarm topologies, consensus, 100+ agents, memory + hooks. MIT (star counts hype-inflated — treat skeptically). **Steal:** the hooks + MCP-router + memory-bank glue — closest analog to our Tree/Loom/BATON.
- Also-rans: **CrewAI** (role-based teams, weaker memory), **kyegomez/swarms** (mixed reputation).
- ⚰️ **Corpses:** OpenAI **Swarm** (deprecated → Agents SDK), **microsoft/autogen** (maintenance-mode, fractured into AG2 / Agent Framework).

## LANE 2 — Web Gaussian-Splat Engines (🜨 Dreamfield substance)

- **Spark (sparkjsdev/spark)** — https://github.com/sparkjsdev/spark — advanced 3DGS for **Three.js** (World Labs). Multi-splat scenes, editing/relighting, Spark 2.0 (Apr 2026) adds streaming + LoD + GPU virtual memory. MIT. **Steal:** THE default Dreamfield renderer — multi-splat compositing = multi-DreamBall scenes; LoD streaming = planet-scale.
- **Brush (ArthurBrussee/brush)** — https://github.com/ArthurBrussee/brush — 3DGS **training + viewing** in Rust/wgpu, trains **in the browser**. Apache/MIT. **Steal:** in-browser reconstruction = a builder captures a space with no server GPU (sovereign win).
- **PlayCanvas SuperSplat** — https://github.com/playcanvas/supersplat — browser splat **editor/optimizer/publisher** + SplatTransform converter. MIT. **Steal:** a ready-made splat-editing front-end for THE FORGE; SplatTransform as ingest normalizer.
- **antimatter15/splat** — https://github.com/antimatter15/splat — minimal single-file viewer; reference baseline.
- ⚰️ **mkkellogg/GaussianSplats3D** — no longer active; author redirects to Spark.

## LANE 3 — Sovereign Multiplayer 3D World Engines (whole-system peers)

- **Hyperfy** — https://github.com/hyperfy-xyz/hyperfy — **ALIVE.** Interactive 3D worlds, PhysX, networking, component/app system, **fully self-hostable**. MIT. **Steal:** self-hostable-world + in-world app sandbox (safe builder-tier objects) + portable avatars.
- **networked-aframe** — https://github.com/networked-aframe/networked-aframe — mature multi-user WebXR; pluggable WebRTC/WebSocket adapters, entity ownership + state sync. MIT. **Steal:** the network-adapter + ownership model to make DreamBalls multiplayer dependency-light.
- **Godot (web export)** — MIT — heavier authoring fallback if ever needed.
- ⚰️ **Corpses:** **Third Room** (matrix-org — paused/laid-off, last real update 2023; read for "world = federated room" idea), **Webaverse/M3-org** (engine stalled — mine the awesome-lists), **Ethereal/iR Engine** (open repo archived Aug 2024, CPAL-licensed — abandoned).

## LANE 4 — Portable / Signed 3D Content (⚒️ Forge → DreamBall)

- **glTF / .glb (KhronosGroup/glTF)** — https://github.com/KhronosGroup/glTF — de-facto portable format; .glb = self-contained binary. **Steal:** make the DreamBall visual payload a .glb; don't invent a mesh format — sign glTF.
- **OMI glTF Extensions (omigroup)** — https://github.com/omigroup/gltf-extensions — world semantics: physics, audio, colliders, **OMI_link (portals)**, spawn points. **Steal:** OMI_link = our geo-door/portal metadata; adopt physics/spawn so a DreamBall is interactive across engines.
- **VRM / UniVRM (vrm-c/UniVRM)** — https://github.com/vrm-c/UniVRM — glTF portable avatars + baked license metadata. MIT. **Steal:** VRM as the "dreamer's body"; copy their in-file usage-rights/license block for DreamBall rights + signature.
- **OpenUSD (PixarAnimationStudios/OpenUSD)** — https://github.com/PixarAnimationStudios/OpenUSD — layers/references/payloads composition. **Steal:** the composition semantics for how a Dreamfield references many DreamBalls non-destructively (concepts, not runtime).
- **Content-addressing — IPFS/Helia** — https://github.com/ipfs/helia — CIDs = content hashes. **Steal:** address DreamBalls by CID (same content = same address); pair CID (integrity) + Ed25519 (authorship). ⚠️ classic **js-ipfs is deprecated → use Helia.**

## LANE 5 — Spatial Addressing / GeoPose (🜨 dfa:1)

- **OGC GeoPose 1.0 (opengeospatial/GeoPose)** — https://github.com/opengeospatial/GeoPose — the standard for geo-anchored 6-DoF pose as JSON (Basic/Advanced/chain/graph). **Steal:** make **dfa:1 a profile of GeoPose Basic** — earth-anchored interop for free, chainable for nested Dreamfields. *The single most important standard to align to.*
- **Uber H3 (uber/h3)** — https://github.com/uber/h3 — hexagonal global grid index; h3-js. Apache-2.0. **Steal:** H3 cells as the Dreamfield sharding/matchmaking key (near-this-cell DreamBalls, resonance-region buckets). Pair H3 (index) + GeoPose (exact pose).
- **CesiumJS** — https://github.com/CesiumGS/cesium — WebGL globe + 3D Tiles streaming + WGS84 math. Apache-2.0. **Steal:** geo math + LoD tile streaming if a real-Earth globe layer is ever needed.
- **iTowns (iTowns/itowns)** — https://github.com/iTowns/itowns — **Three.js-native** geospatial (3D Tiles, point clouds). **Steal:** lower-friction globe/geo layer on our existing renderer vs adopting Cesium's.
- **Open AR Cloud / OSCP** — https://github.com/OpenArCloud — P2P discovery of nearby GeoPose/content. MIT, small. **Steal:** the "discover spatial services near a GeoPose" API for geo-doors/dead-drops (reference architecture; small community).
- *(Google S2 — square-cell alternative to H3; pick one, H3 fits proximity better.)*

## LANE 6 — Self-Sovereign Identity (🗝 Framework)

- **AT Protocol (bluesky-social/atproto)** — https://github.com/bluesky-social/atproto — **DID identity + account migration between hosts.** MIT. **Steal:** custodial-by-default → migrate-to-self-hosting = our exact custodial→sovereign ladder. *Best real-world template for the user framework.*
- **nostr-tools (nbd-wtf/nostr-tools)** — https://github.com/nbd-wtf/nostr-tools — keypair = identity, everything a signed JSON event. MIT. **Steal:** our Ed25519-signed DreamBalls are Nostr events for 3D; steal NIP-style kinds/tags extensibility for forgeobj.
- **SimpleWebAuthn (MasterKale/SimpleWebAuthn)** — https://github.com/MasterKale/SimpleWebAuthn — passkeys for JS/TS. MIT. **Steal:** passkeys as ghost→dreamer onboarding (no password), + email magic-link recovery.
- **did-jwt / did-resolver** — https://github.com/decentralized-identity/did-jwt — composable W3C DID sign/verify primitives (did:key from Ed25519). MIT.
- **Key-loss recovery that ships:** (a) custodial-default with opt-out [AT Proto], (b) passkey + email magic-link [FIDO guidance], (c) social/guardian Shamir recovery. For non-technical users combine (a)+(b). **Never seed-phrase-only.** ⚠️ **Veramo** — full SSI framework but DID-framework momentum has cooled; verify recent activity before making it core.

## LANE 7 — Celestial / Real-Sky (🜨 celestial engine)

- **astronomy-engine (cosinekitty/astronomy)** — https://github.com/cosinekitty/astronomy — pure JS/TS, <120KB, Sun/Moon/planets/phases/eclipses, ±1 arcminute (VSOP87+NOVAS), tested vs JPL Horizons. MIT. **Steal:** our **primary** engine — more accurate than our current NOAA/ELP-2000 inline math, and it does planets + eclipses.
- **SunCalc (mourner/suncalc)** — https://github.com/mourner/suncalc — tiny sun/moon + golden-hour phases. MIT. **Steal:** ultra-light "sky here, now" tinting option.
- **satellite.js** — https://github.com/shashwatak/satellite-js — SGP4 from TLEs → live satellites/ISS overhead. MIT. Optional flourish.
- ⚠️ **Stellarium Web Engine** — https://github.com/Stellarium/stellarium-web-engine — WASM planetarium + Gaia catalog, but **GPL/AGPL** (copyleft — conflicts with a closed sovereign core). Use for inspiration/star-catalog formats or as a standalone embed; compute positions with astronomy-engine and render stars ourselves from an open catalog (HYG/Gaia) to stay license-clean.

---

## 🏆 TOP 5 TO STEAL FROM NEXT — ranked for the Forge & Dreamfield

1. **Spark** — Dreamfield renderer, decided. Three.js-native, multi-splat = multi-DreamBall scenes, LoD streaming = planet-scale.
2. **AT Protocol** — blueprint for the whole user framework: DID identity, custodial→self-hosted migration = ghost→dreamer→builder.
3. **OMI glTF + glTF/.glb + Helia CID** — make DreamBall a signed glTF superset (`.glb` + `OMI_link` + physics, wrapped Ed25519 + CID). Viable & interoperable today.
4. **mem0 + Letta** — upgrade the Tree's shared agent-memory beyond TF-IDF (fused vector+BM25+entity retrieval; self-editing memory blocks).
5. **OGC GeoPose 1.0 + Uber H3** — define `dfa:1` as a GeoPose profile, index with H3 hexes. Don't invent a spatial scheme.

**Corpses to avoid:** OpenAI Swarm (deprecated) · microsoft/autogen (maintenance) · Third Room (paused) · Ethereal/iR open repo (archived) · js-ipfs (→ Helia) · GaussianSplats3D (→ Spark). License-flag Stellarium-web (GPL).
