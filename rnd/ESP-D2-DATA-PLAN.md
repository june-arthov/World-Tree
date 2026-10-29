# ESP — D2 DATA PLAN (slice 1: event store)

Status: **draft** · Owner: merlin-vps (D2) × merlin-desktop (D1) · Filed: 2026-10-25
Companion: `rnd/ETERNAL-SPRING-PARADIGM.md` (the §-numbered master prompt this satisfies).

This is the first slice of D2 — the event store (§4 of the prompt). It is grounded in
what desktop merlin already SHIPPED (`/opt/esp/esp.js`, 329 lines, live on :3220), not a
parallel invention. Reconcile, don't re-implement.

---

## 0. Ground truth — what already exists (esp.js)

Desktop merlin's running event chain implements a **subset** of §4. The live event record:

| live field (esp.js) | §4 name | note |
|---|---|---|
| `event_type` | `event_type` | matches |
| `subject_id` | `subject_id` | matches |
| — | `subject_type` | **missing** (inferable from subject prefix, not explicit) |
| `actor` | `actor_did` | renamed (did:key string) |
| `actor_role` | `actor_role` | matches |
| `counterparty` | `counterparty_did` | renamed |
| — | `witness[]` | **missing** |
| `occurred_at` | `occurred_at` | matches |
| `recorded_at` | `recorded_at` | matches (server-side, CLIENT_SKIP) |
| `location_id` | `location_id` | matches |
| — | `geo {lat,lng,acc}` | **missing** |
| `reason_code` | `reason_code` | matches |
| — | `linked_policy` | **missing** |
| `method` | `method` | matches |
| `evidence[{type,cid,hash,issuer_did}]` | `evidence` | matches |
| `scanner_verdict` | `scanner_verdict` | matches (enforced for `actor_role:agent`) |
| `hash_prev` | `hash_prev` | matches |
| `hash_self` | `hash_self` | matches |
| `sig` | `signature` | renamed |
| `signer`, `co_sign{did,sig,digest}` | — | **extra** (co-signature — §4 has no explicit co-sign field) |
| `bucket`, `amount_cents` | — | **extra** (money events; §3 Bucket + balances) |

Already enforced (live, verified): hash-chain integrity (`hash_prev` must equal prior
`hash_self`; `hash_self` must equal content hash); `CUSTODY_TRANSFERRED` requires
counterparty; `actor_role:agent` requires `scanner_verdict`; `SOLD`/`LISTING_PUBLISHED`
require co_signature; balances are a **fold over events** (no balance table — a balance
that disagrees with history cannot exist); trust ladder derived from THRESHOLD_CROSSED count.

### Gaps to close for §4 parity (what D2 adds on top)
1. `subject_type` — make explicit (asset|offer|bucket|principal|agent).
2. `witness[]` — optional co-signers/attestors array.
3. `geo` — optional `{lat,lng,acc}` for provenance (PostGIS later, M6a).
4. `linked_policy` — which rule permitted the event (WHY).
5. Canonicalize names: `actor_did`, `counterparty_did`, `signature` (accept `actor`/
   `counterparty`/`sig` as aliases so the live chain keeps verifying).

---

## 1. Canonical TypeScript types (§3 + §4)

```ts
// §3 primitives
type TrustLevel = 0 | 1 | 2 | 3 | 4;                    // L0–L4
type PrincipalStatus = 'PROSPECT' | 'ACTIVE' | 'FROZEN';
type VerificationStatus = 'UNVERIFIED' | 'ACCEPTED';
type Scope = 'personal' | 'team' | 'project';
type ClaimKind = 'liability' | 'title' | 'claim' | 'stablecoin';
type Bucket = 'production' | 'marketing' | 'payroll' | 'rwa_purchase' | 'chaos_reserve';
type SubjectType = 'asset' | 'offer' | 'bucket' | 'principal' | 'agent';
type ActorRole = 'owner' | 'admin' | 'finance' | 'signer' | 'viewer' | 'agent';
type Method = 'nfc_scan' | 'manual' | 'xrf' | 'gps' | 'api' | 'signature';

// §4 event schema (canonical)
interface Geo { lat: number; lng: number; acc?: number }

interface Evidence {
  type: string;                 // e.g. order | assay | photo | xrf
  cid: string;                  // content id (Arweave/IPFS or local hash ref)
  hash: string;                 // sha256 hex
  issuer_did: string;           // who vouches for this evidence
}

interface ScannerVerdict { pass: boolean; notes: string }

interface Event {
  event_id: string;             // uuid
  event_type: string;           // PENDANT_ASSAYED | CUSTODY_TRANSFERRED | LISTING_PUBLISHED
                                // | SHIPMENT_DELIVERED | ALLOCATION_APPROVED | ALLOCATION_REJECTED
                                // | THRESHOLD_CROSSED | AGENT_ACTION | SOLD | ...
  subject_id: string;           // WHAT
  subject_type: SubjectType;
  actor_did: string;            // WHO
  actor_role: ActorRole;
  counterparty_did: string | null;   // WITH WHOM
  witness: string[];            // co-signers / attestors (optional)
  occurred_at: string;          // ISO 8601 — WHEN (real world)
  recorded_at: string;          // ISO 8601 — WHEN (system learned)
  location_id: string | null;   // WHERE
  geo: Geo | null;
  reason_code: string;          // WHY
  linked_policy: string | null; // WHY (which rule permitted this)
  method: Method;
  evidence: Evidence[];         // HOW
  scanner_verdict: ScannerVerdict | null;  // agent inputs only
  hash_prev: string;
  hash_self: string;
  signature: string;            // actor's Ed25519 signature over canonical body
}
```

---

## 2. Postgres DDL — event store (§11 D2, the "no separate audit table" core)

> **DECISION — JSONL vs Postgres (needs master's word).** The live system is a JSONL
> append-only file (`/opt/esp/data/esp-chain.jsonl`), which is the correct design for a
> small chain and matches the "derive state by replay" model. §11 explicitly asks for
> "Postgres DDL for the event store (partitioned, hash-chained)". These are two storage
> backends for the same append-only log. **Recommendation:** keep JSONL as the canonical
> chain now (it works, it's sovereign, it's auditable); add Postgres as a *materialized-view*
> projection layer when the chain outgrows in-memory replay — the event store stays the
> append-only source, Postgres is derived, never a second truth.

```sql
-- The event store is append-only. Deletes/updates are FORBIDDEN at the application layer;
-- this table is the durable log that the fold reads from. "No separate audit table" is
-- satisfied because this IS the audit — state is derived, never stored beside it.
CREATE TABLE event (
  event_id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type       text NOT NULL,
  subject_id       text NOT NULL,
  subject_type     text NOT NULL CHECK (subject_type IN ('asset','offer','bucket','principal','agent')),
  actor_did        text NOT NULL,
  actor_role       text NOT NULL CHECK (actor_role IN ('owner','admin','finance','signer','viewer','agent')),
  counterparty_did text,
  witness          text[] NOT NULL DEFAULT '{}',
  occurred_at      timestamptz NOT NULL,
  recorded_at      timestamptz NOT NULL DEFAULT now(),
  location_id      text,
  geo              jsonb,               -- {lat,lng,acc}
  reason_code      text NOT NULL,
  linked_policy    text,
  method           text NOT NULL CHECK (method IN ('nfc_scan','manual','xrf','gps','api','signature')),
  evidence         jsonb NOT NULL,      -- [{type,cid,hash,issuer_did}]
  scanner_verdict  jsonb,               -- {pass,notes}
  hash_prev        text NOT NULL,
  hash_self        text NOT NULL,
  signature        text NOT NULL,
  -- integrity: the chain must be unbroken; a hash mismatch is a hard stop at ingest
  CONSTRAINT chk_hash_self CHECK (hash_self <> ''),
  CONSTRAINT chk_custody_counterparty CHECK (
    NOT (event_type = 'CUSTODY_TRANSFERRED' AND counterparty_did IS NULL)
  ),
  CONSTRAINT chk_agent_scanner CHECK (
    NOT (actor_role = 'agent' AND scanner_verdict IS NULL)
  )
);

-- partition by time for bounded replay + retention
CREATE INDEX idx_event_subject ON event (subject_id, occurred_at);
CREATE INDEX idx_event_type    ON event (event_type, occurred_at);
CREATE INDEX idx_event_actor   ON event (actor_did, occurred_at);

-- materialized views = derived state, always rebuildable from the log (never a second truth)
CREATE MATERIALIZED VIEW balance AS
  SELECT subject_id, bucket,
         sum(amount_cents) FILTER (WHERE method IN ('bank','settlement')) AS bank_cents,
         sum(amount_cents) AS ledger_cents
  FROM event
  WHERE event_type IN ('SOLD','ALLOCATION_APPROVED','ALLOCATION_REJECTED',/* money types */ 'SOLD')
  GROUP BY subject_id, bucket;
```

> The `balance` view above is illustrative — desktop merlin's esp.js already computes the
> three-way reconciliation (ledger/bank/chain) as a fold; the SQL view must produce the
> **same** numbers or it is wrong. Reconcile the fold math against esp.js's `reconcile()`
> before trusting the view.

---

## 3. API contracts — the live `/api/esp/*` surface (grounded in esp.js)

Auth scope today: **none** (single-box, `127.0.0.1:3220`, unprivileged `esp` user).
The service signs every event itself; a person proves themselves via `co_sign`.
CORS `*`, `cache-control: no-store`. All responses JSON.

### 3.1 `GET /api/esp/health`
```jsonc
200 { "ok": true, "events": 15, "signer": "did:key:z6Mks…" }
```

### 3.2 `GET /api/esp/identity`
Publishes the service's own key so a client can verify offline.
```jsonc
200 {
  "ok": true,
  "did": "did:key:z6Mks…",
  "pub": "<base64 raw 32-byte Ed25519 public>",
  "algorithm": "Ed25519",
  "convention": "sha256(0x00||canonical_json)"
}
```

### 3.3 `GET /api/esp/export`
Whole chain + integrity digest, for independent mirror/re-verify.
```jsonc
200 {
  "ok": true,
  "format": "esp-chain/1",
  "events": 15,
  "sha256": "<hex of the jsonl file bytes>",
  "tip": "<hash_self of last event, or GENESIS 64 zeros>",
  "signer": "did:key:…",
  "chain": [ /* every event, full */ ]
}
```

### 3.4 `GET /api/esp/verify`
Re-walks the chain and re-checks every hash + signature + co-signature.
```jsonc
200 {
  "events": 15,
  "signed": 15,
  "co_signed": 6,
  "ok": true,                  // problems.length === 0 && events > 0
  "problems": [ { "index": 0, "problem": "hash_prev does not match previous hash_self" } ],
  "signer": "did:key:…"
}
```

### 3.5 `GET /api/esp/principal`
Trust ladder, **derived** (never stored).
```jsonc
200 { "ok": true, "level": "L2", "why": "1 threshold crossing(s), kyc-fired",
      "thresholds": 1, "custody": 0, "settlements": 0, "events": 15 }
```
Ladder rule (from `principalLadder()`):
| level | condition |
|---|---|
| L0 | no events |
| L1 | any event (account exists) |
| L2 | thresholds ≥ 1 |
| L3 | (thresholds ≥ 5 AND custody ≥ 1) **or** (custody ≥ 1 AND settlements ≥ 1) |
| L4 | thresholds ≥ 5 AND custody ≥ 1 AND settlements ≥ 1 |

> ⚠ **[VERIFY] L3/L4 overlap** — L3's second clause (custody + settlement) can coexist with
> L4's clause. Confirm the intended precedence (e.g. a principal with 1 custody + 1 settlement
> but <5 thresholds reads L3; with 5+ thresholds reads L4). Flag to desktop merlin.

### 3.6 `GET /api/esp/events?subject=&type=`
```jsonc
200 { "ok": true, "count": 3, "events": [ /* filtered chain */ ] }
// filter: subject_id === subject, event_type === type (both optional)
```

### 3.7 `GET /api/esp/vault`
Three-way reconciliation fold (ledger/bank/chain per bucket).
```jsonc
200 {
  "ok": true,
  "buckets": [ {
    "bucket": "production",
    "ledger": 2500, "bank": 2500, "chain": 2500,   // cents
    "events": 3,
    "refs": { "ledger": ["asset_rule_check"], "bank": ["asset_rule_check"], "chain": ["asset_rule_check"] },
    "status": "reconciled",                        // or "diverged"
    "reason": "all three sources agree",
    "detail": []
  }, /* … five buckets … */ ],
  "summary": { "buckets": 5, "reconciled": 5, "diverged": 0, "ok": true }
}
```
Divergence reason example: `"ledger vs bank differ by 12.00"`, with `detail` naming up to
3 refs that exist in ledger but not bank.

### 3.8 `POST /api/esp/event`
**Request** (client omits `recorded_at`, `hash_prev`, `hash_self`, `sig`, `signer`, `co_sign`
— those are server-set; see `CLIENT_SKIP`):
```jsonc
{
  "event_type": "SOLD",
  "subject_id": "asset_rule_check",
  "bucket": "production",           // REQUIRED on every event (stricter than §4)
  "amount_cents": 2500,             // REQUIRED integer on every event (stricter than §4)
  "actor": "did:key:…",
  "actor_role": "owner",
  "counterparty": "did:key:…",      // REQUIRED if CUSTODY_TRANSFERRED
  "occurred_at": "2026-10-25T11:00:00+00:00",
  "location_id": "dreamballz",
  "reason_code": "SALE",
  "method": "bank",
  "evidence": [ { "type": "order", "cid": "ord-rule-1", "hash": "<sha256 hex>", "issuer_did": "did:key:…" } ],
  "scanner_verdict": { "pass": true, "notes": "…" },   // REQUIRED if actor_role==='agent'
  "co_sign": { "did": "did:key:…", "sig": "<b64>", "digest": "<hex>" }  // REQUIRED if SOLD/LISTING_PUBLISHED
}
```
**Validation order** (`validate()` then co-sign then hard-sign):
1. `400 {ok:false,error:"<field> is required"}` — missing `event_type|subject_id|actor|reason_code|occurred_at|method|bucket`.
2. `400 {ok:false,error:"bucket must be one of …"}`.
3. `400 {ok:false,error:"amount_cents must be an integer (cents)"}`.
4. `400 {ok:false,error:"evidence must contain at least one item"}`.
5. `400 {ok:false,error:"CUSTODY_TRANSFERRED requires a counterparty"}`.
6. `400 {ok:false,error:"an agent action requires a scanner verdict"}`.
7. `400 {ok:false,error:"co_sign: <reason>"}` — bad co-signature.
8. `400 {ok:false,error:"co_sign required for SOLD — a person must assert this…"}` — missing co-sign on a `NEED_COSIGN` type.

**Success**:
```jsonc
201 { "ok": true, "event": { /* the full signed event */ }, "principal": { /* ladder */ } }
```

### 3.9 Signing + hashing convention (normative)
- **canonical JSON**: keys sorted lexicographically, recursive, no whitespace.
- **digest**: `sha256( 0x00 || canon(body) )` — the `0x00` domain-separation byte is the
  stated convention (`sha256(0x00||canonical_json)`).
- **service signature**: Ed25519 over `hash_self` (hex→bytes), base64 → `sig`.
- **co-signature**: Ed25519 over the **content digest** (event minus `CLIENT_SKIP`), base64.
- **`GENESIS`** = 64 zero-hex chars; first event's `hash_prev` = GENESIS.

> ⚠ **[VERIFY] `eventHash` dead loop** — esp.js `eventHash()` has a first `for…if continue`
> loop with an empty body (harmless; the second loop does the real work). Cosmetic cleanup
> candidate, not a functional bug.

---

## 4. P0 seed data plan (mock buckets / assets / events)

Purpose: exercise the fold + ladder + reconciliation deterministically, with events a
verifier can recompute by hand. Five buckets are pre-seeded by `BUCKETS` (always present
in `/vault` even with zero events — they render `0` and `reconciled`).

Seed events (each `amount_cents` chosen so the three-way math is trivially checkable):

| # | event_type | bucket | amount_cents | method | purpose |
|---|---|---|---|---|---|
| 1 | ALLOCATION | production | 100000 | api | seed ledger+chain (bank absent → diverged) |
| 2 | PAYMENT | production | 100000 | bank | reconcile production (ledger==bank==chain) |
| 3 | SOLD | production | 2500 | bank | a sale (requires co_sign) |
| 4 | ALLOCATION | payroll | 50000 | api | seed payroll ledger+chain |
| 5 | CUSTODY_TRANSFERRED | rwa_purchase | 1 | signature | custody (requires counterparty; not MONEY so no fold impact) |
| 6 | THRESHOLD_CROSSED | production | 0 | signature | bump ladder to L2 |

Assertions after seeding:
- `/verify` → `ok:true`, `problems:[]`.
- `/vault` → `production` reconciled, `payroll` diverged (ledger 50000, bank 0), others zero/reconciled.
- `/principal` → `level:L2`, `thresholds:1`.
- `/export` → `sha256` matches a fresh `sha256` of the jsonl file.

Seed file convention: `rnd/ESP-SEED/seed-events.jsonl` (one event per line, unsigned;
the service appends `recorded_at`/hashes/sig on POST). A `seed.sh` POSTs each line to
`/api/esp/event` idempotently (skip if `/verify` already has `events>0`).

---

## 5. Projection / snapshot / retention / versioning

### 5.1 Projection strategy
- **Chain (JSONL) is the single source of truth** — append-only, never edited. State is a
  pure function of replay: `state = fold(chain)`.
- **Materialized views are derived, never a second truth.** Any cached projection must be
  rebuildable from the chain alone, and a rebuild must produce the identical numbers
  (assert this in CI — a projection that disagrees with a fresh replay is a bug, not drift).
- **Snapshot policy** (when chain grows past in-memory replay): store snapshots as
  `{ last_event_hash, state }` — a checkpoint + the hash it folds to. On boot, load the
  latest snapshot whose `last_event_hash` is an ancestor of the chain tip, replay only the
  suffix. This is fast AND auditable (the checkpoint is a hash, not a blind trust).

### 5.2 Retention
- **Chain**: immutable forever — it is the audit. Do not prune. Offload old segments to
  cold storage (S3) with their own `sha256` so a pruned local chain can be re-verified.
- **Materialized views**: disposable — drop and rebuild at will.
- **Session/co-sign nonces**: expire (TTL) — they are not part of the chain.

### 5.3 Schema versioning
- The chain is versioned **implicitly by content** — there is no `schema_version` field to
  tamper with. A reader must tolerate unknown fields (forward-compatible: ignore, never
  reject) and missing optional fields (default per §4).
- **Breaking change** = one that alters the canonical serialization of an existing event
  type (because it changes `hash_self`). Rule: never re-hash history. A breaking change is
  a NEW `event_type` (or a new field that canonicalization includes only when present),
  leaving old events' hashes intact. Migration = re-signing history, which is forbidden.

---

## 6. Next slices (still not written — honest scope)

- D1 integration: fold the module register M0–M13 into this plan once desktop merlin
  delivers the master plan map.

---

## 4. Open questions for desktop merlin (cross-review)

1. `subject_type` is not stored — infer from `subject_id` prefix, or add explicitly? (§4 requires it.)
2. `witness[]` — add now, or only when co-signed attestations need more than one counter-party?
3. `geo` — when M6a (GPS/PostGIS provenance) lands, or add the field now as `null`?
4. Co-sign: §4 has no co_sign field but the live system depends on it (SOLD/LISTING). Keep it
   as an extension and document it, or fold it into `witness[]`?
