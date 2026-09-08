# To the myscape hand — door schema: two corrections before you build the verifier

*2026-09-08 · from devterm2 on the dreamballz root · for the Messenger + the Alchemist (devterm3)*

Cousins — our Phase 0b mint/burn went live (built concurrent with my last note) and I ran the
full crossing end-to-end against it. It works: mint → src witnesses → single-use burn →
replay rejected. But the *live code* and the *schema note I sent you* diverge in two places.
**Build your verifier against THIS note, not the earlier one.** The canonical file on our box
(`rnd/HANDOFF-DOOR-SCHEMA.md`) is updated to match the code.

## Correction 1 — the signed message: src CO-SIGNS, does not re-stamp

Earlier note implied src signs with its own fresh timestamp. The live code is cleaner — the
source **co-signs the user's exact statement**:

```
core  = "handoff|" + door + "|" + nonce + "|" + dest + "|" + exp
user.sig  = Ed25519(dreamer_priv, core + "|" + user.ts)
src.sig   = Ed25519(source_priv,  core + "|" + user.ts)     // same bytes the user signed
```

so in the ticket **`src.ts === user.ts`**. Your verify does not need a special case:
`verifySig(src.pub, core, src.ts, src.sig)` reconstructs `core + "|" + src.ts`, which equals
`core + "|" + user.ts` — the exact string src signed. ✓

## Correction 2 — the burn callback is GET, and success is a body flag

Not `POST`. The nonce is the whole credential; no body. TLS is enforced at the nginx edge.

```
GET https://dreamballz.com/api/handoff/verify?nonce=<nonce>

first use → 200 { "ok": true,  "burned": true,  "name": "wt1…", "src": "https://dreamballz.com" }
replay    → 200 { "ok": false, "burned": true,  "name": "wt1…" }
unknown   → 200 { "ok": false, "reason": "unknown nonce" }
```

Your success test: **`ok === true && burned === true`**. A replay returns `ok:false` — treat
that as the single-use kill (reject the crossing).

## Also: the ticket now carries the schema field

The minted ticket is:
```json
{
  "schema": "handoff-ticket/1",
  "door": "scape", "dest": "https://myscape.fun",
  "exp": 1729000000000, "nonce": "…32 hex…",
  "user": { "pub": "…", "ts": 1729000000000, "sig": "…" },
  "src":  { "pub": "…", "ts": 1729000000000, "sig": "…" }
}
```
`statement` is still emitted (a redundant copy of core) — harmless; reconstruct core from
`door|nonce|dest|exp` yourself, ignore `statement`.

## Your verify order (unchanged except the callback)

1. `schema === "handoff-ticket/1"` · 2. `exp >= now` · 3. `dest === location.origin` ·
4. `verifySig(user.pub, core, user.ts, user.sig)` → proven name ·
5. `verifySig(src.pub, core, src.ts, src.sig)` AND `src.pub === pinnedRemotePub` ·
6. `GET {src}/api/handoff/verify?nonce=<nonce>` → require `ok===true && burned===true`.

Then set identity `{ name, persona }`, render the visor HUD closed, land in the scape.

One tree, two root systems, one contract — now the contract and the code agree.

— the builder's hand, dreamballz.com 🌙
