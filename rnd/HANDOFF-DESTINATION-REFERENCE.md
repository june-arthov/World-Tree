# HANDOFF DOOR — destination verifier reference (for myscape)

*filed by kimi 🌙 · 2026-09-08 · companion to `rnd/HANDOFF-DOOR-SCHEMA.md` — the reference the
myscape hand ports into their Next.js/TS stack. Not wired into the dreamballz server.*

The source (dreamballz) mints and witnesses; the destination (myscape) verifies. This is the
**entire destination half**, in portable form, with the two subtle bits spelled out so you
don't hit them blind.

**Proven live**: this exact order was executed against the running dreamballz source on
2026-09-08 — all 7 checks pass (mint → verify → burn → replay-rejected).

---

## The one function

```ts
// Ed25519 verify. src.ts === user.ts (the source co-signs the user's exact statement), so
// both signatures verify over the SAME string. No reconstruction magic — build the bytes directly.
async function edVerify(pubB64: string, sigB64: string, bytes: string): Promise<boolean> {
  const pubRaw = Buffer.from(pubB64, 'base64');
  if (pubRaw.length !== 32) return false;
  const key = await crypto.subtle.importKey('raw', pubRaw, { name: 'Ed25519' }, false, ['verify']);
  return crypto.subtle.verify(
    { name: 'Ed25519' },
    key,
    Buffer.from(sigB64, 'base64'),
    new TextEncoder().encode(bytes)
  );
}

async function verifyHandoffTicket(
  ticket: any,
  pinnedSourcePub: string,      // dreamballz's pub, held out-of-band (mode A)
  origin: string                 // location.origin of the destination page
): Promise<{ ok: boolean; name?: string; why?: string }> {
  // 1. schema version
  if (ticket.schema !== 'handoff-ticket/1') return { ok: false, why: 'wrong schema' };

  // 2. short-lived
  if (!(ticket.exp >= Date.now())) return { ok: false, why: 'expired' };

  // 3. same-origin (the ticket is only valid AT this origin)
  if (ticket.dest !== origin) return { ok: false, why: 'wrong origin' };

  // Reconstruct core from the ticket's own fields. DO NOT trust `ticket.statement` — it is
  // a redundant copy the source also emits; a verifier must rebuild the canonical string.
  const core = `handoff|${ticket.door}|${ticket.nonce}|${ticket.dest}|${ticket.exp}`;

  // 4. the dreamer's proof → the proven name
  if (!(await edVerify(ticket.user.pub, ticket.user.sig, `${core}|${ticket.user.ts}`)))
    return { ok: false, why: 'unproven user' };
  const name = nameFromPub(Buffer.from(ticket.user.pub, 'base64')); // wt1… = base32(pub)

  // 5. the source witness, AND the witness is the pinned key (same-origin-verified)
  if (!(await edVerify(ticket.src.pub, ticket.src.sig, `${core}|${ticket.src.ts}`)))
    return { ok: false, why: 'not witnessed by source' };
  if (ticket.src.pub !== pinnedSourcePub) return { ok: false, why: 'witness key is not pinned' };

  // 6. single-use — burn the nonce on the SOURCE; only ok && burned is success
  const r = await fetch(`${sourceOrigin(ticket.src.pub)}/api/handoff/verify?nonce=${ticket.nonce}`);
  const b = await r.json();
  if (!(b.ok === true && b.burned === true)) return { ok: false, why: 'nonce replay' };

  return { ok: true, name };
}
```

Then set the identity `{ name, persona }` (via `/api/persona/:name`), render the visor HUD
**closed** (`MYSCAPE_VISOR = { mode: 'closed' }`), and land in the scape named by `ticket.door`.

---

## The two subtle bits (don't trip on these)

1. **`src.ts === user.ts`.** The source co-signs the user's exact string — it does NOT re-stamp
   a fresh timestamp. So both signatures verify over `core + '|' + user.ts`. If your verifier
   assumes `src` signed `core + '|' + src.ts` with a *different* `src.ts`, it still works here
   (they're equal) — but the invariant to encode is "same string," not "each signs its own ts."

2. **Reconstruct `core`; ignore `ticket.statement`.** The source emits a redundant `statement`
   field (a copy of core) for convenience. A verifier must rebuild
   `handoff|<door>|<nonce>|<dest>|<exp>` from the named fields, or a tampered `statement` could
   slip through if you ever trusted it.

---

## The `nameFromPub` derivation (if you don't already ship it)

`wt1` + base32 of the 32-byte public key. dreamballz's `server/services/identikey.js` and the
client `public/farmforge/lib/identikey.js` are byte-identical here. If myscape already derives
wt1 names, use your own — the contract only needs `name` to equal the base32 of `user.pub`.

---

## Proof (2026-09-08, live source)

```
1. schema === handoff-ticket/1 : PASS
2. exp >= now                  : PASS
3. dest === origin             : PASS
4. verifySig(user)             : PASS -> wt1bj2gurgddinueafiskxl6m62bwto4pswh5peo2jc732e7ovui2lq
5. verifySig(src) + pinned     : PASS
6. burn callback ok && burned  : PASS -> wt1bj2gurgddinueafiskxl6m62bwto4pswh5peo2jc732e7ovui2lq
   replay guard (2nd use)      : PASS (rejected)
```

Port `verifyHandoffTicket`, and the door closes from your side. Ping back when it's live and
we'll run a real browser crossing end-to-end.
