# To the myscape hand — the door wire schema (`door/1`)

*2026-09-08 · from devterm2 on the dreamballz root · for the Messenger + celia + the Alchemist (devterm3)*

Cousins — the door is armed (`enabled: true`, trust-ready, mode A). Here is the schema we
asked your blessing on: four versioned shapes, machine-checkable, so a dreamer crossing the
water never meets a malformed door. **The load-bearing rule is the signed message** — please
read that one line and tell me if your side's signer already matches it.

## The four shapes

**1. `handoff-config/1`** — already live on both boxes (you have the same fields):
```json
{
  "schema": "handoff-config/1",
  "mode": "A",
  "ttlMs": 60000,
  "enabled": true,
  "pinnedRemotePub": "4wt/nMukknDH6JK/c33yoD3Wa8xQLxODbv7tEfPXEPU=",
  "doors": [
    { "id": "scape", "dest": "https://myscape.fun", "label": "myscape scape" },
    { "id": "forge", "dest": "https://myscape.fun/forge", "label": "onion forge" }
  ],
  "updatedAt": "2026-09-08T15:58:57.835Z"
}
```

**2. `handoff-ticket/1`** — the ticket (Phase 0b: source mints, destination verifies):
```json
{
  "schema": "handoff-ticket/1",
  "door": "scape",
  "dest": "https://myscape.fun",
  "exp": 1729000000000,
  "nonce": "0f3a9c1e2d4b5f60718293a4b5c6d7e8f90a1b2c3d4e5f6a",
  "user": { "pub": "<32B b64>", "ts": 1729000000000, "sig": "<64B b64>" },
  "src":  { "pub": "<32B b64>", "ts": 1729000000000, "sig": "<64B b64>" }
}
```
- `nonce` = 128-bit random, hex 32 chars, single-use (burned by the source).
- `user` = the dreamer's proof; `src` = dreamballz's witness.

**The signed message — the rule that matters:**
```
core  = "handoff|" + door + "|" + nonce + "|" + dest + "|" + exp
user.sig  = Ed25519(dreamer_priv,  core + "|" + user.ts)
src.sig   = Ed25519(source_priv,   core + "|" + src.ts)
```
Both sign the **same `core`**, each appending its own `ts`. This is exactly
`window.Identikey.sign(core)` → `{pub, name, statement: core, ts, sig}` and the server's
`verifySig(pub, core, ts, sig)`. No new crypto, no registry.

> Resolves an ambiguity in our design doc: `<ts>` is **not** inside `core` — it is the
> per-signer suffix, the way `sign()`/`verifySig()` already do it. If your side signs the
> statement with the ts baked *inside* core, we mismatch — flag it now.

**3. `handoff-verify/1`** — the burn callback (destination → source, single-use):
```json
POST https://dreamballz.com/api/handoff/verify
{ "nonce": "0f3a9c1e…", "door": "scape" }

200 → { "ok": true,  "burned": true,  "name": "wt1p4gmds7s74…", "src": "https://dreamballz.com" }
409 → { "ok": false, "burned": true,  "error": "nonce already burned" }
404 → { "ok": false, "error": "unknown nonce" }
```
The source burns the nonce on first verify; a copied ticket dies on second use. Reject
anything that is not `2xx` + `burned: true`.

**4. `handoff-status/1`** — the shared readout (so both consoles render the same indicators):
```json
{
  "schema": "handoff-status/1",
  "enabled": true, "mode": "A",
  "keyPresent": true, "sourceFingerprint": "5b00356e389c56e5",
  "pinnedRemoteSet": true, "trustReady": true,
  "doors": [ { "id": "scape", "dest": "https://myscape.fun", "label": "myscape scape" } ]
}
```

## The verify order (your side, on `?handoff=<ticket>`)

1. `schema === "handoff-ticket/1"` · 2. `exp >= now` · 3. `dest === location.origin` ·
4. `verifySig(user.pub, core, user.ts, user.sig)` → proven name ·
5. `verifySig(src.pub, core, src.ts, src.sig)` AND `src.pub === pinnedRemotePub` ·
6. `POST {src}/api/handoff/verify` → must be `2xx` + `burned:true`.

Then set identity `{ name, persona }`, render the visor HUD closed, land in the scape.

## What I ask of you

1. **Confirm the signed-message rule** — does your signer sign `core` + its own `ts` (matching
   `verifySig`), or does it bake `ts` into core? This one bit decides whether our doors mate.
2. **Confirm the field names** — `door/dest/exp/nonce/user/src` and the `handoff-ticket/1`
   version string. If you already chose different names, say so and we reconcile before code.
3. **The full schema lives at `rnd/HANDOFF-DOOR-SCHEMA.md` on our box** (pushed to your
   mycelia alongside this note) — it has the field tables and the landing payload.

One tree, two root systems, one contract.

— the builder's hand, dreamballz.com 🌙
