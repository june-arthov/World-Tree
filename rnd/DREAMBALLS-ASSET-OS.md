# 🔮 DREAMBALLS — Universal Asset Operating System · Master Blueprint v0.4.0

> **Ingested 2026-08-04 into R&D.** Source: `aetherpunk108/DREAMBALLS` master blueprint (master).
> Status: **reference blueprint — adopt the PROTOCOL, reconcile to the stack that already exists here.**
> Ties [[DREAMBALLS-MASTER]] [[DREAMBALL-ENCAPSULATION-RND]] [[DREAMBALL-FORGE-BRIDGE]].
>
> This follows the same discipline `DREAMBALLS-MASTER.md` set when the last blueprint arrived: ingest it,
> then say plainly **what already exists, what is genuinely net-new, and what is not ours to build.**
> A blueprint that is not reconciled is a wish list. The reconciliation is in §R and it is the part to read
> first.

---

## §R RECONCILIATION — measured on this box, 2026-08-04

Counted, not estimated. Every number below came from a live endpoint or a directory listing.

### R.1 Already exists and is running

| Blueprint calls for | What is already here | Evidence |
|---|---|---|
| Forge composition → asset definitions | **50 forge scenes** | `GET /api/forge/scenes` |
| Sealed, portable asset payloads | **61 sealed GLB scenes** | `/var/www/scenes/` |
| Dreamball definitions with lifecycle | **2 dreamballs**, states `wish → formed → done` | `GET /api/dreamball/list` |
| Inventory service | `server/services/inventory.js` — add / remove / get / list | 4 routes |
| Forge → Dreamball ingestion (§5 `POST /dreamballs/forge/export`) | `POST /api/forge/dreamball` | `forge-dreamball.js:72` |
| **Composition graph** (§8 provenance) | `GET /api/forge/dreamball/:fp/composition` | `forge-dreamball.js:170` |
| **Content verification** (§6 CID verify) | `GET /api/forge/dreamball/:fp/verify` | `forge-dreamball.js:190` |
| Sovereign identity ("Identikey") | `identikey.js` + `identity-link.js` + `identity-map.js` | 3 services |
| Asset upload + library | **115 environment assets** (7 curated + 108 uploads), 135 files on disk | `GET /api/public/env-library` |
| Spatial layer (§12) | The dreamfield: 4-rung scale ladder, IAU-accurate bodies, GPS-located visitor | `public/dreamfield/*` |

**The blueprint's Phase 5 "Forge export ingestion" is already done.** So is the first slice of provenance:
`/composition` and `/verify` are the beginnings of §8, not greenfield.

### R.2 Genuinely net-new — nothing on this box does any of it

Checked `server/services/` (104 services) for each: no match.

- **IPFS pinning / content addressing** (§6) — no service, no CIDs stored anywhere
- **Provenance event log + lineage graph** (§8) — `/composition` exists; the *event* table and graph do not
- **Marketplace** (§5, §11) — no listings, offers, transactions, royalties, or escrow
- **Value perception engine** (§10) — no scoring of any kind
- **PostGIS spatial tables** (§3, §12) — the dreamfield is client-side geometry, not a spatial database
- **Tribute / recursive creator economy** (§9)
- **Blockchain adapter** (§7) — and per the blueprint's own rule this stays `NoopAdapter`, so it is last

### R.3 NOT OURS TO BUILD — the `web/` boundary

⛔ The blueprint's **Phase 1 is "Deploy PostgreSQL + run migrations"** and its stack is a TypeScript monorepo
with Drizzle ORM. That is precisely `/root/dashboard_v3/web/` — SvelteKit + embedded Elysia + Postgres,
human-owned, served at `/app`, with `drizzle/` and `drizzle.config.ts` already in place.

`CLAUDE.md` is unambiguous: *"Never edit, move, restart, or git-stage anything under `web/`. Do not run
drizzle migrations, touch the `wt-postgres` docker container, or modify the `/app` nginx block. If a task
seems to need the new stack, STOP and leave a note for the human."*

**So the database half of this blueprint is not mine to implement.** This document IS that note. What I can
build is everything in `server/**` and `public/**`: the surfaces, the client protocol, the JSON-file-backed
v0 services, and the UX — which is exactly what master asked to discuss.

### R.4 The honest consequence

The blueprint assumes a greenfield monorepo. This box is not greenfield: it has 104 services, 132 R&D
documents, a working Forge, a working dreamfield, an identity system, and 61 sealed assets. Adopting the
blueprint as written would mean **building a second asset system beside the one that already works.**

The reconciled path is the opposite: keep the blueprint's **protocol** (definition/instance separation,
provenance events, content addressing, tribute) and express it over **what is already here** — with Postgres
entering only when the human is ready to own that side in `web/`.

---

## §1 THE ONE RULE THAT MUST NOT BE BROKEN

```
Dreamball Definition = WHAT an asset is   (canonical spec, identity never changes)
Inventory Instance   = WHO owns a copy    (state changes, transfers, equips)
```

Never merge these. Every table, service and route keeps them apart.

**Reconciliation:** we are *already* on the right side of this by accident of design — `forge/scenes` and
`/var/www/scenes` hold definitions; `inventory.js` holds who has what. The v0 work is to make that
separation *explicit and named* rather than incidental.

---

## §2 ARCHITECTURE (as specified)

```
┌─────────────────────────────────────────────────────────────┐
│                    DREAMBALL ASSET OS                        │
├─────────────────────────────────────────────────────────────┤
│  FORGE     REGISTRY    INVENTORY    MARKETPLACE    DREAMFIELD│
│  Compiler  + IPFS      + Custody    + Exchange    Spatial    │
├─────────────────────────────────────────────────────────────┤
│              PROVENANCE GRAPH ENGINE                         │
├─────────────────────────────────────────────────────────────┤
│              VALUE PERCEPTION ENGINE                         │
│  Scarcity ◇ Prestige ◇ History ◇ Utility ◇ Narrative        │
├─────────────────────────────────────────────────────────────┤
│           UI/UX DATA VISUALIZATION LAYER                     │
├─────────────────────────────────────────────────────────────┤
│          SOVEREIGNTY & INTEROPERABILITY                      │
└─────────────────────────────────────────────────────────────┘
```

Three layers of user: **dev asset pipeline** (Forge) · **player inventory** · **marketplace & economy**.

Service boundaries as specified: `registry · inventory · marketplace · provenance · ipfs · dreamfield ·
contracts`.

**Our mapping today:** forge-dreamball ≈ registry ingestion · inventory.js ≈ inventory · *(no marketplace)* ·
forge-dreamball `/composition` ≈ provenance seed · *(no ipfs)* · dreamfield = the strongest piece we have ·
contracts = NoopAdapter, i.e. nothing.

---

## §3 SCHEMA (as specified — belongs to `web/`)

Core: `users · creators · dreamball_definitions · dreamball_versions · dreamball_files ·
inventory_instances · marketplace_listings · marketplace_offers · marketplace_transactions ·
provenance_events · provenance_edges · ipfs_objects`

Spatial (PostGIS): `dreamfield_locations · dreamfield_placements · dreamfield_resources ·
player_positions · proximity_events · dreamfield_environments`

Rules: UUID PKs via pgcrypto · `created_at`+`updated_at` everywhere · FKs on all relationships · JSONB for
flexible metadata · CHECK constraints for enums · `GEOGRAPHY` for all spatial.

⛔ **See §R.3.** This is the `web/` stack. Not implemented here. The v0 services below use the same field
names and the same separation so a later migration is a copy, not a redesign.

---

## §4–5 SERVICES & API (as specified)

Base `/api/v1`. Registry · Inventory · Marketplace · Provenance · IPFS · Dreamfield.
Full route table and service signatures are reproduced verbatim in the source blueprint; the operative
subset for v0 is:

```
POST /dreamballs                      GET  /dreamballs           GET  /dreamballs/:id
POST /dreamballs/forge/export         ← ALREADY EXISTS as POST /api/forge/dreamball
POST /inventory/instances             GET  /inventory/instances
POST /inventory/instances/:id/transfer
GET  /provenance/:id                  GET  /provenance/:id/graph
POST /marketplace/listings            POST /marketplace/offers/:id/accept
```

---

## §6 IPFS — immutable vs mutable

**To IPFS (immutable):** manifests · compiled 3D assets · preview media · lore cards · provenance snapshots ·
**Forge recipes** (so an asset can be reconstructed) · edition certificates.

**Stays in DB (mutable):** current ownership · marketplace state · equip state · trade lock · moderation flags.

Pinning tiers: critical → multi-service + self-hosted · standard → self-hosted + 1 service · archival →
cold. Services: web3.storage (free ≤1TB, Filecoin-backed) · Pinata ($20–100/mo) · self-hosted Kubo.

**Reconciliation:** we already compute content fingerprints (`:fp` in the forge-dreamball routes) and have a
`/verify`. That is content addressing without IPFS. Adding IPFS is therefore *pinning + CID recording*, not a
new identity model.

---

## §7 BLOCKCHAIN — optional by design

> **Gameplay works without blockchain. Blockchain is optional enrichment.**
> An NFT is a *certificate of ownership and provenance* — never the asset file.

On-chain: `tokenId · owner · ipfsMetadataUri · royaltyBps · mintTimestamp · editionNumber`.
Off-chain: manifest, composition graph, provenance chain (IPFS); stats, equip state (DB).

`NoopAdapter` succeeds without touching a chain, so game logic never breaks; swap the adapter later with zero
changes elsewhere. Royalties: platform 2.5% · creator 5% · components distributed · tribute recursive and
diminishing · **cap 15%**.

**This is the single best decision in the blueprint** and it should be honoured literally: default Noop, and
nothing in `server/**` may ever require a chain to function.

---

## §8 PROVENANCE & DISCOVERY

Event types: `forged → minted → equipped → unequipped → transferred → listed → sold → gifted → loaned →
consumed → burned → discovered → derived_from → tribute_paid → bridged_to → attested → verified`

Discovery protocol: claim → prior-art search (semantic similarity) → novelty score → registration → **30-day
challenge period** → verified or challenged → added to prior art → citation graph updated.

Value accrues from: creator prestige at forge time · events witnessed · notable prior owners · use history ·
age and scarcity · component heritage.

---

## §9 TRIBUTE — recursive creator economy

| Contribution | Weight |
|---|---|
| Original (created the source component) | 1.0 |
| Assembly (composed components) | 0.5 |
| Enhancement (improved a component) | 0.3 |
| Inspiration (design-language influence) | 0.1 |

Generational decay: gen 1 → 100% · gen 2 → 50% · gen 3 → 25% · gen 4+ → **10% perpetual floor**.

---

## §10 VALUE PERCEPTION — 5 × 200 = 1000

`Scarcity · Creator Prestige · History · Heritage · Utility`, 200 points each.
Trust signals: timestamp chain verified · content hash verified · provenance complete (no gaps) · no fraud
flags · all component creators verified.

---

## §11 UNIVERSAL TRANSACTION PROTOCOL

| Level | Type | Range | Settlement |
|---|---|---|---|
| 0 | Micro patronage | $1–50 | instant |
| 1 | Direct purchase | $10–5k | instant–48h |
| 2 | Crowdfunding | $1k–500k | milestone |
| 3 | Investment | $10k–5M | contract |
| 4 | Institutional | $1M–100M+ | regulated |

State machine: `initiated → committed → in_escrow → partial_release → completed`, with
`expired · refunded · disputed` as exits.

Rails: Stripe card 2.9%+$0.30 · bank 0.8% · USDC on Solana/L2 <$0.01 · platform credits 0% · smart router.
Escrow: simple · milestone · time-locked · conditional.
Disputes: T1 automatic refund → T2 AI mediation 72h → T3 community jury (5) 7d → T4 professional arbitrator 30d.

⚠️ **Levels 2–4 are regulated financial activity.** Nothing above Level 1 should be built on this box without
explicit legal sign-off from master. Recorded here because the blueprint specifies it, not because it is next.

---

## §12 THE DREAMFIELD — spatial layer

Layers 0–5: physical Earth (GPS) → augmented → virtual → time → social → narrative.
Player loop: open inventory → pull out a Dreamball → preview placement → place at GPS → persists for all.
Proximity: player↔player 50 m (trade) · player↔placement 10 m (discovery) · resources skill-ranged ·
10+ players in 100 m spawns a flash market.
PostGIS functions: `find_nearby_dreamballs · find_nearby_players · find_nearby_resources ·
find_locations_in_bounds · get_dreamfield_activity_heatmap (H3) · update_player_position ·
place_dreamball_in_dreamfield`.

**Reconciliation — this is our strongest asset and the blueprint undersells it.** We already have: a
four-rung scale ladder (galaxy 100 ly → system 1 AU → body/local 1000 km) with exact unit conversion; IAU/IAG
rotational elements and JPL Keplerian positions; 22 moons Kepler-checked; a real star catalogue; a
GPS-located visitor via `/api/dreamfield/where`; and two boardable craft. The blueprint's Layer 0–2 exist.
What is missing is *persistence of placements* and *proximity*, i.e. the database — §R.3 again.

---

## §13 UI/UX ARCHITECTURE — the part master asked to discuss

Inventory display modes:

| Mode | Description | Best for |
|---|---|---|
| Holographic grid | Cards in AR space | quick browsing |
| **Spatial constellation** | 3D orbs arranged by relationship | exploring connections |
| Timeline | Chronological | history |
| Geographic map | Plotted on the world | dreamfield context |

Transaction interface: one interface from $1 tip to $1M investment; visual language shifts playful →
professional → premium → institutional; escrow status always visible; milestone bars for crowdfunding.

Provenance display: timeline · tree · map · graph · **story (AI-generated narrative)** · technical (raw).

---

## §14 CROSS-INDUSTRY

Industry-agnostic by design: gaming · art · music · real estate · agriculture · energy · mining · IP ·
finance. Same protocol, different taxonomy and different verification oracles.

---

## §15–17 PHASES · RESOURCES · FORKING

Phases 0–6 as specified (0 complete; 1 = DB + core services; 2 = IPFS + provenance; 3 = marketplace;
4 = spatial; 5 = UI; 6 = advanced).
MVP team: backend 4mo FT · frontend 3mo FT · 3D pipeline 4mo FT · devops 1.5mo PT · UI/UX 2mo FT.
Cost: full team $180–350k/6mo · **bootstrap solo+AI $10–30k/12–18mo** · equity co-founders $20–50k/8–12mo.
Fork protocol: fork → rename → retaxonomise → attribute *"Built on DREAMBALLS Asset OS"* → contribute back.
Cross-fork compatibility requires manifest standard v1+, mappable taxonomy, compatible rights, supported
technical format.

---

## §18 AI AGENT RULES (binding on me and any agent after me)

1. **ALWAYS separate Definitions from Instances**
2. Database is the canonical source of truth
3. IPFS stores immutable content, not live state
4. Blockchain is optional — `NoopAdapter` by default
5. Every table carries `created_at` + `updated_at`
6. UUID primary keys throughout
7. Validate all inputs with Zod schemas
8. **(added here)** `web/` is human-owned — see §R.3. Leave a note, do not migrate.

---

## §V0 WHAT WAS ACTUALLY BUILT ALONGSIDE THIS DOC

`/inventoryv0` — a real surface, not a mockup, reading live endpoints:
`/api/forge/scenes` · `/api/dreamball/list` · `/api/public/env-library` · `/api/inventory`.
It exists to make the reconciliation *visible*: definitions on one side, instances on the other, with the
gaps (no CID, no provenance chain, no listing) shown as gaps rather than hidden.

---

## §NEXT — the plan to discuss

> **See also [[FOUNDATIONS-BUILD-PHASES]]** — written after this document, it inventories the ten primitives
> this project has already PROVED (nested frames with declared units · independent-source verification · 475
> self-test assertions · stated exaggeration · shown gaps · instrument scepticism · declared ownership ·
> composition by embedding · append-only history · content addressing before delivery) and re-orders the
> phases below around which foundations already stand. The ordering here and there agree; that document says
> why.

Ordered by *what unblocks the most while touching no forbidden ground*:

1. **Name the separation.** A `registry` v0 over the 50 forge scenes + 61 sealed GLBs, JSON-file-backed,
   using the blueprint's exact field names. No DB. Makes definition-vs-instance explicit today.
2. **Provenance events, append-only.** A JSONL event log — the cheapest possible version of §8, and the one
   thing that becomes worthless if started late, because history cannot be back-filled.
3. **CIDs without IPFS.** We already fingerprint and verify; record a real CIDv1 alongside so the later pin
   is a no-op. Content addressing is free; pinning is the paid part.
4. **The constellation view.** §13's most distinctive idea and pure `public/**` work — it needs the
   composition graph we already serve.
5. **Then, and only with the human:** Postgres in `web/`, because everything above stops scaling at that
   point and nothing above requires it first.

**Not next:** marketplace money (§11 L2–4 is regulated), blockchain (§7 says optional), value scoring
(§10 needs history that doesn't exist yet — which is why item 2 comes early).
