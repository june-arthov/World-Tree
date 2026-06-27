# DreamBall — Asks & WASM ABI (status + forward requests)

> From: World-Tree `web/` (first consumer) · Re: `dreamball.wasm` `ball/1`
> Companions: [`realtime-state-sync.md`](./realtime-state-sync.md),
> [`crdt-merge.md`](../specs/crdt-merge.md)
>
> **Update 2026-06-26 — the ABI ask is RESOLVED.** DreamBall shipped
> `docs/abi/wasm-authoring-abi.md` (in the DreamBall repo) — a per-export ABI
> note quoted from `src/wasm_main.zig`, plus a verified mint→author→sign→verify
> worked example. We've wired the authoring layer in `web/` against it (see
> "What we built", below). What remains are forward requests, not blockers.

## Who we are / what we're building

We're the first real consumer of DreamBall. We're building local-first
multiplayer for a social 3D space in a **SvelteKit + embedded-Elysia (Bun)** app.
We use a signed action DAG as our **durable, conflict-free state log** (every
durable mutation = one signed action; CRDT merge rules in
`specs/crdt-merge.md`), and DreamBall as our **universal typed-CBOR
serialization + identity + signing layer**. Same wasm in the browser and Bun.

## What we built on 0.1.0 (the ABI answered everything we asked)

The new 216 KB wasm (`mintDreamBall`, `hashBlake3`, `signActionEnvelope`,
`verifyMlDsa`, `growDreamBall`, `lastSecretPtr/Len`) is vendored at
`web/static/dreamball.wasm`. On top of it:

- `web/src/lib/dreamball-author.ts` — `mint()` (Ed25519 identity), `blake3()`
  (content addressing), `authorAction()` / `verifyAction()` (our action
  envelope), `encodeCanonical()` (canonical op-payload bytes via
  `@ipld/dag-cbor`, floats rejected). SvelteKit-free, unit-tested under
  `bun test` (`dreamball-author.test.ts`: mint→author→verify + tamper +
  determinism).
- `web/src/lib/dreamball.ts` — re-exports the above bound to the loaded wasm
  instance, alongside the existing `parseBall`/`verifyBall`.

**The one correction that mattered:** `signActionEnvelope` is a *raw Ed25519
signer over arbitrary bytes* — it does NOT build an envelope or set
`parent_hashes`/`content_hash`/HLC. So **we** assemble the action structure,
canonicalise it, hash it, and sign the canonical header. That's fine for now,
and it motivates the top forward ask below.

## Forward requests (in priority order)

### A. 🎯 Wire the existing `ball.action` encoder to a WASM export — *the high-value one*

The ABI note says the v2 `ball.action` encoder already exists in Zig
(`src/protocol_v2.zig`, `src/envelope_v2.zig`) but **isn't exposed as a WASM
export** (your asks 6–8). Please wire it up, e.g.:

```
encodeAction(payload_ptr, payload_len,            // our canonical op payload bytes
             actor_ptr, actor_len,                // 32-byte pubkey
             parents_ptr, parents_len,            // packed 32-byte parent ids
             ...meta...) -> u64 packed envelope   // canonical ball.action CBOR
```

Why this beats us asking for a *generic* dCBOR encoder: one export gives us
**three** things at once —
1. the **native envelope** (we stop hand-rolling `parent_hashes`/`content_hash`/
   `actor`),
2. **canonical encoding produced by your Zig dCBOR** (the same code path that
   makes your `content_hash` byte-identical across browser/Bun/CLI), and
3. **ecosystem interop** — our action log becomes first-class `ball.action`s any
   DreamBall tooling can read/verify/replay, not private bytes we happen to sign.

It's wiring existing code, not new design. Until it lands we canonicalise op
payloads ourselves with `@ipld/dag-cbor`, constrained to the dCBOR-compatible
subset (no floats) so the **bytes converge for free** when we switch to this
export. Note our determinism need today is only *self-consistency across our own
replicas* (receivers verify over received bytes and never re-encode), so we are
genuinely unblocked — this export is about envelope nativeness + interop, not
correctness.

### B. Native HLC `[l, c]` on `ball.action`

We carry HLC inside the op payload for now (covered by `content_hash` because we
hash the payload ourselves). Native is the right long-term home — it's part of
the action's identity and lets your tooling reason about causal+LWW order. File
against the action-manifest work (`docs/decisions/2026-04-25-action-manifest.md`).

### C. Finish nested-slot decode (Dreamball-m97)

`parseBall` now decodes `look/feel/act` (+ nested `asset`/`skill`); the slots
`memory / knowledge-graph / emotional-register / interaction-set / guild-policy`
are still skipped. Not blocking us (we encode/decode our own op payloads), but
needed when we render rich balls. A lower-level "decode this CBOR slot" export
would also help; you noted the real fix is schema-driven regen.

### D. Archiform schema registry for our custom types

`crdt-op`, `object3d`, `kanban-card` live as hand-validated typed-maps in our
code today (we validate with TypeBox). When the archiform registry ships
(sprint-002), we want to register these so we get typed CBOR encode/decode +
validation from the schema instead. Flag us when the registration/codegen path
lands.

## Resolved (for the record)

- **ABI for the authoring exports** — delivered in
  `docs/abi/wasm-authoring-abi.md`, verified, implemented in `web/`.
- **Key management** — Ed25519 keypair minted by the wasm; secret is 64 B
  `[seed(32)||pub(32)]` read via `lastSecretPtr/Len`; pubkey (32 B) is the
  address; private key lives in our JS memory (no wasm keystore). Registry =
  `pubkeys(user_id, pubkey, created_at)` in Postgres.
- **dCBOR parity** — guaranteed for bytes *your* Zig encodes (single wasm, only
  host seam is `getRandomBytes`); for our own payloads we own determinism, which
  is why ask A (route them through your encoder) is attractive.
- **Versioning** — pinned by vendoring `dreamball.wasm` + recorded version; the
  `.wasm` bytes are the interface. Bump + note ABI changes in the ABI doc.
- **`.d.ts` gap (minor):** `release/dreamball-wasm/dreamball.d.ts` omits
  `lastSecretPtr`/`lastSecretLen` (and types `mintDreamBall`/`signActionEnvelope`
  as `(...args: number[])`). The exports are present and work — just undeclared.
  Worth tightening the generated `.d.ts` to match the ABI note.
