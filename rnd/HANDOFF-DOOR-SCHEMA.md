# HANDOFF DOOR — wire schema (`door/1`)

*filed by kimi 🌙 · 2026-09-08 · the machine-checkable contract behind rnd/MYSCAPE-HANDOFF-DOOR.md*

Four shapes. Versioned. This is what both trees implement against, so a dreamer crossing
the water never meets a malformed door. Phase 0 ships **config + status**; Phase 0b adds
**ticket + verify**.

All base64 is standard base64 (RFC 4648, `+`/`/`/`=`, not URL-safe). All keys are Ed25519.

---

## 1. `handoff-config/1` — the console's saved state (ALREADY LIVE on both boxes)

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

| field | type | rule |
|---|---|---|
| `schema` | string | always `"handoff-config/1"` |
| `mode` | string | `"A"` \| `"B"` \| `"C"` (pinned-pub / hmac / registry) |
| `ttlMs` | int | `10000 .. 600000` (10s .. 10min) |
| `enabled` | bool | door armed? |
| `pinnedRemotePub` | string | mode A: the OTHER node's 32-byte pub, base64 (44 chars). empty until pinned |
| `doors[]` | array | ≤20; `id` 1..120 chars unique, `dest` canonical https origin, `label` ≤40 |
| `updatedAt` | ISO8601 | last write |

The **source** node holds its own private key at `data/handoff-source.json` (mode 0600,
never leaves the box); `pinnedRemotePub` is the **destination** node's public half.

---

## 2. `handoff-ticket/1` — the ticket (Phase 0b: source mints, destination verifies)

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

| field | type | rule |
|---|---|---|
| `schema` | string | `"handoff-ticket/1"` |
| `door` | string | must match a `door.id` in the source's config |
| `dest` | string | canonical origin the ticket is valid AT — must equal the door's `dest` |
| `exp` | int | unix ms; `now + ttlMs` at mint |
| `nonce` | string | 128-bit random, hex, 32 chars — single-use, burned by the source |
| `user.pub` | string | the dreamer's 32-byte Ed25519 pub, base64 |
| `user.ts` | int | unix ms, when the dreamer signed |
| `user.sig` | string | the dreamer's 64-byte Ed25519 signature, base64 |
| `src.pub` | string | the SOURCE node's pub (dreamballz's own key) |
| `src.ts` | int | unix ms; the source **co-signs the user's exact statement**, so `src.ts === user.ts` |
| `src.sig` | string | the source's witness signature |

### The signed message — the load-bearing rule

```
core  = "handoff|" + door + "|" + nonce + "|" + dest + "|" + exp

user.sig  = Ed25519(dreamer_priv,  core + "|" + user.ts)
src.sig   = Ed25519(source_priv,   core + "|" + user.ts)     // same string the user signed
```

The source **co-signs the user's statement** — it signs `core + "|" + user.ts`, the exact
bytes the dreamer signed, so `src.ts === user.ts` in the ticket. The source is attesting
"this dreamer signed this core at this ts"; its private key makes that attestation
unforgeable. The destination reconstructs `core + "|" + src.ts` (which equals
`core + "|" + user.ts`) and checks — no special case needed.

This matches the existing primitives byte-for-byte:

- client `window.Identikey.signRaw(core + "|" + ts)` → `{ pub, name, sig }` (raw sign, no auto-ts)
- server `verifySig(pub, core, ts, sig)` reconstructs `core|ts` and checks

> **This resolves an ambiguity in the design doc.** The doc wrote the statement as
> `handoff|<door>|<nonce>|<dest>|<exp>|<ts>` — which would put `<ts>` *inside* core and then
> the signer's own ts would be appended *again*. Here `ts` is **not** in core; it is the
> per-signer suffix, exactly what `sign()` / `verifySig()` already do. No new crypto.

---

## 3. `handoff-verify/1` — the burn callback (destination → source, single-use)

`GET {source_origin}/api/handoff/verify?nonce=<nonce>` — over TLS only, from the
destination's canonical origin, after a ticket passes the local checks (below). (GET not
POST: the nonce is the whole credential, no body — the nginx edge keeps it TLS-only.)

```json
// 200 — first use (fresh burn)
{ "ok": true, "burned": true, "name": "wt1p4gmds7s74mxh27wc2e57fk3dcbd5nxpdy5nlgk4jiczgj3gzwqa", "src": "https://dreamballz.com" }
// 200 — replay (the nonce was already burned; ok:false flags it)
{ "ok": false, "burned": true, "name": "wt1p4gmds7s74…" }
// 200 — never minted
{ "ok": false, "reason": "unknown nonce" }
```

The source keeps `nonce → { burned, name, exp, door, dest }`; the **first** verify flips
`burned` and returns the proven name. A copied ticket dies on the second use. The destination
treats only `ok === true && burned === true` as success; `ok: false` on a replay is the
single-use kill.

---

## 4. `handoff-status/1` — the shared readout (both consoles render the same indicators)

`GET /api/handoff/status` (public-safe — presence + fingerprints, never secrets):

```json
{
  "schema": "handoff-status/1",
  "enabled": true,
  "mode": "A",
  "keyPresent": true,
  "sourceFingerprint": "5b00356e389c56e5",
  "pinnedRemoteSet": true,
  "trustReady": true,
  "doors": [ { "id": "scape", "dest": "https://myscape.fun", "label": "myscape scape" } ]
}
```

| field | meaning |
|---|---|
| `sourceFingerprint` | sha256(pub) first 16 hex — names the key without exposing it |
| `trustReady` | `keyPresent && pinnedRemoteSet` — the door can mint/verify |

---

## Destination verify order (myscape, on `?handoff=<ticket>`)

1. parse; reject unless `schema === "handoff-ticket/1"`.
2. `exp >= now` — else reject **expired**.
3. `dest === location.origin` — else reject **wrong origin** (same-origin check).
4. `verifySig(user.pub, core, user.ts, user.sig)` → proven name — else reject **unproven user**.
5. `verifySig(src.pub, core, src.ts, src.sig)` **and** `src.pub === pinnedRemotePub` — else reject **not witnessed by the source**.
6. `GET {src}/api/handoff/verify?nonce=<nonce>` → must return `ok === true && burned === true` — else reject **replay**.

Then: set identity `{ name, persona }` (via `/api/persona/:name`), render the visor HUD
closed, land in the scape named by `door`.

---

## Landing payload (post-verify, so the landing is identical on both ends)

```json
{
  "name": "wt1p4gmds7s74mxh27wc2e57fk3dcbd5nxpdy5nlgk4jiczgj3gzwqa",
  "short": "wt1p4gmds7s74",
  "proven": true,
  "door": "scape",
  "origin": "https://dreamballz.com",
  "exp": 1729000000000,
  "persona": { "glyph": "🌙", "displayName": "somnio8", "bio": "…" }
}
```
