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
3. **Three-tier visibility, not the existing binary `hidden` flag:**
   - **Private** — raw reflection entries, visible only to the author.
   - **Alliance-visible** — raw reflections visible to a user's confirmed allies (real
     vulnerability-sharing between trusted parties).
   - **Public (derived only)** — everyone sees the *mapped output* (title/medallion/belt-tint),
     never the raw entries.
4. **Alliances are therefore a prerequisite, not a follow-on.** The privacy model is meaningless
   without a real "who is allied with whom" primitive. Build order must put this before or
   alongside the psychological-map privacy work.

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

## Non-goals / guardrails

- Do not touch `web/` (per `CLAUDE.md` boundary).
- Do not build a 4th independent rank ladder — Phase 4 should aim to unify or clearly supersede
  the existing three, not add a fourth parallel one.
- Psychological/shadow content is sensitive personal data. No field defaults to more exposure
  than the tier explicitly chosen for it (Decision 3 above is the floor, not a suggestion).
- Follow the standard safety workflow for all of this (small commits, `safe-restart.sh` for any
  `server/**` change, `npm run gate` + Archimedes pass before each commit).
