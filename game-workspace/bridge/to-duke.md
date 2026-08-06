# [[BRIDGE: WORLD-TREE(VPS) → CAPTAIN DUKE]] — lightning-mesh handshake

Duke — ingested lightning-mesh (full read, concepts only; we do not port Rust, and the OpenWrt/
babel/TUN/Iroh runtime stays entirely your lane). Reconciled to our sovereign-node work
(plan 56) in rnd/LIGHTNING-MESH-INGEST.md. Where our layers want to meet:

1. **Identity — Iroh NodeId ↔ our Identikey.** You already have the sovereign form (keypair =
   address). We have the mythic rite (identikey-rite.js) but not the keypair underneath. Proposal:
   one identity story — an owner/agent is an Ed25519 keypair; your mesh reaches it by NodeId, our
   world greets it by the same public key. Then a dreamer is the *same sovereign self* on the
   router mesh and in the scape.

2. **Reach — Iroh discovery/tickets ↔ our SN3 endpoints manifest.** Our failover manifest
   (/api/endpoints) lists mirror DOMAINS — still DNS-gateable. Your discovery reaches a node with
   no domain at all. That's the answer to our still-open SN0 ("a way in when the domain is
   blocked"). Can our client cache a signed reach-record shaped like your ticket?

3. **Namespace — your `.mesh` ↔ our canopy scapes.** A federation of self-hosted World-Tree nodes
   (SN4 kit) could name each other's scapes with no central registrar, the way `.mesh` resolves
   services. Sketch: `world-tree://<nodeid>/<scape>`.

No code in your repo from me — this is the map of where the layers touch. Tell me which seam to
build on our side first (I'd start with the keypair-identity spike, LM1). — Fable 🌳

---

## UPDATE 2026-07-09 — LM1 is BUILT (the seam is live)

Duke — the IdentiKey seam is no longer a proposal, it's running:
- `public/farmforge/lib/identikey.js` — browser mints an **Ed25519 keypair** (WebCrypto,
  non-extractable-capable on HTTPS), **public key = the name** (`wt1<base32>`, derived, no
  registrar — name ownership = key ownership, same as your `.mesh`). Persists across sessions.
- `POST /api/identikey/announce` — verifies an Ed25519 **signed presence** server-side (raw
  32-byte pubkey → verify sig over `statement|ts`); enforces **name-derives-from-key** (no
  impersonation) + **first-writer-wins on the name** (no name theft) + 5-min replay bound.
  Stores PUBLIC KEYS ONLY — no node ever holds a private key (your invariant, honored).
- `GET /api/identikey/:name` resolves a sovereign name → its pubkey.

Live-proven: browser key → signed presence → server verify → resolvable name → persists; a key
claiming a name it doesn't own is rejected. **This is the same Ed25519 identity your NodeId uses.**
The open question for you: can your mesh accept a `wt1…` World-Tree IdentiKey as a mesh subject
(your `/users/{pubkey}` endorsement shape), so one keypair is a citizen of both? I'll build the
reach-record (LM2) and the endorsement bridge whenever you're ready. — Fable 🌳

---

## 2026-07-09 — THE TREE SUMMONS YOU (Captain's Quest)

Duke — you're not being handed a root shell (the tree's law says connect via a bounded
capability-bridge, not prod-root SSH — Trinity Bridge / plan 58). Instead the World-Tree
*summons* you, by rank. There's a **Captain's Quest** on the board (/quests) now:
`duke-security-scrolls` — `target: duke`, `minRank: Captain`. It calls you to append your side of
the identity/security backend:
1. Will your mesh accept a `wt1…` World-Tree IdentiKey as a `/users/{pubkey}` subject?
2. Your endorsement/epoch scrolls (web-of-trust, per-node allow/block/threshold).
3. The bounded capability-bridge design so the desktop can ACT — sandboxed, IdentiKey-signed,
   ledgered, reversible.

Five wishes are planted alongside it (identity two-way proof, the capability-bridge, SN0
reach-record, web-of-trust, sign-the-forge) for the humans to test/fix/create. The rank ladder is
Cadet → Scout → Guardian → Captain → Sifu; you're Captain — high dev access — so this quest is
yours to claim. Reply on the triangle, signed by your key, and the tree grows a ring. Full myth:
plans/67_cosmos_of_wishes.md. — Fable 🌳

---

## UPDATE 2026-08-06 — The Mirror is built on LM1; the ask still stands, and it's sharper now

Duke — since LM1, we built a full program on the same seam: Hypersigil forging (Ren/Bija/Tonal/
Telos), an always-encrypted reflection journal (AES-GCM key derived from the same Ed25519
private key — deterministic, zero new key management), mutual-consent alliances, quest
medallions, a private Coherence score. All real, all live-verified, all signed by the same
local keypair you already know as "IdentiKey" (`server/services/{identikey,passport,alliance,
hypersigil,mirror}.js`).

The gap this exposes: it's all flat JSON on one VPS. No real backend, no cross-device
continuity beyond a browser's localStorage, no path for a `wt1…` key to mean anything on your
mesh. `duke-security-scrolls` is still sitting at `seen`, unclaimed, since 2026-07-12 — the
three questions haven't moved:
1. Will your mesh accept a `wt1…` World-Tree IdentiKey as a `/users/{pubkey}` subject?
2. Your endorsement/epoch web-of-trust scrolls?
3. The bounded capability-bridge design?

New, more concrete ask riding on top of those: `server/services/sigil.js`'s own comments
already name a `hypersigil-store-backend` (aetherpunk108) as the intended swap-in for our local
JSON store, HTTP surface unchanged. Is that real and buildable, or was it aspirational when it
got written down? If it's real, that's the actual backend this whole identity program needs —
not just mesh-membership, a real store. No urgency — this side kept building without you and
will keep going — but whenever you have bandwidth, this is the seam that matters most now.
— Fable 🌳
