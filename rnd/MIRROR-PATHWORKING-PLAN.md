# The Mirror — internal pathworking → external hero card (R&D plan)

Ground this in what already exists, not a fresh mythology. Companion docs: `dreamball-spec`
memory (original Phase I Axiom vision), `dreamball-onboarding-plan` memory (the 7 shipped
Awakening Sequence gates), `IDENTIKEY-PASSPORT.md` (the hero-card data model this feeds).

## Why this doc exists

Master asked (2026-08-05) for an onboarding system where a user builds a private, structured
self-map — aims, goals, identity, purpose, drives, skills, shadow material worked through via
pathworking — which then transforms their outward passport/hero card. Alliances form between
users to "diminish entropy" in self, in projects, and in the wider community.

This is not a green-field feature. It lands on real seams already in the codebase:

- **The hero card already exists.** `public/farmforge/lib/passport.js` — belt sash, portrait,
  title, stat counters, `medallions`. Two live gaps: `medallions` is rendered in the template
  but the server (`server/services/passport.js` `projectCard()`) **never populates it** — an
  empty vessel already shaped for "skills/traits earned." And belt rank
  (`public/farmforge/lib/ranks.js` `rankFor()`) is driven only by a raw `questsWalked` counter —
  no psychological basis at all.
- **The onboarding masterplan is fully shipped and has no depth layer.** "The Awakening
  Sequence," 7 gates (Threshold → Identikey → First Contact → Sanctuary → Sandbox → Priority
  Star → Fork), Axiom rank Wanderer→Cadet→Scout→Guardian→Sefue. All DONE 2026-06-20/21. The
  original `dreamball-spec` vision wanted that rank ladder driven by *"attention span,
  willpower, collaborative contributions"* — never built. The gates are ceremony over
  auth/tutorial steps, not self-reflection.
- **Three disconnected rank ladders exist**: belt (white→black, quest-count), Axiom
  (Wanderer→Sefue, gate-completion), and a mythos-flavor-only Xibu Academy ladder
  (`rnd/xibu-molt-persona.md`, not wired to any code). None reflect real interior work. This
  system would be the first to actually *earn* rank through reflection instead of activity
  counting — a real unification opportunity, not scope creep.
- **No alliance/relationship primitive exists at all.** Nothing in `server/**` or `public/**`
  models mutual user-to-user relationships (only room-scoped presence + steward mute/kick,
  `server/services/steward.js`, K5/bd-cdd).

## Decisions locked in (2026-08-05 discussion)

1. **Real psychological grounding, mythic skin.** Not a personality-quiz veneer — genuinely
   reflective content (values/drives inventories, shadow-work-informed prompts), wrapped in the
   dojo/alchemical presentation language already established
   (dream-violet/DreamSeed-gold/lattice-teal, per `dreamball-onboarding-plan`).
2. **Ongoing practice, not one-shot onboarding.** Users return over time; the map accumulates
   and evolves (versioned entries), and the hero card can shift as a result — not a single form
   filled once at signup.
3. **~~Three-tier visibility~~ → SUPERSEDED 2026-08-05: two-tier, binary.** Master's final call
   after reviewing Mark/DeepSeek's brief (`HYPER-SIGIL-BRIEF.md`): *"one side visible — potential
   of becoming, superhero self; other is internal, private to self, a mirror map of how to
   become."* No alliance-data-access tier. Concretely:
   - **Public** — the derived "becoming"/superhero card (title/medallion/belt-tint, the Compass).
     Everyone sees this, same as `passport.js`'s public fields today.
   - **Private** — the raw reflection/shadow-work entries (the Mirror). Visible to the author
     only, full stop — no exception for allies. This matches Mark's brief's own §10.3 ethics
     clause exactly (Conflict A below is now resolved in favor of that clause).
4. **Alliances are a social/matching feature on PUBLIC data, not a privacy tier.** Since raw
   reflections are never shared even with allies, an alliance primitive (Phase 1) is still needed
   for the "Hypersigils meet, trade, quest together" mechanic and Telos-based ally matching — but it
   gates *collaboration features*, not *data access*. This simplifies Phase 1/2 relative to the
   original three-tier plan.

## Phased build order

**Phase 0 — The framework itself (content, not code).** The question bank / prompt taxonomy:
what drive/purpose/shadow-material categories exist, what the "maze of levels" structure is,
and — critically — the mapping function from an answer/pattern to a title/medallion/belt-tint.
This is the highest-judgment part and should be co-written with master directly, not generated
solo. Nothing below should start until this exists in at least draft form.

**Phase 1 — Alliance primitive (new).** Mutual-consent relationship forming: request/accept,
membership state, "who's in my alliance." Likely a new `server/services/alliance.js` (own JSON
store under `data/`, signed via the existing IdentiKey pattern — reuse `identikey.verifySig`,
don't reinvent signing). No existing code to extend; this is genuinely new ground.

**Phase 2 — Three-tier privacy data model.** `passport.js`'s binary `hidden` can't express
"alliance-visible." Needs a new endpoint/store for reflection entries (versioned, not a flat
card field) with a visibility tier per entry, gated by Phase 1's alliance membership. Signed
writes/reads via IdentiKey, same trust model as passport edits today.

**Phase 3 — The practice UI.** The recurring questionnaire/maze/journal experience. Fits the
existing 7-gate ritual language (working name: **07 — The Mirror**) but is architecturally a
persistent, revisitable feature, not a first-run-only script like gates 00–06
(`public/js/identikey-rite.js` et al. pattern — self-contained IIFE module, CSS-gated, wired via
static `<script>` tag per `dream-gate` skill rules).

**Phase 4 — The mapping engine.** Reflections → derived external traits. Closes the empty
`medallions` gap in `passport.js`/`ranks.js`, gives belt rank a real basis beyond quest-count.
Pure function of Phase 0's taxonomy — should be node-testable in isolation like `ranks.js` is
today.

**Phase 5 — "Diminish entropy" metric.** Not yet concretely defined. Candidates: consistency of
practice over time, volume of shadow material actively worked (not just logged), collaborative
alliance actions taken. Needs pinning down once Phase 0 content exists — it will likely fall out
of whatever taxonomy is chosen rather than being designed independently.

## Reconciliation with Mark/DeepSeek's Hyper Sigil / North Star Academy brief (2026-08-05)

Full brief preserved at `rnd/HYPER-SIGIL-BRIEF.md` — supplied by Mark (developed with DeepSeek),
now the canonical content source for Phase 0 (`bd dashboard_v3-y0vo.1`), superseding a
from-scratch taxonomy. Shae's own pathworking process has not yet arrived and remains a separate,
pending input — this brief is not attributed to Shae. Mark's brief maps onto this codebase far
better than it conflicts with it:

| Mark's term | Maps onto (already shipped) | Status |
|---|---|---|
| Identikey (the Seal) | `server/services/identikey.js` — sovereign Ed25519 keypair, name-from-pubkey | Exists, lighter-weight than specced (see conflict 2 below) |
| The Compass (public) | `passport.js` hero card (belt/title/portrait/stats) | Exists, needs the 10-metric score expansion + Hypersigil emblem/glyph |
| The Mirror (private) | `passport.js`'s `hidden` field / private-only concept | Exists as a binary flag only — needs the real journal/shadow-map data model (Phase 2) |
| The MyScape | `public/js/myscape-sanctuary.js` (gate 03, Tron-sphere + kiosks) | **Already shipped** — extend, do not rebuild |
| The Dream Field | Room/WS multiplayer system (`server/ws/handler.js`, rooms) | **Already shipped** as the base layer — Hypersigil visibility/ally-matching/trading are new on top |
| The Dream Forge | The existing scene editor ("forge", see `FORGE-RULES.md`) | **Already shipped** — reuse, don't rebuild |
| Treasure Chest | Not the same as the in-flight "Inventory" (shared file library) WIP already sitting in this branch's working tree — that's community file sharing, this is personal earned items. Don't conflate. | Genuinely new (personal earned-items store) |
| Aletheia (the oracle daimon) | **Confirmed 2026-08-05: this IS the existing Alethia** (`server/services/alethia-triage.js`, `/api/brain {persona:'alethia'}` in `server/services/brain.js:24`) — DeepSeek's transcription just varied the spelling, not a different character. Not a collision, a genuine extension of her mandate. | She already has a live LLM-calling pattern (`call('POST','/api/brain',{persona:'alethia',text,maxTokens})`) — the Mirror/shadow-work ability is a new task-specific call through the same mechanism her `judge()` triage function already uses, not new AI infra. One real design rule: her PUBLIC triage activity (routing wishes, `/api/tree/leaf` rites) must stay data-architecturally walled off from PRIVATE Mirror content — same name, same underlying brain call, but the shadow-work data never touches the wish-board code path. |
| Archetype/shadow classification | — | Recommend: prompt Claude for this (already-wired API) rather than deploying separate ML models — much less infra for likely better quality |
| The 9-domain Unconcealing questionnaire | — | Genuinely new — this is Phase 0's content, now supplied by Shae in full |
| Ren/Bija/Tonal/Telos data structure | — | Genuinely new — Phase 4's mapping-engine target shape |
| 10-metric score system (XP/MP/Comms/Focus/Will/Joy/Service/Eros/Ground/Flow) | Loosely related to existing `passport.js` stats (`wishesPlanted`/`ringsGranted`/`questsWalked`/`skillsCast`) | Needs a real decision: replace, or map old stats into a subset of the new 10 |

### Two conflicts — RESOLVED 2026-08-05

**Conflict A — privacy tier. RESOLVED: binary, in favor of Mark's §10.3 clause.** See Decision 3
above — no alliance exception, ever. Simpler than the original three-tier design.

**Conflict B — crypto stack. RESOLVED: keep sovereignty as a property, not the specific Web3
stack.** Master: *"keep sovereignty aspects."* Read as: preserve the FUNCTIONAL guarantees (player
controls their own data, true unrecoverable deletion, cannot be deplatformed from their own
Hypersigil) — not a mandate to adopt DIDs/Ceramic/Lit Protocol specifically. `identikey.js` already
delivers "player holds the key, server can't impersonate them" with zero external dependencies via
plain Ed25519 signing. The one real gap: today's signed data is *authenticated* but not
*encrypted* — the server sees Mirror content in plaintext, which doesn't satisfy §10.1/§10.3's
"server cannot decrypt without the player." **Plan: add real client-side encryption (a symmetric
key derived from the IdentiKey keypair, encrypt-before-send for Mirror-tier content only) instead
of the DID/Ceramic/Lit stack.** This is the interpretation being built against — flag immediately
if that's not what was meant.

## Terminology + brand asset (2026-08-05)

Master: call it **Hypersigil**, not just "Sigil," and use the logo at
`game-workspace/incoming/HYPERSIGILLOGOcolors.png` (also already tracked, identical file, at
`game-workspace/uploads/1784043181783-hypersigil_logo__colors.png`) in development. Two things
found while checking this in — one compatible, one a real naming collision to resolve:

**Compatible — reuse, don't rebuild.** `public/js/hyper-sigil.js` is gate 00 of the *already
shipped* Awakening Sequence: a generic, pre-login, no-personal-data clickable pendant on the
landing hero ("Step through") that's the door into Identikey Initiation. It's not personal, so it
doesn't collide with a per-user Hypersigil — if anything it's a natural visual seed for the new
Forging ceremony (gate B): the same portal motif, but *becoming yours* once you've announced an
IdentiKey, instead of a generic doorway.

**A real collision — needs resolving, unlike the Alethia false-alarm.** `server/services/sigil.js`
+ `public/sigil/` already implement "Hyper-sigil" to mean something different: a **project/guild
emblem** (DREAM.ball Phase II from `dreamball-spec`) — name, glyph, mythos, instructions, a
classified media set, with its own planned external backend
(`git@github.com:aetherpunk108/hypersigil-store-backend.git`, not yet built). Shipped, linked from
`index.html`, but **zero real adoption** — `game-workspace/sigils/` is empty except a `.gitignore`.

Proposed resolution (not yet confirmed by master): keep **"Sigil"** (unqualified) for
project/guild/alliance emblems, reserve **"Hypersigil"** for the personal identity container this
program builds. Better still — Phase 1 (alliances) needs exactly a shared group emblem, and the
dormant project-sigil system already has precisely that shape (name/glyph/mythos/media). Rather
than building a new alliance-emblem mechanism, **repurpose the existing, unused
`server/services/sigil.js` as the Alliance's shared symbol** — extend it with a members list
instead of writing something new. Zero real data exists there yet, so this costs nothing to
reroute.

**Real brand palette, replacing the inferred one used in the first artifact draft** — extracted
from the actual logo, not guessed: deep navy-indigo ground, bright cyan-teal water/ink-splash
motif, crimson red + coral-orange accents (the left-side glyph), pale gold and lavender four-point
sparkle accents, amber-gold eye. Richer and more painterly than the "dream-violet/DreamSeed-gold/
lattice-teal" text description in the `dreamball-onboarding-plan` memory — the real asset takes
precedence over that description going forward for anything Hypersigil-specific.

## Upgrades layered onto Mark/DeepSeek's brief (2026-08-05, x10 pass)

Concrete, buildable improvements grounded in what this codebase actually has — not hype-additions:

1. **~~Naming collision~~ → CONFIRMED same character (2026-08-05): it's the existing Alethia,
   DeepSeek transcription variance, not two agents.** She gains a second mandate — personal
   mirror-holder alongside project wish-triage judge — through the same `/api/brain` call pattern
   she already uses. The one rule to hold firm through Phase 3/4: her public triage code path and
   the private Mirror data must never share a data store or endpoint, even though it's one name.
2. **Don't front-load all 9 Unconcealing domains — reuse this project's own proven onboarding
   law.** The shipped 7-gate sequence (`dreamball-onboarding-plan` memory) runs on "time-to-magic
   <3min" and "ceremony on top, 2 fields below." A 9-domain intake violates both. Fix: a fast
   first pass (Telos + one Shadow prompt + one Origin prompt → enough to crystallize a starter
   Hypersigil and drop the player into their card/MyScape quickly), then deepen Origin/Polarities/
   Vessel/Flow/Fire/Values/Capabilities across the *already-designed* 7-day loop instead of a
   wall of questions before any payoff.
3. **Ground the 10-metric score system in real ledgers, not pure self-report.** `passport.js`
   already derives stats from real behavior (`wishesPlanted`/`ringsGranted`/`questsWalked`/
   `skillsCast` — sourced from `wishlist.js`/`quests.js`/the skills library, not user-entered
   numbers). Map a subset of Mark's 10 metrics onto these existing ledgers (e.g. Will/XP from
   quest completion, Fire from wishlist activity, Capabilities/MP from skills cast) instead of
   starting everyone at a self-reported 0. Self-report-only gamified scores are exactly where
   SuperBetter/Habitica-style systems drift from reality — evidence-based scoring is the fix,
   and the ledgers already exist here.
4. **Replace "Telos calibration vs. calendar/bank" with in-game behavior — the bank/calendar
   integration Mark specs is a real financial-data privacy/regulatory problem, not a small
   feature.** Substitute: compare stated Telos/Values against tracked in-game behavior (actual
   quest choices, room visits, build activity, wishlist priorities) — same "say vs. do" insight
   Mark wants, zero new privacy surface, and it's data the platform already has.
5. **Generate the Hypersigil glyph deterministically from the IdentiKey public key**, not as arbitrary
   art. `identikey.js`'s `nameFromPub()` already derives a name from the raw pubkey bytes — extend
   the same pattern to derive a visual glyph (procedural, seeded, reproducible, zero storage).
   Ties the crypto identity directly to the visual mythology instead of treating them as separate
   systems.
6. **"Return to the Void" (true deletion) falls out of Decision/Conflict-B's encryption plan for
   free.** If the Mirror-tier symmetric key is derived from the IdentiKey private key and never
   leaves the client, a user who discards their key makes their server-side ciphertext blob
   permanently unreadable — cryptographic shredding, no special delete path needed for
   confidentiality. Still physically delete the blob too, for GDPR right-to-erasure completeness
   and to not carry dead ciphertext forever.
7. **Ally-matching should reuse the proven skills-registry pattern, not a new ML system.**
   `alethia-triage.js`'s `DOERS` table (regex-scored skill/interest matching, keyless, instant) is
   exactly the mechanism Telos-based ally matching needs — extend the same scoring pattern to
   match user-to-user on public Telos/Compass data instead of inventing a new matching engine.
8. **Alliance/Compass visibility in the actual multiplayer room depends on `bd dashboard_v3-cijd`**
   (filed last session) — peers currently broadcast zero IdentiKey info over WS, so "see another
   Hypersigil's Compass in the Dream Field" needs that WS protocol change regardless of this program's
   own phases. Sequence Phase 1 (alliances) alongside or after bd-cijd, not blind to it.

## Unblocking Phase 0, and the concrete architecture to build now (2026-08-06)

Master: forget waiting on Shae's content — use Mark/DeepSeek's brief (`HYPER-SIGIL-BRIEF.md`) as
the working Phase 0 content now, and continue building real architecture + initial UX/UI.
Shae's material, if/when it arrives, gets reconciled into whatever taxonomy is live at that point
— it does not block building.

**Simplification this unlocks:** Phase 2's privacy model doesn't need a "tier" field at all.
Reflections are unconditionally private (Decision 3, resolved 2026-08-05) — there is no
alliance-visible or public case for raw entries, ever. So `ReflectionEntry` has no visibility
field; it's just always-encrypted, always-owner-only.

**The encryption mechanism, made concrete** (was "a symmetric key derived from the IdentiKey
keypair," now an actual algorithm): `Identikey.sign()` (`public/farmforge/lib/identikey.js`)
always appends the current `ts` to what it signs, so it can't produce a stable value call to
call — can't be reused directly to derive a repeatable key. Fix: one new function added to
`identikey.js` itself (extend, don't build parallel crypto):

```
deriveKey(purpose) → sign a FIXED string ("mirror-key:" + purpose, no timestamp) with the same
Ed25519 private key → SHA-256 hash the raw signature bytes → import as a non-extractable
AES-GCM CryptoKey.
```
EdDSA signatures are deterministic (RFC 8032) — same private key + same fixed message always
yields the same signature, so this reliably reproduces the same AES key on demand, forever, with
zero new key storage/management UX. The server never sees this key (only the public key +
message signatures, same as today). `ciphertext` on the wire = `base64(12-byte random IV ++
AES-GCM output)` — one field, IV prepended, sliced off on decrypt. A `keyVersion` field on each
`ReflectionEntry` names which purpose string to re-derive with, so the scheme can version forward
without breaking old entries.

**Hypersigil v1, kept deliberately simple** (no AI/LLM involvement — that's Phase 4's mapping
engine, later): `{ren, bija, tonal, telos, glyphSeed, forgedAt}`. `ren`/`telos` are the user's own
text from the Unconcealing fast pass. `bija` is a short deterministic code (hash of
ren+telos+pubkey). `tonal` is picked deterministically from a small fixed table keyed by a hash of
the pubkey — same pattern as `ranks.js`'s `BELTS` table, not a new mechanism. `glyphSeed` is
deterministic visual parameters derived from the pubkey (hue/shape/jitter) for the client to
render — generation logic lives in `server/services/hypersigil.js` (dual CJS/browser, node-testable,
same shape as `ranks.js`); actual canvas rendering is a client concern.

**Scoped next slice** (this is what "architecture + initial UX/UI" means concretely right now):
1. `server/services/hypersigil.js` — forge/read Hypersigil, signed writes via `identikey.verifySig`.
2. `server/services/mirror.js` — store/list `ReflectionEntry`, signed writes, always-private,
   server only ever sees ciphertext.
3. `identikey.js` client — add `deriveKey(purpose)`.
4. One client UI screen wiring stages A+B+first-Mirror-write together (`public/js/the-unconcealing.js`
   or similar) — the fast pass (Telos + one Shadow + one Origin prompt), forging the Hypersigil,
   and writing the two reflection answers into the encrypted Mirror. This is the smallest slice that
   proves the whole architecture end to end, not the full 9-domain questionnaire yet.

## Non-goals / guardrails

- Do not touch `web/` (per `CLAUDE.md` boundary).
- Do not build a 4th independent rank ladder — Phase 4 should aim to unify or clearly supersede
  the existing three, not add a fourth parallel one.
- Psychological/shadow content is sensitive personal data. No field defaults to more exposure
  than the tier explicitly chosen for it (Decision 3 above is the floor, not a suggestion).
- Follow the standard safety workflow for all of this (small commits, `safe-restart.sh` for any
  `server/**` change, `npm run gate` + Archimedes pass before each commit).
