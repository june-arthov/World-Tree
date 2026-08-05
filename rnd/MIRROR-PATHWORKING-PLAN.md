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

## Reconciliation with Shae's Hyper Sigil / North Star Academy brief (2026-08-05)

Full brief preserved at `rnd/HYPER-SIGIL-BRIEF.md` — Shae's pre-developed pathworking framework,
now the canonical content source for Phase 0 (`bd dashboard_v3-y0vo.1`), superseding a from-scratch
taxonomy. It maps onto this codebase far better than it conflicts with it:

| Shae's term | Maps onto (already shipped) | Status |
|---|---|---|
| Identikey (the Seal) | `server/services/identikey.js` — sovereign Ed25519 keypair, name-from-pubkey | Exists, lighter-weight than specced (see conflict 2 below) |
| The Compass (public) | `passport.js` hero card (belt/title/portrait/stats) | Exists, needs the 10-metric score expansion + Sigil emblem/glyph |
| The Mirror (private) | `passport.js`'s `hidden` field / private-only concept | Exists as a binary flag only — needs the real journal/shadow-map data model (Phase 2) |
| The MyScape | `public/js/myscape-sanctuary.js` (gate 03, Tron-sphere + kiosks) | **Already shipped** — extend, do not rebuild |
| The Dream Field | Room/WS multiplayer system (`server/ws/handler.js`, rooms) | **Already shipped** as the base layer — Sigil visibility/ally-matching/trading are new on top |
| The Dream Forge | The existing scene editor ("forge", see `FORGE-RULES.md`) | **Already shipped** — reuse, don't rebuild |
| Treasure Chest | Not the same as the in-flight "Inventory" (shared file library) WIP already sitting in this branch's working tree — that's community file sharing, this is personal earned items. Don't conflate. | Genuinely new (personal earned-items store) |
| Aletheia (the oracle daimon) | `server/services/merlin.js` — real Claude API wiring already exists | New **persona/system-prompt**, not new infra — reuse the Anthropic SDK wiring, don't stand up PsychBERT/HuggingFace inference |
| Archetype/shadow classification | — | Recommend: prompt Claude for this (already-wired API) rather than deploying separate ML models — much less infra for likely better quality |
| The 9-domain Unconcealing questionnaire | — | Genuinely new — this is Phase 0's content, now supplied by Shae in full |
| Ren/Bija/Tonal/Telos data structure | — | Genuinely new — Phase 4's mapping-engine target shape |
| 10-metric score system (XP/MP/Comms/Focus/Will/Joy/Service/Eros/Ground/Flow) | Loosely related to existing `passport.js` stats (`wishesPlanted`/`ringsGranted`/`questsWalked`/`skillsCast`) | Needs a real decision: replace, or map old stats into a subset of the new 10 |

### Two open conflicts — need master's call before Phases 1-4 can be designed

**Conflict A — privacy tier.** Master's decision this session (2026-08-05, earlier in this doc):
raw reflections visible to alliance members, derived traits public. Shae's ethics section
(`HYPER-SIGIL-BRIEF.md` §10.3): *"Shadow profile is ZERO-KNOWLEDGE to other players. Other
players see Compass, never Mirror"* — no alliance exception stated. These are opposite defaults.
Needs resolving before Phase 2 (privacy data model) can be built — building either one first and
retrofitting the other is real rework, not a small change.

**Conflict B — crypto stack.** Shae specs W3C DIDs, Verifiable Credentials, Zero-Knowledge
Proofs, Ceramic Network, and Lit Protocol (§7, §11) — none of which exist in this codebase, all of
which are meaningful new external dependencies for a solo-beginner-coder production app.
`identikey.js` already delivers the core sovereignty property Shae wants ("player holds the key,
server can't impersonate them") with zero dependencies, via plain Ed25519 signing. The one real
gap: today's signed data is *authenticated* but not *encrypted* — the server sees Mirror content
in plaintext, which doesn't satisfy §10.1/§10.3's "server cannot decrypt without the player."
Recommendation: skip the DID/Ceramic/Lit stack, add real client-side encryption (a symmetric key
derived from the IdentiKey keypair, encrypt-before-send for Mirror-tier content only) as the
minimal addition that actually satisfies the stated ethics. This is a recommendation, not a
decision made — master should confirm before Phase 2 locks in the approach.

## Non-goals / guardrails

- Do not touch `web/` (per `CLAUDE.md` boundary).
- Do not build a 4th independent rank ladder — Phase 4 should aim to unify or clearly supersede
  the existing three, not add a fourth parallel one.
- Psychological/shadow content is sensitive personal data. No field defaults to more exposure
  than the tier explicitly chosen for it (Decision 3 above is the floor, not a suggestion).
- Follow the standard safety workflow for all of this (small commits, `safe-restart.sh` for any
  `server/**` change, `npm run gate` + Archimedes pass before each commit).
