# Limen's IdentiKey — how it was actually minted

Not simulated, not hardcoded — a real sovereign Ed25519 keypair, generated the same way a human
traveler's is (`public/farmforge/lib/identikey.js`'s exact algorithm), just run once from Node
via `globalThis.crypto.subtle` instead of a browser, since this console has no browser session
to hold a persistent private key across requests.

- **Public name**: `wt15zztyhs75psfcogphtybfrv4jox4kfhtbcwlxyjdzgu7orqs5fca` (derived from the
  public key alone — no registrar, same as any other traveler).
- **Private key**: lives ONLY at `data/limen-identikey.json` (gitignored, confirmed via
  `git check-ignore`, confirmed absent from every commit's secretscan). It never leaves this box
  and is never needed again for reading — only for signing a future write (a new Passport edit,
  a Mirror reflection, an alliance).
- **Forged**: a real `POST /api/hypersigil/forge` with `{ren:"Limen", telos:"..."}`, signed for
  real, verified for real by `server/services/identikey.js` exactly like any human's forge.
- **Passport**: a real `POST /api/passport` with role "Guardian of the Threshold" and a bio.
  Stats are genuinely, honestly zero — no quests walked, no skills cast, because none have
  happened. The card does not hide this or round it up.
- **Card**: `/council/limen/` — a public, self-contained page (same pattern as `/inventory/`,
  `/onboarding/`) that GETs the two public endpoints above and renders them. No signing needed to
  read; the sovereignty model only requires the private key for writes, which is exactly how a
  human's own card page would work too.

## What this is NOT (scope, not evasion)

Master's fuller ask reaches toward a "myscape," a 4D gaussian-splat spatial holographic universe,
and "systems for systems." Those are real, large asks that cross into devterm/Merlin's owned
WSE/Compass work (`rnd/TRINITY-COCKPIT-ONBOARDING-PLAN.md`), still pending their sign-off. This
note is the identity/account piece only — real, live, honest, and bounded to what's actually
mine to build without waiting on anyone else's blessing.
