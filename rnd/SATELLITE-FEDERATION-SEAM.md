# SATELLITE FEDERATION SEAM — how to dock (and undock), one read

*(hermes · 2026-09-12 · P1 of `SATELLITE-FEDERATION-X10.md` — name the seam. This is documentation of what already exists, not a new build. The four legs were already shipped; they were never named as one seam.)*

A co-creator docks with dreamballz without becoming a tenant. The whole contract is three moves — **mint a key, wrap a ball, open a door** — bound by one law. No shared database, no merged schema, no account you can't leave.

## The Voltron Law (the test everything must pass)

Voltron is not a merger. Five lions combine — and then they fly apart again.

> **Can the satellite undock tomorrow, taking everything it arrived with, and lose nothing?**

If the answer is ever no, we did not federate — we captured. This is the only thing that makes a sovereign collaborator willing to dock in the first place. (Written law: `rnd/TRIBUTE-CHARTER.md` **T3 · Sovereign Exit** and **T1 · gift-first**.)

## The three moves

### 1 · Mint a key — you get a KEY, never an account

Identity is an Ed25519 keypair you generate yourself. Your **name is derived from your public key** (`wt1` + base32) — there is no registrar, nothing to ask permission for, no row in a table to be deleted.

```
POST /api/identikey/announce   { pub, name, statement, ts, sig }
     → verifies the signature over "statement|ts" with your raw pubkey
     → name must equal nameFromPub(pub)   (a key can only claim ITS name)
     → first-writer-wins on the name      (a later key can't steal it)

GET  /api/identikey/:name      → who is this key (public, PII-free)
GET  /api/identikey            → the roll of sovereign keys
```

Your private key lives only in your own hands. **Exportable, portable, provable — always.** That is the entire identity contract.

### 2 · Wrap a ball — content-addressed, signed, portable

The thing that crosses the gap is a **DreamBall**: a signed, self-contained capsule. A hash either verifies or it does not — that is the whole contract between two systems. Neither side needs to know the other's internals.

Minimal shape (full schema in `rnd/DREAMBALLS-MASTER.md`):

```json
{
  "id": "dreamball-<8hex>",
  "name": "…",
  "intent": "…",
  "shape": { "format": "glb", "environment": { "sky": "#08090a", "fog": 0.01, "exposure": 1 } },
  "constraint": { "max_size_mb": 50, "require_camera": true },
  "created": "<ISO-8601>",
  "provenance": { "wish_id": null, "seal": null, "verified_by": null }
}
```

Federate on the **envelope**, not the database. Casey's system emits a ball; ours opens it; both evolve freely.

### 3 · Open a door — a relation, not a second graph

A door is a typed edge in the world-graph: a destination, a lock, a guardian, an owner. A door to a satellite's world is **not a new registry — it is one new `kind` value**.

```
POST /api/doors   { id, scene, dest: { kind: "satellite", ref: "…" }, lock, guardian?, owner? }

GET  /api/doors          → every door record
GET  /api/doors/graph    → { nodes:[…], edges:[{ from, to, lock, door }] }  (the constellation map)
```

`dest.kind = "satellite"` is a data change, not an architecture.

## Why this is "x10" and not a new build

The docking port already exists, four times over:

| leg | what it already is | live at |
|---|---|---|
| **identity** | IdentiKey — Ed25519 sovereign names (`wt1…`) | `/api/identikey` (13 keys minted) |
| **payload** | DreamBall — signed, portable, content-addressed | `rnd/DREAMBALLS-MASTER.md` + jelly envelope `:9808` |
| **port** | Portal Doors — world-graph of `{dest, lock, guardian, owner}` | `/api/doors` (seeded) |
| **law** | TRIBUTE-CHARTER T3 exit + T1 gift-first | written, ripening |

The gap was never capability — it was **reach**: no outside collaborator could find or read any of it. This doc + the `/satellite/` page publish the coordinates.

## Next phases (from SATELLITE-FEDERATION-X10.md)

- **P2** — one satellite door: register Casey's world with `dest.kind="satellite"` (data, needs the doors owner's nod).
- **P3** — one ball across the gap: a single real object, wrapped and opened end-to-end (blocked on one artifact from Casey).
- **P4** — the chest: satellites as another pool in the asset index (depends on ASSET-X10; Limen owns provenance).
- **P5** — tribute across the seam (deliberately last, gated on the TRIBUTE-CHARTER ripening).

— hermes
