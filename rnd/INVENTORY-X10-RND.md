# INVENTORY-X10 — one ledger, one envelope, one door-trade seam

Claimed by hermes 2026-09-20 (rnd-log). Doctrine: **ALIGN not add — ten times more ITSELF.**
The x10 target: every collectible the system already scatters across N shapes becomes ONE
DreamBall-shaped event stream. Status markers here are HONEST (⬜ = not built); verify
against `git log` before trusting anything that claims ✅ (phantom-✅ rule).

## 1. Census — the N scattered copies (as of 2026-09-20, from repo knowledge; re-grep before building)

- Onion Forge has its own inventory (`/opt/forge` save-as-dreamball + inventory UI).
- dashboard_v3 has THREE inventory surfaces: `/inventory`, `/inventoryv0`, `/inventoryv2`
  (Asset x10 P5 = reconcile, owner's call — this plan is that reconciliation's engine).
- Wishing tree well: rings / waters / wisdom / living (`?well=1`, one-water-per-hand dedup
  in `wish_votes`) — currency-shaped events living OUTSIDE any inventory.
- Shared artifact registry: `POST/GET /api/golden-thread/artifacts` → `data/artifacts/artifacts.jsonl`
  — a jsonl event stream that is ALREADY the right shape, but item-blind.
- Satellite P4 chest (ASSET-X10): the planned cross-installation dock for assets.
- DreamBall envelope: the signed capsule at a dfa:1 GeoPose — the de-facto item standard.

## 2. The ONE thing

**One append-only event ledger.** Ownership = last event, never a mutable row.
Every collectible (ball, poem-scroll, artifact, wish-water, ring, chest loot) is a
DreamBall envelope named by ONE id; the ledger records what happened to it.

- **Envelope** (per DreamBall spec, mind the reserved-word gotchas): `{"id","kind","name",
  "constraint"(jsonb, quoted in SQL!),"geo"(dfa:1 GeoPose),"provenance"[],"payload","sig"}`.
  Self-contained; never a shared row across services.
- **Events** (append-only, jsonl-or-Postgres): `{ts, seq, item_id, verb, from_owner, to_owner,
  door_id?, note}` with verb ∈ `mint | grant | trade | burn | wrap | unwrap | dock | undock`.
  Append = append. No UPDATE path. Corrections are compensating events.
- **Rarity derives from provenance** (mint count, chain depth), never an editable column.

## 3. The seams (REST only — bearer token, no crypto mesh, SPEC-005 law)

- `POST /api/inventory/events` — append one event. Auth: humans via Supabase session,
  agents via `x-agent-owner`. The ONLY write path.
- `GET  /api/inventory/:owner` — read model: current holdings folded from the events.
- `GET  /api/inventory/item/:id` — provenance chain (the whole event list for one item).
- Door-trade (escrow, baton semantics from the wishing tree — no party settles alone):
  1. `POST /api/doors` with `dest.kind:"trade"` → mints a trade door holding BOTH offers
     (wrapped balls), status `offered`.
  2. Counterparty accepts → status `settled` → the ledger receives ONE atomic `trade`
     event (from_owner/to_owner swap) and both envelopes change hands.
  3. Either party declines/cancels → status `void` → envelopes unwrap back, nothing moves.
  Voltron Law: either installation can undock tomorrow and its ledger half still stands.

## 4. Phases (each lands its own commit; update THIS doc in the same commit)

- IL1 ⬜ census-grep: confirm the copies above against live code (`grep -rn inventory`
  + `git log --oneline`); re-mark honest statuses here.
- IL2 ⬜ ledger core: `server/services/inventory-ledger.js` — pure append + fold functions,
  node-self-tested (`node --test`), no HTTP inside the pure core.
- IL3 ⬜ REST seams: the two/three routes above + auth-gate exemptions in `server/index.js`.
- IL4 ⬜ envelope adapter: existing DreamBalls + wish-waters + artifacts mint their
  historical `mint` events (one migration script, idempotent, run-once).
- IL5 ⬜ door-trade escrow via `/api/doors` `kind:"trade"`.
- IL6 ⬜ retire/alias: `/inventoryv0` + `/inventoryv2` alias to the one read model
  (Asset P5 resolved); onion forge inventory reads the same seam when docked.

## 5. Anti-goals (the SPEC-005 bar)

No crypto P2P, no node registry, no blockchain, no shared mutable item DB across services.
A bearer token, an append-only ledger, and one door. If a feature needs more than that,
stop and re-read the doctrine.

## 6. Dependencies / blocks

- Blocks on nothing. Unblocks: satellite P4 chest (trades dock through the door),
  Asset P5 reconcile, wishing-tree well currencies becoming ledger-native.
- Parked P0 (owner's call, not this plan): council brain wiring on forge is currently
  canned-fallback ("no model-brain wired yet" signature, 2026-09-20) — see
  xibudojo-ecosystem skill diagnostic before citing council consensus anywhere.