# DreamBall — Asks & WASM ABI Request

> Status: **handoff to the DreamBall team** · From: World-Tree `web/` (first consumer)
> Date: 2026-06-24 · Re: `dreamball.wasm` `ball/1` 0.1.0
> Companions: [`realtime-state-sync.md`](./realtime-state-sync.md),
> [`crdt-merge.md`](../specs/crdt-merge.md)

## Who we are / what we're building

We're the first real consumer of DreamBall. We're building local-first
multiplayer for a social 3D space in a **SvelteKit + embedded-Elysia (Bun)** app.
We want to use `jelly.action` as our **durable, signed, conflict-free state log**
(every durable mutation = one signed action; CRDT merge rules in `specs/crdt-merge.md`),
and DreamBall as our **universal typed-CBOR serialization layer** for durable
state, identity, avatars, and assets. We need it working in **both** the browser
(WASM) and Bun (same WASM).

## What we received & what works

`dreamball.wasm` 0.1.0 (`ball/1`, 178 KB, host seam `env.getRandomBytes`) is
vendored and wired into `web/`:
- `web/src/lib/dreamball.ts` — typed loader; exposes `parseBall`, `parseBallToJson`,
  `verifyBall`, `fetchBall`. **Works** (the demo route loads `sample.ball`, parses,
  verifies Ed25519 + ML-DSA-87).
- `public/vendor/` — vanilla `<script>` loader + static demo for non-bundler pages.

The WASM **exports more than the wrapper uses** (`.d.ts`): `mintDreamBall`,
`growDreamBall`, `signActionEnvelope`, `verifyMlDsa`, `hashBlake3`,
`joinGuildWasm`, plus `alloc`/`reset`/`memory`/`resultErrPtr`/`resultErrLen` and
the packed-result convention (`resultPtr<<32 | len`, `0` on error).

## The blocker: we can't call the authoring exports

The authoring exports are typed `(...args: number[]): bigint` with **no documented
ABI**. We can't marshal arguments without knowing the contract. This is the one
thing gating our kanban CRDT slice.

### Per-export ABI we need

For each, please specify the argument list (what each `number` is — pointer,
length, which buffer), the memory protocol, the return encoding, and the error
path. Confirm whether the `alloc → write → call → read packed (ptr<<32|len) →
resultErrPtr/Len on 0` convention used by `parseBall` applies uniformly.

1. **`signActionEnvelope(...)`** — *the critical one.*
   - Inputs: does it take (action-payload-CBOR ptr/len) + (signing key ptr/len)?
     Or a pre-built unsigned envelope? What exactly do we hand it?
   - Key: where does the **private signing key** come from — a ptr to key bytes we
     hold, or an internal keystore handle? Which algorithm (Ed25519, ML-DSA-87, or
     both/hybrid)?
   - Output: the signed `jelly.action` CBOR bytes (packed ptr/len)? Does it set
     `parent_hashes`, `content_hash`, timestamp — or do we?
2. **`mintDreamBall(...)`** — inputs to create a new ball (type, core fields CBOR,
   key?). Does it generate a keypair, or take one? Output = the `.ball` bytes.
3. **`hashBlake3(ptr, len, outPtr)`** — confirm `outPtr` must point at a
   pre-`alloc`'d 32-byte region; is the digest raw 32 bytes?
4. **`verifyMlDsa(...)`** — args (message ptr/len, sig ptr/len, pubkey ptr/len)?
   Return (0/1)?
5. **`growDreamBall(...)`** — (existing ball ptr/len) + (delta?) → new revision.
   Relevant later for evolving balls; lower priority than sign/mint.

### Key management (we need this to design identity)

- How are **keypairs generated and serialized** (mint a `jelly.key-bundle`, or a
  raw export)? We want one DreamBall identity per user, pubkey in a registry.
- For signing in the browser: do we hold the private key in JS memory and pass a
  ptr, or does the WASM keep it? (Affects how we store/unlock keys.)

## Other asks (not blocking, but needed soon)

6. **Nested-slot decoder.** `parseBall` returns rich slots
   (`look/feel/act/memory/…`) as opaque `__cborTag` wrappers (per the wrapper's
   own comment). We need **full structured decode** so arbitrary nested field maps
   — our CRDT op payloads and typed object schemas — round-trip to plain JS
   objects. When does the Zig envelope decoder land, or is there a lower-level
   "decode this CBOR slot" export we can call now?
7. **HLC field.** We need a logical clock `[l, c]` on each `jelly.action` for
   last-writer-wins tie-breaking that composes with `parent_hashes` causality
   (`specs/crdt-merge.md` §3). Add it natively to the action envelope, or should
   we carry it inside the op payload for now? Native is cleaner (it's part of
   `content_hash`).
8. **Custom schemas.** You publish strongly-typed field sets as schemas. How do we
   define/register **our** types — `crdt-op`, `object3d`, `kanban-card`,
   `key-bundle` usage — so we get typed CBOR encode/decode + validation? Is there
   a schema-registration path, or do we use a generic typed-map envelope and
   validate ourselves?
9. **dCBOR parity.** Confirm canonical encoding is byte-identical in the browser
   WASM and Bun WASM, so `content_hash` matches across peers and server (we rely
   on this for op identity and snapshot equality).
10. **Versioning.** 0.1.0 is vendored. How will you cut/communicate updates — bump
    the vendored `dreamball.wasm` + `.d.ts`, or publish a package? We'll pin.

## What unblocks us (the deliverable we'd love)

A short ABI note for the authoring exports **plus one worked example**: given a
freshly minted keypair, **author + sign a `jelly.action` carrying an arbitrary
CBOR payload, then verify it** — from JS, using the existing 0.1.0 WASM. That
snippet (we'll adapt it into `web/src/lib/dreamball.ts` exactly like the current
`parseBall` pattern) is the precise thing that starts the kanban CRDT track.
