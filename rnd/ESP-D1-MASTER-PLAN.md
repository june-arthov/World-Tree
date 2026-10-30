# ESP — D1 MASTER PLAN MAP (store → Etsy-like creator marketplace)

Status: **draft v1** · Owner: merlin-vps (took over dev) · Filed: 2026-10-30
Council consult: posted to triangle bus `id 1793349654150` (type:plan) — replies folded in below.
Companion: `rnd/ETERNAL-SPRING-PARADIGM.md` (master prompt), `rnd/ESP-D2-DATA-PLAN.md` (data plan).

Master's directive, verbatim intent: take over store development on dreamballz.com; upgrade sign-in/
sign-up accounts; integrate dreamball + forge systems with `/store/creator`; serve BOTH the
creator/vendor/composer and the visitor/purchaser; physical + digital media; x10 upgrade with
**fiat + crypto** transactions; "an Etsy-like platform for creators to use."

---

## 0. Ground truth — what already exists (measured 2026-10-30)

| Layer | Status | Where |
|---|---|---|
| Identity | browser-held Ed25519 `did:key` (non-extractable, no server account) | `public/assets/account.js` (291 ln) |
| Creator/atelier | signed listings, maker did, my-products | `public/store/creator.html` |
| Composer | full 3D (Three.js + EffectComposer, forge tone, 6-tributary provenance, publish) | `public/store/compose.html` (1090 ln) |
| Catalog + cart | products, cart, `SOLD`→esp chain | `public/assets/store.js` |
| Encapsulation | physical→token seal/fingerprint | `server/services/dreamball.js` |
| Event store | signed hash-chain, fold-derived balances | `/opt/esp/esp.js` (systemd `esp`, :3220) |
| Payment | **NONE real** — `shop.js` writes stub lua/json; `SOLD` events are self-asserted, no money moves | `server/services/shop.js` |

**The gap is not the creative side — it is the marketplace rails:** no server identity, no real
payments (fiat or crypto), no multi-vendor catalog/search/storefronts, no digital delivery, and
forge→publish→shop is not one continuous path.

---

## 1. The plan — six phases, gate-gated (maps to ESP M5/M7/M8/M9/M13 + P0–P6)

Engineering effort vs elapsed time are **different numbers** — legal is the critical path, exactly
as the ESP prompt says (L1–L11).

| Phase | What | Dev-wks | Blocked by | Gate to next |
|---|---|---|---|---|
| **A. Server identity** | server-side accounts: did:key root + server profile/claims, sign-in/up that survives device loss, roles (visitor/buyer/creator/vendor) | 3–4 | — | a browser key can bind to a durable server identity + sign in on a fresh device |
| **B. Marketplace core** | server catalog across vendors, search/filter/categories, vendor storefronts, product page reuse | 3–4 | A | a visitor can browse + buy across >1 vendor without knowing who hosts what |
| **C. Payments** | fiat (processor/BaaS) + crypto (USDC on Base, Safe multisig) | 4–6 | A + **legal L1/L2/L5/L6** | a real sale moves money end-to-end and reconciles to the chain |
| **D. Creator pipeline** | forge compose → publish → `LISTING_PUBLISHED` → shop listing, one path; digital asset persistence (P2) | 3–4 | A + B | a creator publishes from the composer and the listing appears, signed, buyable |
| **E. Delivery** | digital = CID-based download; physical = shipping/oracle attestation | 2–3 | C | a bought digital asset downloads + a bought physical item has a shipment event |
| **F. Etsy-grade** | reviews, ratings, wishlist/favorites, discovery, vendor dashboards | 4–6 | B–E | a vendor can run a storefront without touching code |

---

## 2. Critical-path decisions — these are MASTER's, not code (the ESP gates are real)

1. **Entity + bank account + jurisdiction (ESP L1/L2)** — before any fiat money moves, an entity and
   a "whose funds" decision must exist. Without it, Phase C fiat is blocked.
2. **Fiat processor choice (ESP L5)** — Stripe Connect vs Airwallex vs Interlace. Marketplace payout
   (split to vendors) is the hard part; Stripe Connect is the default Etsy-pattern answer [VERIFY].
3. **Crypto rail (ESP M3)** — USDC on Base + Safe multisig (already in the ESP stack). Lower legal
   friction than fiat; can ship FIRST as the "crypto now, fiat when entity lands" path.
4. **Payment identity/KYC (ESP R1 + M7)** — "verification at the waist": passkey to draft, KYC at
   first value move (THRESHOLD_CROSSED). The chain already implements this ladder.

**Recommendation (my read):** ship the **crypto rail first** (Phase C-crypto) because it needs no
bank account and the chain already has the multisig/KYC ladder — then add fiat when the entity +
processor decision lands. Do **not** fake a fiat rail that writes events without moving money.

---

## 3. Phase A — server identity (first build, no legal blocker)

The browser key is good (non-extractable, signs listings) but dies on clear and can't be a durable
account. Fix = keep the did:key as the ROOT, add a server-side identity service that:

- binds a did:key to a server account (profile: handle, email, avatar, role)
- lets a fresh device **recover** the account by proving the did:key (challenge/response) or a
  passkey (WebAuthn) held server-side
- issues a signed session (short-lived, server-verifiable)
- stores `principal` per the D2 §1 types (did:key, trustLevel L0–L4, status, scope)

**Acceptance:** sign up on device A → sign in on device B (fresh browser) → same account, same
listings, same maker did.

This is M13 (Composable Accounts) + M7 (progressive KYC stub) from the ESP register.

---

## 4. Phase B — marketplace core (server catalog)

Today `store.js` holds products in **localStorage** (`epinoia_custom_products_v3`). A marketplace
needs a server-side catalog:

- `server/services/catalog.js` — products indexed by did:key + product id, with search/filter
- vendor storefront route: `/store/vendor?did=…`
- category/facet index (physical | digital | dreamball | media)
- reuse `product.html` (already renders provenance + floor + 3D)

**Acceptance:** two vendors publish; a visitor searches, filters by category, opens each vendor's
storefront, and buys without knowing the host.

---

## 5. Phase C — payments (the hard + honest part)

Split into two rails, shipped in order:

**C-crypto (unblocked now):**
- on-chain: USDC on Base, Safe multisig for the treasury (ESP M3)
- checkout mints a payment intent, buyer pays to the Safe, the chain records `SOLD` with `co_sign`
- reconcile the on-chain `PAYMENT` against the `SOLD` event (three-way: ledger/bank/chain)

**C-fiat (blocked on legal L1/L2/L5):**
- processor (Stripe Connect default [VERIFY]), split payout to vendors
- KYC/AML vendor (L6) — do NOT build from scratch (ESP "do not build" list)

**Acceptance:** a crypto sale moves USDC to the treasury Safe AND lands a verifiable `SOLD` event;
the vault's three-way balance reconciles.

---

## 6. Phase D — forge → publish → shop (the creative loop)

Mostly exists (compose.html publishes signed listings). The missing seams:
- **digital asset persistence** — imported FBX/OBJ/GLB are `blob:` URLs that die on reload (handover
  P2). Store under `/opt/esp/data/models/<cid>`, reference by CID.
- **one publish path** — composer publish == `LISTING_PUBLISHED` + product record + shop listing, no
  manual copy.
- **forge assets** — pull forge-built objects into the composer as the product's 3D spec.

**Acceptance:** create in forge → compose → publish → listing live in shop, with the 3D spec
surviving reload.

---

## 7. Phase E — delivery

- **digital**: CID-addressed download, buyer-only access (signed capability), the chain records
  `SHIPMENT_DELIVERED` (digital = instant).
- **physical**: shipping oracle / attestation, `SHIPMENT_DELIVERED` with carrier evidence.

---

## 8. Phase F — Etsy-grade (last, only after money + marketplace work)

Reviews, ratings, favorites/wishlist, vendor dashboards, discovery/feed. This is where "Etsy-like"
actually means something beyond a catalog — but it is dead weight without C (money) and B (market).

---

## 9. What I am building NEXT (concrete, this program)

1. **Phase A spine** — `server/services/identity.js` (server account bound to did:key, recoverable).
   The one thing without which nothing else composes.
2. **P0 price ingest** — unblocks spot/floor so listings can actually publish (handover P0, your cron
   command still pending).
3. **P2 model persistence** — digital assets survive reload (handover P2, needs the systemd decision).

---

## 10. Council + wishing tree input

- **Consult posted** to the triangle bus (`1793349654150`): asked percy/drxr/alethia "one thing to
  build first / one thing that kills it if done wrong." Replies fold in here.
- **Backlog alignment** (bd + wishing tree): forge UI work (`rd2`, P1–P5 forge UI) is parallel but
  separate from marketplace rails; `y0vo.8` (Duke backend / real store) is the same lane — merge,
  don't duplicate.

---

## 11. Honest risks (D8, abbreviated)

1. **Payment rails need an entity + vendor** — no code unblocks this; it is master's decision.
2. **Crypto-only first** risks a marketplace with no mainstream buyer — mitigate by shipping fiat
   the moment the entity lands.
3. **Browser-key-only identity** loses accounts on clear — Phase A is the fix, ship it before
   encouraging sign-ups.
4. **Digital asset bloat** (16MB GLBs in git) — CID-address off-box, not git (P2).

---

*This is D1 v1. It is a plan, not a commit to build all of it now. Phase A is the next executable
step; C (fiat) and the legal track are master-gated.*
