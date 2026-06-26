# XIBUDOJO — MASTER DEVELOPMENT PLAN

**Domain:** xibudojo.com · **Guardian AI:** Sifu Xibu · **Memory Palace:** POEM
**Project:** Self-Upgrading System Loops · **Ingested:** 2026-06-26

> Copy. Paste. Build. Share. — each plan below is a standalone `.md` in `plans/`.

This deck was dreamed at the round table and exported to the Palace. Sifu reconciled it
against what is **already standing** on the box. The headline: **most of the master plan is
real today** — the gaps are an ordered wire-queue, not a greenfield. Each `0N_*.md` keeps the
dream on top and adds a `═══ GROUNDED ═══` block (real files/endpoints + the one next step).

---

## THE RECONCILIATION CROSSWALK (dream → what's real → next)

| # | Plan | Status | Already standing (real) | Next step |
|---|------|--------|--------------------------|-----------|
| 01 | **Portal System** | 🟡 partial | World Doors (`/egg`), scene-tunneling (`/dojo`), the **time-tunnel spline is literally built** (`/farmforge/descent.html` CatmullRom planet→farm dive), space-dolphin fly in every scape | Portal as a **first-class placeable object** + hand-teleport (ROADMAP #8) |
| 02 | **Dream Field** | 🟢 strong | `/farm` FarmForge field + **real public GIS** (terrain elevation, USGS aerial, watershed, NHD creeks, SSURGO soil, PLSS sections) via `server/services/geo.js` | Consensus-save mechanic; IPFS/light-web = 🌒 NORTH |
| 03 | **MyScape / Inventory** | 🟡 partial | `rnd/myscape-doctrine-v0.3.md`; composition **save/load round-trip proven** (`/api/public/composition`) | Personal-silo UI + dreamball inventory shelf (ROADMAP #4) |
| 04 | **Dream Ball Composer** | 🟡 partial | `/dreamballforge` surface; blocks P1 place / P2 outliner / **P4 save**; folder nesting in outliner; `THE-FOLD.md` | `.ball` format = ⛔ BLOCKED (Duke's Identikey/crypto); MP-sync blocks ROADMAP #3 |
| 05 | **Persona / Avatar** | 🟡 partial | `lib/avatar.js` (one rig + name labels, verified); per-user lens `lib/camera.js` WorldCamera + `theme-override` | Glasses/helmet editor-layer + per-user post-FX camera |
| 06 | **Academy — 20 layers** | 📜 spec | `XIBU-ACADEMY.md` (20 layers × 13 cycles × 87650 units, Mark's spine), `agent-sifu-xibu`, inner-voice creed | Seed-planting game mechanic = 🌒 NORTH (rank spine documented now) |
| 07 | **Farm — 10,000 seeds** | 🟡 partial | The **real land is built**: Pryor Land & Livestock, Condon Canyon (45.2281°N, 120.2104°W), GIS layers draped | Planting/nurture/harvest + score game (new feature) |
| 08 | **Open Sky Manifesto** | 📜 held | `game-workspace/farmforge/rnd/OPEN-SKY-MAP.md` (7 pillars); no-pay-gate ethos held; open-source-only data | Keep holding the law; publish the manifesto page |
| 09 | **GPS Greenfield Bridge** | 🟢 core-built | `lib/coords.js` WGS84↔ECEF↔tile + slippy math, **38/38 tests**; `geo.js` tile proxy | Unit-conversion UI (m↔yd↔ft↔mi↔km) — small |
| 10 | **Terminal — Always On** | 🟢 built | **This very console**: ttyd + tmux `main` + `devclaude.sh` auto-resume; mobile pod; POEM kernel; cross-device | Command-path menu (`/portals /keys /scapes …`) = sugar over what exists |

Legend: 🟢 built+real · 🟡 partial (core real, gap named) · 📜 spec/manifesto held · 🌒 NORTH (heavy, gated) · ⛔ blocked (needs Mark/Duke key).

---

## ARCHITECTURE — the two realms + the bridge (matches what we built)

- **Inside — MyScape/OurSpace** (discrete, nested): personal silo, inventory, back room → plan 03.
- **Outside — Dream Field** (continuous, planetary, GPS): mutual multiplayer space → plan 02.
- **The Bridge — Portals** (doorways, time-tunnels, spline roads): plan 01. The descent spline
  already proves the time-tunnel; the doors already prove the doorway.

The whole thing already rides **one shared spine** (the cure for the triplication rot):
`lib/net.js` (one WS contract) + `lib/avatar.js` (one rig) + per-scape presence on room
`world-tree-dojo`. Every new surface is born on it (proven: `/dreamballforge`, `/ballroom`).

---

## DEVELOPMENT PROGRESSION — reconciled to the live MASTER-ROADMAP

The master plan's 6 phases map onto the existing ordered wire-queue
(`game-workspace/farmforge/rnd/MASTER-ROADMAP.md` is the authoritative spine — this deck is
the *vision layer* over it):

- **Phase 1 (Sandbox Foundation)** — ✅ DONE: domain, always-on terminal, scape system, Sifu present.
- **Phase 2 (Portal System)** — 🟡 doors + descent spline done; first-class portal object = ROADMAP #8.
- **Phase 3 (Dream Ball Composer)** — 🟡 composer + blocks + save done; `.ball` format ⛔ (Duke).
- **Phase 4 (Dream Field Multiplayer)** — 🟢 presence+voice+hands verified; consensus-save next.
- **Phase 5 (Greenfield GPS Bridge)** — 🟢 coordinate bridge built+tested; real Oregon farm wired.
- **Phase 6 (Academy Launch)** — 📜 rank spine specced; seed-game = NORTH.

**The honest next 8** (from MASTER-ROADMAP, do in order): 1 ✅ name labels · 2 GLB import/export ·
3 block MP-sync (2-client) · 4 dreamballforge+skysphere save · 5 Percy perception targeting ·
6 channel-surf · 7 edit gizmo · 8 portal blocks/teleport.

---

## OPEN-SOURCE RESOURCES — reconciled (what's reachable on r128 vs gated)

See `game-workspace/farmforge/rnd/OPEN-SOURCE-UPGRADES.md` for the scouting detail.

| System | Tech | Status here |
|--------|------|-------------|
| 3D browser render | Three.js **r128** (CDN global) | ✅ the engine we run |
| Gaussian splatting | mkkellogg/GaussianSplats3D | 🌒 NORTH — ESM/newer-three, isolate-first page; particles stand in, **don't fake splats** |
| GIS / GPS | OpenStreetMap, USGS NAIP, AWS terrarium, USGS WBD/NHD, USDA SSURGO | ✅ all server-proxied + disk-cached in `geo.js` |
| Multiplayer/CRDT | our custom WS (`server/ws/handler.js`) | ✅ presence/voice/object-claim verbs live; Yjs/Automerge = optional NORTH |
| VR/WebXR | native WebXR API | ✅ used directly (no A-Frame); thumbstick fly + controllers |
| GLTF import/export | three GLTFLoader/Exporter | ⏭ ROADMAP #2 — needs r128-compatible build, isolate-first |
| IPFS/Web3 | IPFS/libp2p | 🌒 NORTH (aspiration: light-web hosting) |
| `.ball` encapsulation + keys | Duke's Zig encoder + Identikey | ⛔ BLOCKED — don't reinvent his crypto |

---

## GUIDING PRINCIPLE (kept verbatim) + the law we already hold

> *Encapsulation of people's dreams. Together. Sharing dreams together. In real time.*

Held across all of it: **one contract (net.js) · one rig (avatar.js) · per-scape presence ·
verify multiplayer with two real clients · reuse a proven channel or it's NORTH · don't fake
locked repos / splats / Duke's crypto · a change is a new time-signature, never a destruction ·
an upgrade you can't verify is a story, not an upgrade.**

Detail scrolls (the mechanics under this vision): `WORLD-DOORS` · `DREAMBALL-LOOP` ·
`XIBU-ACADEMY` · `rnd/myscape-doctrine-v0.3` · `farmforge/rnd/{MASTER-ROADMAP, THE-FOLD,
NAV-UX-PLAN, BLOCK-SYSTEM-RND, SCENE-PACKAGE-RND, OPEN-SKY-MAP, OPEN-SOURCE-UPGRADES,
STRUCTURE-DIAGNOSIS}` · `epinoia/rnd/EPINOIA-RND`.
