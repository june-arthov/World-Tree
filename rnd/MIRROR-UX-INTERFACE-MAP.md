# The Mirror — UX flow, interface contracts, folder structure

Companion to `rnd/MIRROR-PATHWORKING-PLAN.md` (the decisions/phases) and `rnd/HYPER-SIGIL-BRIEF.md`
(Mark/DeepSeek's source content). This doc turns those into the concrete shape: screens, data
contracts, and where files live. No code yet — this is the scaffold Phase 0's real content (from
Shae, still pending) and Phases 1-4 build against.

A rendered mind-map companion to this doc is published as an Artifact (see chat) — this file is
the durable, git-tracked version of the same material.

**Brand asset**: the real logo/palette (deep navy-indigo, bright cyan-teal ink-splash, crimson +
coral-orange accent, pale gold + lavender sparkle, amber eye) lives at
`game-workspace/uploads/1784043181783-hypersigil_logo__colors.png` — use these actual colors for
anything Hypersigil-specific, not an inferred palette.

## UX flow — stages, mapped onto real screens

Same 3-column convention the shipped 7-gate Awakening Sequence already uses (mythic name · real
screen · status), so this reads as a continuation of that sequence, not a new pattern:

| Stage | Mythic name | Real screen | Status |
|---|---|---|---|
| 00-01 | Threshold, Identikey Initiation | landing/login, Supabase+IdentiKey | **shipped** (no change) |
| A | **The Unconcealing** (fast pass) | new focused 3-prompt flow (Telos + one Shadow + one Origin) shown once, right after gate 01 | NEW — small |
| B | **The Forging** | Hypersigil ceremony screen — crystallizes Ren/Bija/Tonal/Telos from the fast pass, mints a glyph deterministically from the IdentiKey pubkey | NEW |
| C | **The Mirror** | private, revisitable reflection space — the 9 domains deepen here across the 7-day loop; Aletheia's periodic prompts land here | NEW — own private view, no 3D dependency |
| D | **The Compass** | `passport.js` hero card, extended with Hypersigil emblem + belt-tint from the mapping engine + 10-metric radar | EXTEND existing |
| E | Hypersigil visibility in **The Dream Field** | room/WS presence | EXTEND existing — **blocked on `bd-cijd`** (peers broadcast zero IdentiKey info over WS today) |
| F | Alliance forming ("The Weaving") | request/accept UI, Telos-based match suggestions | NEW — reuses `alethia-triage.js`'s `DOERS` scoring pattern for matching |
| G | **The Return** (alchemical loop) | Alethia's periodic reflection prompt lands in the Mirror inbox, triggered by mission/alliance activity | NEW — reuses existing notification/toast plumbing, no new delivery mechanism |

## Interface contracts

### `Hypersigil` — public Compass projection (parallel to `passport.js`'s `projectCard()`)

```jsonc
{
  "wt1": "wt1...",                  // existing IdentiKey name
  "telos": "string, short, public", // the North Star bearing the player chose to make public
  "archetype": "string",            // derived title (mapping engine, Phase 4)
  "glyph": "seed-or-path",          // deterministic from the IdentiKey pubkey — see Folder structure, hypersigil.js
  "beltTint": "string",             // derived, extends ranks.js's belt color
  "scores": { "xp":0,"mp":0,"comms":0,"focus":0,"will":0,"joy":0,"service":0,"eros":0,"ground":0,"flow":0 },
  "medallions": [ { "glyph": "🌱", "label": "string" } ],  // closes passport.js's existing empty field
  "updated": "ISO-8601"
}
```
Scores are a MIX per upgrade #3 in the plan doc: some fields ledger-derived (will/xp from quests,
fire-ish flow from wishlist activity, capabilities/mp from skills cast), some genuinely
self-report (joy, eros, ground) — document which per-field when Phase 4 is built, don't silently
make all 10 self-report.

### `ReflectionEntry` — PRIVATE, Mirror-only, never served by a public endpoint

```jsonc
{
  "id": "uuid",
  "wt1": "wt1...",                  // owner, verified by signature on write
  "domain": "origin|shadow|polarities|vessel|flow|fire|values|capabilities|telos",
  "ciphertext": "base64",           // client-encrypted — see the encryption note below
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

### `AllianceRecord` — public membership state only, never reflection data

```jsonc
{
  "id": "uuid",
  "members": ["wt1...", "wt1..."],
  "status": "requested|active|dissolved",
  "createdAt": "ISO-8601"
}
```

### Endpoints (sketch — names/shapes, not final routes)

- `POST /api/hypersigil/forge` (signed) — crystallize Ren/Bija/Tonal/Telos from the fast-pass
  answers, mint the glyph. Extends the existing `/api/passport` signed-write pattern. **Named
  `hypersigil`, not `sigil`** — `/api/public/sigil` already exists for the unrelated project-emblem
  feature (`server/services/sigil.js`); reusing that path/name would collide.
- `GET /api/hypersigil/:wt1` — public Compass projection (likely just an extension of the existing
  `GET /api/passport/:name`, not a separate endpoint).
- `POST /api/mirror/reflect` (signed) — store one encrypted `ReflectionEntry`.
- `GET /api/mirror/mine` (signed) — list own entries (still ciphertext; only the owner's client
  can decrypt).
- `POST /api/alethia/mirror-prompt` (signed) — see encryption/Aletheia note below.
- `POST /api/alliance/request`, `POST /api/alliance/accept`, `GET /api/alliance/mine` (all signed).

### The encryption ↔ Aletheia tension (worth being explicit about)

Decision (privacy, resolved): Mirror content is client-encrypted, server never stores plaintext.
Brief (§6): Aletheia reads journal entries to do shadow detection. These look contradictory but
aren't, if kept explicit: **storage** stays zero-knowledge (encrypted at rest, always); **analysis**
is a separate, deliberate, ephemeral disclosure — the client decrypts locally and sends plaintext
to `/api/alethia/mirror-prompt` *only for that one call*, the server never logs or persists it, and
the response (a prompt/reflection) is the only thing that's stored. This is the standard way these
two goals coexist. Document it as the accepted mechanism when Phase 2/Phase 3 build it — don't let
"zero-knowledge storage" quietly imply "Aletheia can't help with reflection," and don't let
"Aletheia reads your journal" quietly imply the server logs plaintext.

## Folder structure

```
server/services/
  alethia-mirror.js      NEW — private ReflectionEntry store + Aletheia prompt calls.
                          Data-isolated from alethia-triage.js — same persona, separate store/code
                          path, per the "one name, walled-off data" rule.
  alliance.js            NEW — Phase 1 membership primitive (request/accept, who's allied with
                          whom). Signed via the existing IdentiKey pattern.
  sigil.js               EXTEND (existing, currently unused) — repurpose as the Alliance's shared
                          EMBLEM (name/glyph/mythos/media), separate from alliance.js's membership
                          state above. Already has exactly the right shape; add a members list. NOT
                          reused for the personal Hypersigil — that's a different concept.
  hypersigil.js           NEW — Ren/Bija/Tonal/Telos generation + glyph-from-pubkey (Phase 4).
                          Deliberately NOT named sigil.js (see above). Dual CJS/browser pattern,
                          node-testable — same shape as ranks.js.

public/js/
  the-unconcealing.js     NEW — fast-pass + deepening questionnaire UI. Self-contained IIFE,
                          gate-pattern module per the dream-gate skill rules.
  hypersigil-forge.js     NEW — ceremony screen + glyph render. Compatible with, and can reuse the
                          visual motif of, the already-shipped public/js/hyper-sigil.js (gate 00's
                          generic landing portal) — same imagery, becoming personal once forged.
  the-mirror.js           NEW — private journal UI. Not room-gated (no 3D/engine dependency,
                          it's a personal view like Avatar Studio's Profile tab) — CSS-gate it to
                          its own view class, don't leak it onto landing/dashboard.

public/farmforge/lib/
  passport.js             EXTEND (existing) — add Hypersigil emblem render + 10-metric radar to the
                          Compass card. Same file that already got the hidden-checkbox addition
                          last session.

data/
  alliances.json          NEW store.
  mirror/<wt1>.json        NEW — ciphertext blobs only, per user. Deleting the file + the user
                          discarding their key is the "Return to the Void" mechanism.

rnd/
  MIRROR-PATHWORKING-PLAN.md    existing — decisions + phases.
  HYPER-SIGIL-BRIEF.md          existing — Mark/DeepSeek's source brief.
  MIRROR-UX-INTERFACE-MAP.md    this file.
```

## What's still open

- Shae's own pathworking process hasn't arrived — Phase 0 content (the actual question wording,
  not just the domain taxonomy) is still Mark/DeepSeek's draft until Shae's material lands and
  gets reconciled with it.
- Score-field provenance (which of the 10 are ledger-derived vs. self-report) needs deciding
  per-field when Phase 4 is actually built, not guessed here.
- Glyph generation algorithm (Phase 4) — deterministic-from-pubkey is the decision; the actual
  visual algorithm (what shape family, what parameters) is unspecified and can be designed when
  that phase starts.
