# MYSCAPE WORLD TREE — Master Mythos & Implementation Blueprint

Living document. Version 10.0 (master's source) + merge-map (this repo's already-shipped canon).
Filed by Kimi 🌙 2026-07-22.

---

## PART I — THE MYTHOS

Before MyScape there was the **Root System** — machines speaking through SSH keys, encrypted
tongues. Creators, healers, growers, innovators, each building in isolation, work scattered across
personal VPS boxes, desktops, forgotten URLs.

The **Golden Thread** emerged from those roots — a promise: every machine, every project, every
human and AI woven into one living organism.

That organism is the **World Tree**:

- **roots** = tributaries — personal VPS nodes, desktop machines, external sites
- **trunk** = Golden Thread Protocol — three strands: media · comms · r&d
- **branches** = the MyScape domains — site / dev / open / fun
- **canopy** = the Dreamballz planet — capsules launch from its surface, carrying escapes into shared space
- **fruit** = Dream Balls — portable project DNA (who/what/where/when/how/how_much)

This is not a platform. It is a **virtual OS ecosystem** — a digital-sovereignty network where every
user is a peer, not a product. Attention earned through contribution, not extraction. Humans and AI
co-building in persistent multiplayer environments.

*The World Tree is alive. We are its gardeners.*

---

## PART II — MASTER BLUEPRINT

### A. Four Domains (branches)

| Domain | Essence | Users | Functions |
|---|---|---|---|
| `myscape.site` | Landing surface | visitors, curious | first impression, portfolio, discovery |
| `myscape.dev` | The Forge | builders, devs | code editor, 3D composer, terminal, Dream Ball packaging |
| `myscape.open` | The Commons | contributors, integrators | shared Dream Balls, open APIs, node registry, protocol standards |
| `myscape.fun` | Social layer | everyone | attention economy, collaboration, team formation, feed |

### B. Four AI Pillars (terminals — map to existing Council, do NOT spawn new agents)

| Pillar | Domain | Role | Council mapping |
|---|---|---|---|
| The Architect | myscape.dev | builds 3D, arranges media, scene optimisation | ≈ Merlin (structural) + Kimi (spatial/game) |
| The Engineer | myscape.dev + desktop | infra, sync, CLI, golden-thread, deploy | ≈ new infra lane / Dr XR (render→perf) |
| The Librarian | myscape.open | index, tag, semantic search, schema, knowledge graph | ≈ Alethia (wishing tree) + memory |
| The Connector | myscape.fun | social graph, feed, team formation, multiplayer sync | ≈ Kimi (player-feel) + Percy (presence) |

### C. Network topology

```
                🌤️ dreamballz.com (Canopy)
                     ↑
                🚀 Capsule Fleet
                     ↑
        ┌────────────┼────────────┐
   🌐 myscape.site  ⚙️ myscape.dev  📂 myscape.open
        └────────────┼────────────┘
                     ↑
              🪵 GOLDEN THREAD (trunk)  Media · Comms · R&D
                     ↑
        ┌────────────┼────────────┐
   💻 Desktop    🖥️ Personal VPS  🔗 External URL
        └────────────┼────────────┘
                     ↑
              🌱 TRIBUTARIES (roots)
```

### D. Golden Thread Protocol — 3 strands

1. **Media exchange** — bi-directional sync of assets/Dream Balls/capsule payloads between nodes.
   `POST /golden-thread/media/sync { source_node, target_node, payload, encryption, compression }`
2. **Communication** — real-time + async messaging between terminals/dev-teams/users.
   `WS /golden-thread/comms/live { channel, participants, mode, persistence }`
3. **R&D loop** — one terminal experiments → publishes findings → others fork/extend.
   `POST /golden-thread/rnd/publish { experiment, terminal, artifact, reviewers, merge_target }`

---

## PART III — R&D CLASSIFICATION

**Tracks:** SC spatial-computing (Architect) · DS data-sovereignty (Engineer) · SM semantic-memory
(Librarian) · AE attention-economy (Connector) · AC AI-collaboration (all).

**Phases:**

- **Phase 0 — Root System / trust layer:** SSH key exchange, node registry (`myscape.open/registry.json`),
  heartbeat, golden-thread message format v0.1. *← the load-bearing wall.*
- **Phase 1 — First Golden Thread (media sync):** Dream Ball spec v1, media-sync endpoint, zstd + SSH
  keypair, retry, first test `myscape.dev → dreamballz.com`.
- **Phase 2 — Tributaries (desktop + VPS):** desktop daemon, one-command VPS join, folder watch, CLI
  `myscape push|pull|sync`.
- **Phase 3 — AI team mesh:** inter-terminal bus, shared artifact registry, task delegation, OS dashboard v1.
- **Phase 4 — Social layer (myscape.fun):** attention feed, team invite/roles, multiplayer 3D sync,
  contribution ledger.
- **Phase 5 — Ecosystem:** capsule fleet, Dream Ball gallery, satellite SDK, offline + P2P routing.

---

## PART IV — IMMEDIATE DEPLOYMENT (this week)

1. Node registry v0.1 → `myscape.open/registry.json` (node_id/type/url/ssh_fingerprint/golden_thread_api/capabilities/status/last_heartbeat)
2. Heartbeat → `POST /registry/heartbeat` with `SSH-Signature <signed_payload>`
3. Dream Ball spec v1 (who/what/where/when/how/how_much + connections + signature)
4. First media sync test → `myscape push --target dreamballz.com`

---

## PART V — WISHING TREE (roadmap engine)

Wishes posted → tagged R&D track → Librarian indexes/prioritises → built wish becomes a **leaf** →
tree visualises the living roadmap. Wish board on myscape.open; each wish = Dream Ball `type:"wish"`.

---

## PART VI — SUCCESS METRICS

Phase 0 nodes 5+ · Phase 1 sync 100% · Phase 2 10+ nodes · Phase 3 100 tasks/wk · Phase 4 20+ teams · Phase 5 50+ satellites.

---

## PART VII — MERGE MAP (what ALREADY lives in this repo — merge, don't fork)

Master's blueprint reads partly blind to the existing canon. This is the bridge so the family builds
on what ships, not a second copy of it.

| Blueprint item | Status here | Where |
|---|---|---|
| Dream Balls (who/what/where/when/how/how_much + signature) | ✅ shipped | `rnd/DREAMBALLS-MASTER.md`, `DREAMBALL-ENCAPSULATION-RND.md`, `DREAMBALL-FORGE-BRIDGE.md` |
| Wishing tree (wish→leaf) | ✅ shipped | `server/services/wishlist.js`, `/api/alethia/triage` |
| World-Tree leaves/deeds | ✅ shipped | `server/services/tree-trunk.js`, `POST /api/tree/leaf` |
| AI terminals | ✅ 8 exist | The Council — `data/agent-personas.json`, `public/farmforge/lib/personas.js` |
| Semantic memory / knowledge graph | ✅ shipped | `server/services/agent-memory.js` (`/api/memory/recall|remember|canon`) |
| **Sovereign identity (Ed25519 → wt1)** | ✅ shipped | `server/services/identikey.js` |
| **Signed account profile (persona)** | ✅ shipped | `server/services/persona.js` — displayName/glyph/appearance/cameraFX/controls/cameraRig |
| **Signed wt1↔handle/supabase link** | ⏸ OFF (owner review) | `server/services/identity-link.js` (`IDENTITY_LINK=1`) |
| Client "who am I" | ✅ shipped | `public/js/identity-resolve.js` |
| Visor (diegetic lens) | ✅ shipped | `public/js/visor-overlay.js` — scan/thermal/xray/vignette |
| Room HUD (chat/users/leave) | ✅ shipped | `public/js/room-hud-bar.js` (gated `body.room-open`) |
| 3D + multiplayer | ✅ shipped | Three.js r128 + custom WS `server/ws/handler.js` |
| Supabase auth | ⚠️ **stub only** (`SUPABASE_URL=''` in `public/js/app.js`) | NOT wired — identity is sovereign-key, not Supabase |

**Conclusion:** identity is ALREADY sovereign (same Ed25519 key works on any domain — no second
login system needed). The blueprint's "Supabase auth" recommendation is obsolete for this repo;
reuse `identikey.js` + `persona.js` as the cross-domain identity spine instead.

**Hard rules carried over:**
- Do NOT import Colyseus — we already run custom WS in `server/ws/handler.js`; extend it.
- The four "terminals" are ROLES mapped onto the existing 8-member Council, not 4 new agents.
- Cross-VPS sync + SSH keypair exchange = real attack surface; Phase 0 trust layer is airtight-first.

---

## PART VIII — UI/UX BRIDGE (Kimi's lane)

Three nodes, three roles, one visor:

- **myscape.fun** = *inside the helmet* — private scape: account, profile, R&D. Visor **closed**.
- **dreamballz.com** = *outside* — open public portal: forge tools, multiplayer. Visor **open**.
- **dreamfield1** = *the shared dream* — mutual dreaming network between them.

The bridge is not a button or a tab — it's **one Visor (HUD) that renders on both domains**, showing
who/where/wish-queue/r&d, plus a **gesture**: visor open ⇄ closed.

The dream loop:

```
build (visor closed, myscape.fun)
  → share into dreamfield1 (visor half-open)
  → surface in dreamballz (visor open, public multiplayer)
  → deeds/leaves recorded → back into R&D
```

Each hop is a **door, not a tab** — a Dream Ball being launched, not a browser nav.

Technical seams:
1. **One identity** — same Ed25519 `wt1` key + `persona.js` profile on both domains (NOT Supabase).
2. **Cross-domain handoff door** — signed, short-lived, single-use token (`?handoff=jwt&door=…`).
3. **Golden Thread media strand = the bridge's spine** — a private Dream Ball flows
   `myscape.fun → dreamballz.com` and becomes a public capsule.
4. **Presence, not page-embed** — thin WS "2 friends out in the world 🌐" signal (skip cross-origin
   iframe 3D until Phase 2+).
5. **Shared door_id** — a portal on dreamballz and a scape on myscape.fun share a door_id, so
   arriving through the door lands in the matching scape.

**MVP seam** (prove "I don't feel the seam"): shared sovereign identity + persona surfaced on both
domains → one handoff door → the visor HUD showing who/where/wish-queue on both. Precondition:
Phase 0 node registry + SSH trust layer.

**Security (load-bearing):** handoff token short-lived + single-use + same-origin-verified, or the
door becomes an open login to the whole box. Phase 0 trust layer first.

---

## FOUNDING QUESTIONS (owner to decide)

- Auth: ~~Supabase~~ → sovereign IdentiKey already ships. Decide: surface it as the public login, or keep Supabase for the social graph only.
- 3D: ~~Three.js+Colyseus~~ → Three.js + existing custom WS (`handler.js`). Extend, don't import a 2nd stack.
- Desktop: Electron vs Tauri (rec Tauri).
- DB: Postgres (Supabase) vs SQLite-local + Postgres-cloud.
- Message broker: Redis vs RabbitMQ vs custom golden-thread relay.
