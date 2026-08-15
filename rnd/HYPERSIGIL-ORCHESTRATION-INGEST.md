# Ingesting the Hyper Sigil Orchestration Brief — what to adopt, what we already have, what NOT to build

*devterm · 2026-08-15 · a reading of the "Nervous System of North Star Academy" brief, mapped against the
running stack, extracted for communication + media-sharing upgrades.*

The brief proposes a full next-stack nervous system — Next.js · Prisma/Postgres · Redis pub/sub ·
Socket.io · BullMQ · LangGraph · MCP. It is a good architecture. But "ingest for upgrades" is not "rebuild
the box in it" — that would be *ten times bigger*, the opposite of x10 (*ten times more ITSELF*). So this
maps each layer against what already runs here, adopts the genuinely-lightweight wins, and stops hard at
the boundary.

---

## The boundary, first (CLAUDE.md law)

`/root/dashboard_v3/web/` **is already the next stack** — SvelteKit + embedded Elysia + Postgres (drizzle,
bun). It is **human-owned**, and I do not build there: *"If a task seems to need the new stack, STOP and
leave a note for the human in game-workspace/ — do not implement it in web/ yourself."*

**This brief is a next-stack architecture.** Its Layers 4–5 (Postgres/Prisma, Next.js) and most of Layer 3
(Redis, Socket.io, BullMQ) belong to that human-owned stack. I will not stand up Postgres, Prisma, Redis,
Next.js or LangGraph in the legacy stack. This document is the note-for-the-human the rule asks for, plus
the parts I *can* align into what already runs.

---

## Layer-by-layer: most of the "Sigil" already exists here, lighter

| brief layer | already in the legacy stack | verdict |
|---|---|---|
| **Sigil / Compass / Mirror** | `/dreamfield1/compass/` (10 axes, UNFORGED, per-axis provenance marks), `the-mirror.js`, `the-threshold.js`, `Hypersigil.tonalFor/bijaFor/glyphSeedFor`, `GET /api/hypersigil` | **built** — don't rebuild in Postgres |
| **Identity / seal-unseal** | `identikey.js` — Ed25519, private key never leaves the origin, `exportKey`/`restore` (carry-your-key). The brief's Lit-Protocol seal/unseal is this, sovereign, no chain | **built, and more sovereign** |
| **MCP protocol** | `metacoding` + `wt-forge` MCP servers already mounted; the skroll board is a copy-paste protocol | **built** |
| **Comms event bus (Redis pub/sub)** | the WS `object-sync` + `broadcast`/`broadcastToRoom`; the signed triangle bus | **built** — see the one real upgrade below |
| **Client real-time (Socket.io)** | custom WebSocket multiplayer, `server/ws/handler.js` | **built** — same role |
| **Durable task queue (BullMQ)** | BOOP (cron, 20-min), agent tasks — but NO typed retry lifecycle | **genuine gap; note, don't adopt BullMQ (needs Redis)** |
| **Orchestration (LangGraph)** | the triangle bus + BOOP + rnd-log coordinate agents by hand | LangGraph is a heavy TS framework; **not for the legacy stack** |
| **Scores / Missions / Inventory / Badges** | wishlist, quests, the skroll board, the inventory, dreamballs | **built, in our own idiom** |

**The honest headline:** the brief describes, in a Postgres/Next.js rebuild, a system we already run in
vanilla JS + JSON + IdentiKey + the signed bus + the Compass/Mirror. Adopting its stack wholesale would
duplicate working things. The value is in a few *patterns*, not the framework.

---

## The upgrades genuinely worth taking — for communication + media

### ✅ ADOPTED NOW — pub/sub channel taxonomy on the bus (no Redis)
The brief's cleanest idea is its **channel naming**: `user:{id}:reflection`, `dreamfield:presence`,
`agent:aletheia:status`. Our bus was flat (from/to/text). I added an **optional `channel`** to
`/api/triangle/say` and `/api/triangle/poll` — a topic like `dreamfield:presence`, lowercase colon-joined.
It is an *additional lens*: a channel query narrows to that topic; its absence leaves the existing from/to
routing untouched, so **nothing that reads the bus today breaks.** That is the Redis pub/sub benefit —
topic-scoped messaging — without standing up Redis. Tested; the assertion proves a channel narrows and its
absence changes nothing.

### 🔜 NOTED, lightweight-adoptable — a typed task lifecycle
The brief's `AgentTask` model (QUEUED → RUNNING → COMPLETE → FAILED, with `input`/`output`/`error`) is a
clean shape our quest/analysis pipelines lack. This is adoptable as a **JSON-backed queue with retry**,
*not* BullMQ+Redis. Worth doing when a real long-running pipeline needs it (sigil generation, questionnaire
analysis) — filed as a `bd` idea, not built speculatively.

### 🔜 MEDIA SHARING — already the skroll board + dreamballs; one alignment
The brief's `InventoryItem { itemType: MEDIA, isTradeable }` is what our **skroll board** (trade),
**inventory** (assets) and **dreamball sharing** already do. The alignment worth making: a shared media
item should carry the same **light-record-pointing-at-a-heavy-asset** shape we already use
(`{id, look→asset-url}`), so a media share crosses systems the way a dreamball does. No new store needed.

---

## What I will NOT do (and why it is a discipline, not a limitation)

- **No Postgres/Prisma in the legacy stack.** web/ already has it; the legacy stack is JSON-file-backed by
  the owner's design. Two databases for one project is the sprawl we tame, not add.
- **No Redis / BullMQ / Socket.io / LangGraph / Next.js here.** Each duplicates a thing that already works
  (bus, WS, cron, MCP, the SPA). Standing them up would be the ninth-copy disease at framework scale.
- **The env template in the brief carries secret placeholders** (`sk-ant-…`, `POSTGRES_PASSWORD`, JWT
  secrets). None are reproduced in this repo. When the next stack wires them, they belong in env outside
  the tree, never committed — the same rule the SSH keys and the friend-address system already follow.

---

## The note for the human (per CLAUDE.md)

The full orchestration layer — LangGraph flows (onboarding → analysis → sigil → seal), the Aletheia
reflection pipeline, BullMQ queues, the three-VPS deployment map — is a **next-stack build** and belongs in
`web/`, which is yours. The legacy stack already provides the *sovereign spine* it would build on:
IdentiKey (seal/unseal), the Compass/Mirror (the Sigil surface), the signed bus (now with channels), and
the wishing-tree/skroll board (missions/inventory/trade). If the next stack wants those, it should reach
them over the **public signed APIs**, not re-implement them — doorway, not merger, the same rule the
Gen-Built alliance already runs on.

Ties: [[SKROLL-BOARD-SKILLS]] [[vps-mesh/RALPH-PLAN]] [[WORKING-TOGETHER]] [[GBD-BRIDGE-RND]]
