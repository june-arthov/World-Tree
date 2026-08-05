# Hyper Sigil — North Star Academy: Sovereign Hero Onboarding

> Source: Mark, developed in discussion with DeepSeek, 2026-08-05 (corrected attribution — not
> Shae, who has not yet contributed material; Shae's actual pathworking process is still pending).
> Preserved verbatim below as Mark/DeepSeek originally wrote it (including their "Hyper Sigil,"
> two words) — as the canonical content brief for `bd dashboard_v3-y0vo` ("The Mirror"). **Naming
> note (2026-08-05):** master's settled term going forward is **Hypersigil**, one word, matching
> the actual logo wordmark at `game-workspace/uploads/1784043181783-hypersigil_logo__colors.png` —
> use that spelling in all NEW docs/code; this brief's own text is left as originally written. See
> `rnd/MIRROR-PATHWORKING-PLAN.md` for the reconciliation against what's already shipped
> (including a real naming collision with an existing, different, unused "Hyper-sigil" feature —
> `server/services/sigil.js`), and the decisions/upgrades layered onto it since.

"Forge your Sigil. Follow your Telos. Find your North."

A sovereign generation of heroes does not sign up. They sign IN. To themselves. To their myth.
To the becoming that was always waiting.

## 0. The vision

The Hyper Sigil is not a profile. Not an account. A sovereign psychological operating system
wrapped in a mythic sci-fi interface. A player arrives at North Star Academy with nothing but a
question: *Who am I becoming?* They undergo a deep psychological diagnostic — the Unconcealing.
Aletheia, the oracle daemon, reads their origin story, shadows, fears, patterns, buried dreams.
From this their Hyper Sigil crystallizes: an encrypted identity container holding their Ren (true
name), Bija (seed of becoming), Tonal (companion spirit), and Telos (North Star direction).

This Sigil unlocks: The Mirror (private shadow diary + AI psychoanalyst), The Compass (PPVA
dashboard, direction/scores/skill tree), The Dream Forge (build/create/earn), The Dream Field
(multiplayer realm — Sigils meet, trade, quest together), The MyScape (personal 3D space, inner
world made visible). The Sigil is cryptographically sovereign — Identikey seals it. No empire
revokes it. No server owns it.

## 1. System map

```
NORTH STAR ACADEMY
ARRIVE(Threshold) -> UNCONCEAL(Aletheia) -> FORGE(Sigil) -> ORIENT(Telos)
        \-> HYPER SIGIL { REN(true name), BIJA(seed self), TONAL(spirit companion), TELOS(north star) } sealed by Identikey
                \-> MIRROR(shadow diary+daimon) , COMPASS(PPVA dashboard+scores) , MYSCAPE(personal 3D)
                        \-> DREAM FORGE(build) , DREAM FIELD(multiplayer) , TREASURE CHEST(inventory)
                                \-> GAME OF LIFE CYCLES: 24h loop -> 7-day loop -> 12-week season -> 1-year quest -> lifetime becoming
                                        \-> ALCHEMICAL RETURN: mirror reflects growth <- multiplayer relationships; scores evolve <- missions; sigil deepens <- becoming never ends
```

## 2. Sacred lexicon

**Core identity stack:** The Seal=Identikey (cryptographic seal) · The Key=Hyper Sigil (sovereign
container) · The Name=Ren (true name) · The Seed=Bija (compressed potential) · The
Companion=Tonal (soul-animal guide) · The Direction=Telos (orienting purpose) · The Oracle=Aletheia
(daemon AI revealing shadow/path — Greek "truth as unconcealment").

**Environment stack:** The Mirror (private diary+AI psychoanalyst) · The Compass (PPVA dashboard)
· The MyScape (personal 3D realm) · The Dream Forge (creation env) · The Dream Field (multiplayer)
· The Treasure Chest (inventory) · North Star Academy (the meta-container/institution).

**Progression stack:** Stage 1 Repair (the Wound — clear shadow, heal origin wounds) · Stage 2
Maintenance (the Stabilization — build habits) · Stage 3 Creation (the Manifestation — build,
lead, quest, share, earn, become).

**Score stack (10 holistic metrics):** XP · MP (creative/spiritual capacity) · Comms · Focus ·
Will · Joy · Service · Eros (capacity for love/connection) · Ground (embodiment) · Flow
(financial abundance as alignment reflection).

## 3. The onboarding questionnaire — "The Unconcealing"

Nine domains of inquiry: **Origin** (birth/culture/formative stories) · **Shadow** (fears,
repeating failure, ungrieved heartbreak, self-betrayal) · **Polarities** (masculine/feminine
balance, relationship patterns, communication, power) · **Vessel** (body/vitality/embodiment) ·
**Flow** (money patterns, worth story) · **Fire** (motivation/will, attention, discipline,
procrastination) · **Values Hierarchy** (stated vs. calendar vs. bank) · **Capabilities**
(current skills, calling skills, others'-seen traits) · **Telos** (unspoken dream, what you'd
build if you couldn't fail).

Aletheia outputs from this intake: Archetype (+ shadow archetype), Shadow Map, Strengths
Inventory, Values Hierarchy (stated vs. lived), Core Wound, Telos Bearing, Initial Scores (the 10
metrics baseline), Bija Encoding (compressed seed summary), Tonal Manifestation (companion
form/name).

## 4. Dual persona — Mirror (private) vs. Compass (public)

**The Mirror** (player + Aletheia only): Shadow Map, Aletheia's daily reflection prompts, private
encrypted journal, alchemical process tracker (current stage + shadow-integration progress).

**The Compass** (visible to other players): Sigil emblem (evolving generative glyph), Archetype
badge, Telos direction (so missions/allies can find you), public skills & tradeable scrolls
(badges, tickets, keys), active missions, Score Constellation (10-metric radar chart).

## 5. Game-of-life progression cycles

24-hour loop (morning reflection → day missions → evening journal+scores) → 7-day loop (week-open
Telos calibration → daily check-ins → week-close reflection+ally check-ins) → 12-week season (wk
1-4 Repair, 5-8 Maintenance, 9-12 Creation → season close: Sigil evolution + badges) → 1-year quest
(four seasons = one hero's journey: Call→Initiation→Ordeal→Return→Mastery, Sigil tier-evolves) →
lifetime becoming (Sigil deepens, Telos refines, hero becomes mentor, never ends).

## 6. Aletheia — the oracle daimon

Not a command-giver, a mirror-holder. Unconceals; shows what IS, especially what the player can't
see. Six abilities: (1) **Shadow detection** — reads journal/mission/interaction patterns, flags
reactive patterns/blind spots ("I notice you spoke of connection but avoided three alliance
invitations this week"). (2) **Telos calibration** — compares stated values against
calendar/bank/action log ("Your Telos says 'creator' but your time says 'consumer.'"). (3)
**Suggestive guidance** (Socratic daimon style — points to the path of avoidance, never commands).
(4) **Dream interpretation** — maps submitted dreams/synchronicities to shadow patterns + Telos
arc. (5) **Ally matching** — surfaces other Sigils whose Telos/skills/shadow-work complements the
player's current arc. (6) **Reflection generation** — daily mirror prompts from cycle position +
recent actions + shadow map.

Personality: not warm, not cold — TRUE. Poetry when the moment calls, silence when the truth is
already known. "A voice that does not command, but warns" (Socrates' daimonion).

Shae's technical references: PsychBERT (clinical NLP), Hugging Face personality-detection models,
Socrates' Daimonion as philosophical architecture, Woebot/Replika/Pi as interaction-design
references.

## 7. Identikey — cryptographic sovereignty (as specified by Shae)

"Your Sigil is yours. Not ours. Not the server's. Not the empire's." Specified architecture: W3C
Decentralized Identifiers (DIDs), Verifiable Credentials for badges/achievements, Zero-Knowledge
Proofs for selective disclosure ("prove I completed Repair Stage without revealing shadow data"),
Ceramic Network for composable profile streams, Lit Protocol for programmable access control
("Seal Sigil"/"Unseal Sigil" as literal functions). Key principle: the player holds the key, the
server holds only encrypted data and cannot decrypt without the player; the player cannot be
deplatformed from their own Sigil.

Referenced repos: `hyperledger/aries`, `ceramicnetwork`, `lit-protocol`, `spruceid`,
`decentralized-identity`. **See reconciliation doc — this stack does not exist in dashboard_v3
today; open decision on whether to adopt it or extend the existing lighter-weight IdentiKey.**

## 8. Phased development roadmap (Shae's numbering)

1. **The Arrival** — sign-up/sign-in, "Forge Your Sigil"/"Unseal Your Sigil"/"Seal Your Sigil"
   language, versioned URLs.
2. **The Unconcealing** — 9-domain questionnaire UI (progressive disclosure, mixed
   choice/scale/open-text), archetype classification, shadow pattern detection, values-vs-behavior
   gap analysis, core wound ID, Telos extraction, Bija compression, Tonal assignment, baseline
   scores.
3. **The Forging** — Hyper Sigil data structure (Ren+Bija+Tonal+Telos), Identikey encryption,
   generative glyph, Sigil evolution engine, dual persona, animated crystallization ceremony.
4. **The Mirror** — private dashboard, shadow map viz, daily reflection generator, encrypted
   journaling, alchemical stage tracker, pattern-interruption log, dream submission.
5. **The Compass** — public PPVA dashboard, Sigil emblem, archetype badge, Telos compass UI, skill
   tree, active missions, 10-metric radar chart, treasure-chest link.
6. **The MyScape** — personal 3D env (Three.js/Babylon.js), procedural generation from Sigil data,
   media/music/badge placement, invite bridge to Dream Field.
7. **The Dream Field** — multiplayer env, Sigil visibility (Compass data), Telos-based ally
   matching, mission/quest creation+joining, scroll trading, event tickets, collaborative project
   spaces.
8. **The Return** — multiplayer→Mirror reflection pipeline, relationship-triggered shadow prompts,
   mission completion→score updates→Sigil evolution, season-closing ceremonies, annual Sigil-tier
   upgrades.

## 9. Comparative research (gap analysis, Shae's survey)

Surveyed: military profiling (Army CSF/GAT, SFAS Whole Man), intelligence (IARPA Insight, DARPA
Narrative Networks), archetype frameworks (PMAI, Enneagram), shadow-work clinical tools (IFS,
Shadow Work Inventory), gamified therapy/habits (SuperBetter, Habitica, Level Up Life), AI
companions (Woebot, Replika, Character.ai), sovereign identity (W3C DIDs/VCs, Ceramic, Lit
Protocol, SpruceID). Conclusion: no existing system combines deep psychological onboarding +
archetypal/shadow mapping + an AI daimon mirror + cryptographic sovereignty + gamified
Repair→Maintenance→Creation progression + holistic (non-productivity) scoring + personal 3D space
+ multiplayer questing/alliance + mythic narrative + tradeable scrolls + an alchemical feedback
loop, all in one system.

## 10. Legal & ethical framework (as specified by Shae)

1. **Data sovereignty** — player holds the encryption key; server holds encrypted blob only;
   player can export/delete/port at any time; GDPR Art. 9 compliance for psychographic data.
2. **Right to a human decision** (GDPR Art. 22) — Aletheia guides, never commands; player always
   chooses; no automated psychological interventions without consent.
3. **Shadow data protection** — "Shadow profile is ZERO-KNOWLEDGE to other players. Other players
   see Compass, never Mirror." **See reconciliation doc — this is in direct tension with the
   alliance-visible-reflections decision made earlier in the master/Claude discussion.**
4. **Digital twin rights** — the Sigil is the player's psychological digital twin, owned
   absolutely, cannot be sold/transferred/accessed by any authority.
5. **Termination rights** — "Return to the Void" = true cryptographic deletion, no soft delete,
   at any time.

## 11. Technical repository index (Shae's references)

Identity/crypto: `hyperledger/aries`, `decentralized-identity`, `ceramicnetwork`, `lit-protocol`,
`spruceid`. AI/psychometrics: `psychbert`, `huggingface.co/bert-base-personality`,
`huggingface.co/personality-detection`, sentiment-analysis models. 3D: three.js, babylon.js,
react-three-fiber. Reference platforms (non-code, UX study only): SuperBetter, Habitica, Woebot,
Replika, Character.ai.

## 12. The invocation (closing framing)

"You are not building a login page. You are building a THRESHOLD. Not a profile — a HYPER SIGIL.
Not a chatbot — an ORACLE DAIMON. Not a dashboard — a COMPASS for the soul. Not a social network —
a DREAM FIELD where sovereign heroes find each other, quest together, and return transformed."
