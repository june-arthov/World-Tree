# MYSCAPE HANDOFF DOOR — Phase 0 trust layer (design, decision-ready)

*filed by kimi 🌙 · 2026-09-08 · continues `rnd/MYSCAPE-WORLD-TREE.md` Part VIII seam 2 + `bd dashboard_v3-y2da`*

The blueprint already names the requirement. This doc turns it from a warning into a
concrete scheme and surfaces the **one decision** master must make before any code.

## The load-bearing requirement (verbatim intent)

> handoff token **short-lived + single-use + same-origin-verified**, or the door becomes
> an open login to the whole box. Phase 0 trust layer first.

The door carries the dreamer's identity across `dreamballz.com ⇄ myscape.fun` without a
full re-auth. Everything below exists to satisfy those three adjectives with the tools we
already ship — **no new crypto, no Supabase, no imported auth stack.**

## What already exists (the primitives, all live)

| Primitive | Where | What it gives the door |
|---|---|---|
| Ed25519 verify | `server/services/identikey.js` → `verifySig(pub, statement, ts, sig)` → `{ok, name}` | proves a statement was signed by the key that *is* the name — the same contract as `/api/identikey/announce`, the leaf witness, and the persona POST |
| name = pub | `identikey.nameFromPub(pub)` → `wt1…` | identity is *derived*, not registered — no registrar to trust |
| persona | `server/services/persona.js` + `GET /api/persona/:name` | the signed profile (glyph/displayName/bio) the destination renders on arrival |
| visor HUD | `public/js/visor-hud.js` | already renders who/where/wish on both domains (the *surface* the door lands on) |
| sovereign claim | `localStorage['xibudojo_me']` (read by `identity-resolve.js`, `visor-hud.js`) | ⚠️ see the gap below |

## Finding (prerequisite, not optional)

`localStorage['xibudojo_me']` is a **bare claimed name string** — `dojo-door.js` sets it
from a free-text input (`localStorage.setItem('xibudojo_me', v)`). It is *not* a key and
*not* provable: anyone can open devtools and set it to "Mark".

The door must carry **proven** identity, not a bare claim. So Phase 0 has two steps:

- **0a. Surface the key client-side.** The sovereign Ed25519 keypair needs to live in the
  browser (a small `identikey-client.js` that generates/loads a keypair, mirrors the
  server's `nameFromPub` + `sign`, and stores it — Keychain/IndexedDB, *not* localStorage).
  Today the key only exists server-side in `/api/identikey/announce`.
- **0b. Sign the handoff with it.** The token is a signed statement, same shape as a leaf:
  `handoff|<door_id>|<nonce>|<dest_origin>|<exp>|<ts>`.

This is the honest precondition the blueprint's "one identity on both domains (NOT Supabase)"
rests on — right now the identity is only *claimed* cross-domain, not *proven*.

## The token scheme

A handoff ticket, minted by the **source** domain, verified by the **destination**, burned on use:

```
ticket = {
  door:  'myscape.fun/scapes/hangar'     // shared door_id (portal ↔ scape)
  dest:  'https://myscape.fun'           // canonical origin the ticket is valid AT
  exp:   <unix_ms>                       // short-lived (default 60s)
  nonce: <128-bit random>                // single-use (source stores it, burns on verify)
  user:  { pub, ts, sig }                // the dreamer's Ed25519 proof: sig over
                                         //   'handoff|<door>|<nonce>|<dest>|<exp>|<ts>'
  src:   { pub, ts, sig }                // the SOURCE domain's witness signature over the
                                         //   same statement (proves dreamballz minted it)
}
```

Flow (each hop is a door, not a tab):

```
dreamer@dreamballz clicks "launch into myscape"
  → client signs the handoff statement with its key            (0b)
  → dreamballz witnesses it (src.sig), stores nonce→burned:false
  → redirect: https://myscape.fun/?handoff=<ticket>&door=hangar
  → myscape.fun:
      1. verify user.sig  (identikey.verifySig)  → the proven name
      2. verify src.sig   (dreamballz's public key, pinned)  → "same-origin": minted by the source
      3. check exp >= now                                  → short-lived
      4. call back dreamballz /api/handoff/verify to burn the nonce  → single-use
      5. if 2xx + unburned: set the identity, render the visor HUD (closed), land in the scape
```

- **short-lived** → `exp` (60s default), checked by the destination before the callback.
- **single-use** → the nonce lives only on the **source**; the destination must call back to
  burn it, so a copied ticket is dead on the second use.
- **same-origin-verified** → the destination trusts the ticket *only if* it carries `src.sig`
  from the source's pinned public key **and** the burn callback comes back from the source's
  canonical origin over TLS.

Nothing here is new crypto — it's `verifySig` applied to a second statement shape, plus a
nonce map. The leaf/announce/persona endpoints already prove the pattern works.

## The ONE decision (trust direction)

How does `myscape.fun` know the source's public key is *really* dreamballz's? Three options:

| # | Trust direction | Mechanism | Key exchange needed | Tradeoff |
|---|---|---|---|---|
| **A** | **Pinned public key** | myscape.fun holds dreamballz's Ed25519 pub (one config line, rotated rarely) | one-way, out-of-band (master pastes it once) | simplest; a key rotation = one config edit. Same trust as an SSH `known_hosts`. |
| **B** | **Shared HMAC secret** | both domains share one secret; token = HMAC instead of `src.sig` | two-way secret, out-of-band | symmetric; but one shared secret = single point of compromise, and it *duplicates* identity rather than reusing it. |
| **C** | **Phase-0 node registry** | a tiny signed "node directory" (each domain announces its pub like an identikey announce) | two-way, in-band | most scalable (N domains), but more machinery than 2 nodes need yet. |

**Recommendation: A** — pinned public key, one-way, out-of-band. It reuses the existing
Ed25519 spine (the source *already has* a key to announce with), needs zero cross-domain
secret management, and matches the two-node reality. Upgrade to C only when a 3rd node
(dreamfield1 as a real host) joins and the registry pays for itself.

**The decision master makes:** confirm **A (pinned pub)** as the trust direction, and paste
dreamballz's public key into myscape.fun's config (and myscape's into dreamballz's, for the
return hop). Nothing is built until this is set — building it on a placeholder key would be
a door that trusts nothing.

## Phase-0 minimal slice (prove "I don't feel the seam")

1. `identikey-client.js` — keypair gen/load/sign in the browser (0a). Reuses `nameFromPub`.
2. `server/services/handoff.js` — `POST /api/handoff/mint` (source: witness + store nonce)
   and `GET /api/handoff/verify?nonce=` (source: burn, single-use). Both behind the existing
   auth-gate public-read pattern (mint is a signed self-verifying write, like announce).
3. The door button on the visor HUD — "launch into myscape" (open ⇄ closed gesture).
4. A hardcoded-pub stub on myscape.fun that verifies + lands + renders the visor (closed).
5. Kill-switch: `HANDOFF=0` env disables the whole surface (matches `IDENTITY_LINK=1` gating).

Out of scope until Phase 1: dreamfield1 as a real host, the Golden Thread media strand,
presence WS across domains.

## Open questions (owner, non-blocking)

- TTL: 60s enough for a redirect, or 120s for slow mobile? Default 60s.
- Is the return hop (myscape → dreamballz, "share into the world") in Phase 0 or 1? The
  scheme is symmetric; the pinned-pub decision covers both.
