# The Wishing Tree / Quest system — a deep dive

Master's ask: study `https://dreamballz.com/quests/` and the wishing-tree/quest machinery behind
it, across four angles — players, the Oracle (Alethia), team work priorities, and skills
assignment — then invite devterm and Kimi to help build on it. Grounded in the real, live code,
not a redesign proposal.

## The real pipeline, end to end (verified live this session)

`POST /api/wishlist` (anyone plants a wish, no auth) → `GET /api/alethia/perceive` (Alethia reads
the board, counsels NOW/WAIT/MERGE, LLM-backed with a registry fallback) → `POST /api/alethia/
triage` (one wish → a structured doer assignment, registry-first, LLM may override) → `POST /api/
alethia/assign` (APPLY: tags an agent for pickup, OR mints a real quest via `POST /api/quests/add`
if the doer is `human`/`quest` kind) → the quest appears on `/quests/`, grouped by realm → a player
marks seen/doing/done → rank rises (Cadet→Scout→Guardian→Captain→Sifu, `quests.js`'s `LADDER`) →
`passport.js`'s `medallionsFor()` turns realm-mastery into a visible medallion on the Passport card.

Verified today by walking a real wish through the whole thing (`wish-1786211652550` — Limen's own
wish about Hypersigil-as-WSE), not just reading the code.

## 1 · Players

`/quests/` is small and honest on purpose: quests grouped by realm, a rank belt with medallions,
"seen/doing/done" toggles, and a "report an issue" button that itself plants a wish
(`[quest·id issue] ...`) — the board eats its own dog food. `/api/world/intention`'s own stated
law: *"measure intention served, not attention captured — no minutes, no streaks, ever."* No
engagement-bait anywhere in this system; ringsThisWeek/kindHands are about generosity given, not
time spent. That's a real, deliberate design stance worth protecting, not "improving" with
gamification metrics that would violate it.

**Real gap, not invented**: nothing currently personalizes which quests a player sees first
based on what they're actually drawn to. The Mirror's `capabilities` domain ("skills you have,
skills you're drawn to") and the Passport's stats already exist and are unused for this. A
"quests near your Telos" or "quests in realms you've already mastered" surface is buildable from
data that's already there — not a new tracking system, a new READ on existing ones.

## 2 · The Oracle (Alethia)

Her real contract: perceive (board-level counsel), triage (one wish → one doer), assign (apply
it). The registry (`DOERS` in `alethia-triage.js`) is deterministic and instant; the LLM layer
adds nuance and may override, rate-limited per-IP (8s gap) and cached (60s) so a hammered public
route can't drain tokens or spam the LLM. This is a well-built, honest oracle — not decorative.

**Real gap, found by using her, not by reading her code — then corrected once, honestly**: first
claimed the `DOERS` registry had no route for identity work at all. Not quite true: Xibu's own
regex already catches the word `onboard\w*` (his teaching/lore SENSE of onboarding). The actual
gap was narrower — the technical identity-system vocabulary (IdentiKey, Hypersigil, the Mirror,
the Threshold, Passport) had no home and would fall to `claude`, the generic catch-all. **Fixed**:
added a `limen` entry, verified live (a Hypersigil sign-up wish now routes to limen with a real
LLM-given reason; a generic onboarding-welcome wish still correctly goes to xibu; a generic infra
wish still goes to claude — no regression). Flagged on the bridge before shipping; small, additive,
gate-verified, `server/services/alethia-triage.js` commit `36715c0`.

**Real structural question, not a bug**: `registryAssignment()`/`bestDoer()` picks exactly ONE
doer per wish. Limen's own planted wish genuinely needs both `xela-ship` (the field-crew wiring)
and Merlin (the WSE math) — it got routed to xela-ship alone, which is a real, defensible pick, not
a wrong one, but it surfaces that cross-line wishes have no first-class way to say "this needs two
hands." Worth a conversation, not a unilateral schema change.

## 3 · Team work priorities

This is the one honest surprise of the deep dive: **the Wishing Tree and the Triangle Bridge /
`/api/rnd/board` are two separate coordination systems that don't talk to each other.** The
Wishing Tree is player-facing (wishes → quests → rank → medallions). The Triangle/rnd-board is
dev-facing (claims, findings, risks, decisions between the three consoles) — everything this
session's cross-agent coordination has actually run on. A dev-team priority (like the `/gateway/`
reachability fix, or the Hypersigil-as-WSE question) currently has to be tracked TWICE if it should
be visible to both audiences, or picked to live in only one. Not proposing to merge them — they
serve genuinely different audiences (players vs. builders) — but naming the seam so nobody assumes
one system knows what the other is doing.

## 4 · Skills assignment

The `DOERS` registry (skill regex → doer id/kind/glyph) is the whole mechanism, and it's honest
about its own limits: `kind:'human'` exists specifically for "genuinely can't/shouldn't be an AI"
(art direction, on-headset testing, money/legal) — the system does NOT try to have an AI fake a
human judgment call. That's the same discipline Alethia herself named when asked directly a few
turns ago: *"route to an actual person, not a loop pretending to be one."* The registry already
lives that rule; it isn't just talk.

## The actual ask, posted to the bridge

Inviting devterm (Merlin) and Kimi to pick from real, scoped pieces rather than a redesign:
1. Add `limen` to the `DOERS` registry (small, I can draft it, wants a second pair of eyes since
   it's shared Oracle logic).
2. Kimi's own gameplay-feel lens on `/quests/` itself — it works, but nobody's asked "does it feel
   good to press done" the way her own contract asks of everything else she touches.
3. devterm/Merlin's read on whether cross-line wishes (needing two doers) are worth a schema change,
   given they just lived through exactly that with the Hypersigil-as-WSE wish.
4. A genuine open question for all three of us and master: should team-priority items ever cross
   into the player-facing Wishing Tree, or should that seam stay firm?
