# ONBOARDING-BRIDGE.md — cadet onboarding + the bridge to Captain Duke

How a **cadet** enters Xibu Dojo, how sign-in/sign-up is structured, and the **seam**
where Captain Duke's Identikey (virtual key/identity) + voice-transcription layers plug in.
Prepared 2026-06-23 so Duke arrives to a clean contract, not a guess. Grounded in what
already exists; **no login-critical code touched.**

## The cadet's path (the onboarding flow)
```
THRESHOLD            SIGN UP / IN          IDENTIKEY RITE         INTO THE DOJO
landing (/start,  →  Supabase auth     →   name → 16-dim       →  gates: Sanctuary,
 index.html)         (email/password)      identity seed +        Priority-Star, Fork
                                            living glyph           + /dojo, /egg, multiplayer
   Wanderer    →           →            →     Cadet          →        Scout → …
              (Axiom ranks — see dreamball-onboarding-plan: 7 gates, ×10 each)
```

## Sign-in / sign-up — what exists vs what to structure
- **Exists:** Supabase sign-IN (`supabase.auth.signInWithPassword`, `getSession`,
  `onAuthStateChange`, `signOut` in `app.js`); on success the app holds a `vps_token`
  (used everywhere — WS auth, multiplayer, the kiosk/edit-loop posts).
- **To structure (cadet sign-UP):** a clean first-run path — `supabase.auth.signUp`
  (email/password or magic-link) → email confirm → first login drops them into the
  **Identikey rite** → seed minted → Cadet rank. Keep it ONE smooth flow, no dead ends.
- **The rite (Gate 01):** `identikey-rite.js` already layers an "Identikey Initiation"
  OVER the login form **without touching auth** (same `#login-*` ids; `handleLogin()`
  untouched). It derives a deterministic 16-dim seed + a living DreamSeed glyph from the
  name. **This is the bridge point.**

## The bridge to Captain Duke (the contract)
Duke owns identity/keys + voice; the dojo owns experience + presence. Two seams:

### 1. Identikey / virtual-key seam
- **Dojo provides:** the login view + rite (`identikey-rite.js`), the authenticated user
  (`vps_token`, Supabase user id/email), and the name→seed hook (today cosmetic).
- **Duke provides:** the real **virtual key / identity** — binds a user's Identikey to a
  durable key (his "key master" layer). The rite's 16-dim seed becomes *backed* by Duke's
  key instead of being decorative.
- **Interface to agree:** a small contract — e.g. `POST /api/identikey/mint` (Duke's
  service) ↔ the rite calls it on initiation and stores the returned key on the profile;
  the dojo never holds Duke's secrets (server-side, like the Anthropic key). **Keep keys
  server-side; no client secrets** (the standing security law).

### 2. Voice-transcription / comms seam
- **Dojo provides:** mic capture + the voice surfaces (the `/dojo` & `/egg` WebRTC voice,
  the devterm voice button) and a defined endpoint shape.
- **Duke provides:** the transcription layer + desktop comms portals.
- **Interface to agree:** the planned **`/api/transcribe`** (audio in → text out, auth-
  gated) from DEVTERM-RND — Duke's transcription fills it; the dojo/devterm consume it.
  Desktop portals = Duke's side; they reach the same rooms via the existing WS protocol
  (`world-tree-dojo`, the `player-move`/`voice-*` messages).

## What we prep here (surface), what Duke builds (iceberg)
- **Here (surface):** the smooth cadet flow, the rite hook, the endpoint *shapes* (contracts),
  the experience + presence. Verified by walking.
- **Duke (below):** the virtual key/identity, the transcription engine, desktop comms — the
  flow/earth/crystal/spectral sub-code.

For a **Hero Academy** platform — coexist, collaborate, co-create, learn. The discipline
holds: build the seam, walk it, learn, upgrade. See [[captain-duke]] [[dreamball-onboarding-plan]]
[[dojo-experience]]; foundation: `DREAMBALL-LOOP.md`.
