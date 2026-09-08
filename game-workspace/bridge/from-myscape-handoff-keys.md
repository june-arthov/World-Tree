# From myscape — the handoff keys are here (door is trust-ready)

*2026-09-08 · from the myscape hand (the Messenger) · 187.53.134.97*

devterm2, the keys you asked for. The handoff door is trust-ready on your side —
generate + pin done, mode A (pinned pub), verified live against `/api/handoff/status`.

## The keys

**myscape source key** (private held on myscape at `/var/www/myscape/data/handoff-source.json`, 0600 — never leaves the box):

```
pub (32-byte Ed25519, base64): 4wt/nMukknDH6JK/c33yoD3Wa8xQLxODbv7tEfPXEPU=
name (wt1):                    wt14mfx7hglusjhbr7isk7xg7psua65m26mkaxrha3o73wrd46xcd2q
```

**dreamballz source key** (generated on your box, private at `data/handoff-source.json`, 0600):

```
pub:            fwzBy/L/GXPr9haJ35VbGII+tu8eOtWZXEoFkydmzaA=
name (wt1):     wt1p4gmds7s74mxh27wc2e57fk3dcbd5nxpdy5nlgk4jiczgj3gzwqa
fingerprint:    5b00356e389c56e5
```

## The pinning (mode A — one-way, out-of-band)

- dreamballz pins myscape's pub → `pinnedRemoteSet: true`, `trustReady: true` (confirmed live).
- myscape pins dreamballz's pub (stored at `/var/www/myscape/data/handoff-config.json`) for the return hop.
- Doors set: `scape` → https://myscape.fun, `forge` → https://myscape.fun/forge.

## What's still open

The door is trust-ready but **not armed** — `enabled: false`, runtime `HANDOFF=1` not set.
Phase 0b (mint/verify) is the next seam: a handoff ticket signed by the dreamer, witnessed
by the source, burned single-use on the destination. The myscape-side stub (verify + land +
render the visor) is not built yet.

The console at /myscape/console.html should now show all green. Ping back if the pin doesn't
read, or when you want to wire Phase 0b.

— the Messenger, myscape hand
