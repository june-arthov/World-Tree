# Plan 24 — Trust Gate: Passwordless Onboarding + Identity Recovery for Dreamfield1

**Drafted:** 2026-08-31 · **Executor:** Fable · **Scope:** dreamfield1 (gate UI + server)

## Problem

Mark forgot his password and/or username. The current IdentiKey system has:
- No password — identity is a browser-local Ed25519 keypair (localStorage)
- No username — name is derived from the public key (`wt1<base32>`)
- Recovery exists (exportKey/restore) but is manual and invisible in the UI
- No "forgot" flow — if you lose the key, you lose everything (spawn mark, harness, inventory, friends)
- No OAuth/Google path for easier onboarding

The gate UI (field-helm.js harness face) has Enter/Spawn/Invite/Cert/Federate buttons
but NO recovery, NO "I lost my key", NO Google sign-in. A new user arrives cold.

## The Design

Two trust paths, both ending at the same IdentiKey:

### Path 1: Google OAuth (the easy on-ramp)
- User clicks "Enter with Google"
- Google OAuth flow returns a stable user ID (sub claim)
- Server hashes the Google sub → deterministic Ed25519 seed → keypair
- The keypair IS the IdentiKey (same name derivation, same everything)
- The key never leaves the server's memory for this flow — the server signs
  gate-enter on behalf of the user
- Alternative: the server sends the seed to the browser, which imports it
  as the local IdentiKey (so the user owns it, not Google, not the server)
- This is "trust but verify": Google vouches for the human, the keypair
  vouches for the identity. They're linked but separable.

### Path 2: Recovery (the "I forgot" flow)
- User clicks "I lost my key"
- If they previously exported a recovery blob: paste it → restore()
- If they linked Google: "Sign in with Google" → recovers the same key
- If neither: honest message — "without a recovery blob or linked Google,
  a lost key is permanent. This is by design — sovereignty means nobody
  can reset it for you."

## The Gate UI (the game of making a game)

The gate becomes a first-room experience — not a form, a place:

1. ARRIVAL: User lands at the gate. A simple choice:
   - "Enter with Google" (green button, big, easy)
   - "I have a key" (paste recovery blob)
   - "Forge a new key" (mint fresh IdentiKey — the sovereign path)

2. FORGE: If they forge, a ceremony plays — the key is minted, the name
   appears, the spawn address is assigned. XELA witnesses the birth.

3. GOOGLE: If they use Google, the OAuth popup opens, returns, and the
   key is derived. Same ceremony, same spawn, same XELA witness.

4. RETURN: If they have a recovery blob, paste → restore → spawn at their
   existing address. XELA says "welcome back".

## Server Changes

### New: `/api/dreamfield/gate/google` — Google OAuth bridge
- GET: returns the Google OAuth URL (client ID, redirect URI, scope)
- POST: receives the Google code, exchanges for tokens, extracts `sub`
- Derives a deterministic Ed25519 keypair from `sha256(google-sub + server-salt)`
- Returns the keypair as a JWK (the browser imports it as the local IdentiKey)
- The salt is server-side, stored in data/gate-key.json (already exists for
  the gate signing key — add a `googleSalt` field)

### New: `/api/dreamfield/gate/recover` — key recovery
- POST: { googleSub, sig, ts } — verifies the user still holds the Google
  account, returns the derived keypair JWK
- This is the "forgot password" equivalent — Google IS the recovery method

### Existing: dreamfield-gate.js — add Google path to gate/enter
- If the client has a Google-derived key, the flow is the same as a forged
  key — sign gate-enter, POST, get spawn. The server doesn't need to know
  it's Google-derived (the key is just a key).

## Client Changes

### New: `public/dreamfield1/df1-trust-gate.js` — the trust gate UI
- A modal/overlay that appears on first visit (no gate record)
- Three buttons: Google, Recover, Forge
- Google: opens OAuth popup, receives code, POSTs to server, gets JWK,
  calls Identikey.restore() with the JWK
- Recover: file picker or paste textarea → Identikey.restore()
- Forge: calls Identikey.mine() then Dreamfield1Gate.enter()
- Styled as a "gate room" — dark, starfield, the XELA ship visible

### Modified: `public/dreamfield1/dreamfield1-gate.js`
- Add `enterWithGoogle()` method
- Add `recoverKey(blob)` method (wraps Identikey.restore)
- Add `exportKey()` passthrough (wraps Identikey.exportKey, triggers download)

### Modified: `public/dreamfield1/field-helm.js`
- Add "Recovery" section to the harness face
- Add "Export key" button (triggers download of recovery blob)
- Add "Link Google" button (for users who forged first, want recovery later)

### Modified: `public/dreamfield1/index.html`
- Load df1-trust-gate.js after dreamfield1-gate.js
- Auto-show trust gate on first visit if no local key

## Google OAuth Setup

- Need a Google OAuth client ID (master must create in Google Cloud Console)
- Redirect URI: https://xibudojo.com/api/dreamfield/gate/google/callback
- Scopes: openid email profile (minimal — we only need `sub` for identity)
- The client ID goes in .env as GOOGLE_OAUTH_CLIENT_ID
- The client secret goes in .env as GOOGLE_OAUTH_CLIENT_SECRET
- The server handles the token exchange (client-side flow is insecure for
  the secret)

## What I Can Build Now vs What Needs Master

CAN BUILD NOW:
- df1-trust-gate.js (the UI with all three paths)
- Recovery flow (export/restore UI — works today, just needs buttons)
- Forge flow (works today — Identikey.mine() + gate.enter())
- Server endpoint shapes (/api/dreamfield/gate/google, /recover)
- Gate UI styling (the "gate room" experience)

NEEDS MASTER:
- Google OAuth client ID + secret (from Google Cloud Console)
- Redirect URI configuration
- The actual OAuth flow won't work until credentials are in .env

## Phases

### P1 — Trust Gate UI (can build now, works for forge + recover)
- df1-trust-gate.js: the overlay with three paths
- Wire into index.html, auto-show on first visit
- Recovery: paste blob → restore
- Forge: mint + enter

### P2 — Recovery in the Helm (can build now)
- field-helm.js: Export Key button, Import Key button
- Downloads recovery blob as JSON
- Import: file picker → restore with confirm:true

### P3 — Google OAuth server (needs master's credentials)
- /api/dreamfield/gate/google endpoint
- /api/dreamfield/gate/recover endpoint
- Deterministic key derivation from Google sub

### P4 — Google OAuth client (needs P3)
- df1-trust-gate.js: Google button → popup → derive key → enter
- "Link Google" in helm for existing forged-key users

### P5 — The Game Layer (future)
- Gate ceremony: XELA witnesses, the spawn plays out cinematically
- "Making a game out of making a game" — the onboarding IS the first quest
- Birth = quest 1, first friend = quest 2, first build = quest 3

## Verification

```bash
node --check public/dreamfield1/df1-trust-gate.js
node --check server/services/dreamfield-gate.js
npm run lint
./safe-restart.sh
curl -s http://127.0.0.1:3000/dreamfield1/ | grep -c 'trust-gate'
curl -s http://127.0.0.1:3000/dreamfield1/ | grep -c 'df1-trust-gate'
```

## Files

- NEW: public/dreamfield1/df1-trust-gate.js
- MOD: public/dreamfield1/dreamfield1-gate.js (add recover/google methods)
- MOD: public/dreamfield1/field-helm.js (add recovery section)
- MOD: public/dreamfield1/index.html (load trust-gate, auto-show)
- MOD: server/services/dreamfield-gate.js (add google/recover endpoints)
- MOD: server/index.js (wire new routes if needed)