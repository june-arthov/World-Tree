# Winning the Story Wars — ingest (Jonah Sachs)

> Source: *Winning the Story Wars* by Jonah Sachs (2012). Converted to a full Claude Code skill at
> `~/.claude/skills/sachs-story-wars/` (global, not project-local — it's a general marketing/
> storytelling framework, not specific to this repo). This doc is the DREAMBALLZ-SPECIFIC half:
> what actually applies here, checked against real copy already shipped, not a generic summary.

## The one-line reconciliation

Sachs's framework (empowerment marketing: audience-as-hero, brand-as-mentor, values over
inadequacy) independently arrives at almost exactly what the Sifu Xibu dojo framing and the
Awakening Sequence (`dreamball-onboarding-plan` memory) were already doing by instinct — but
neither was ever checked against the book's actual tests. Below: what passes, what's implicit but
undeclared, and what's missing outright.

## Running the Five Trials + Simple Story Test against the real landing hero copy

Current live copy (`public/index.html`, `#dojoHero`):

> ⛩ SIFU XIBU DOJO — "Training grounds for the **Sovereign Generation**" — Liberation Battalion ·
> Troops Academy — "**WELCOME, CADET.** Rise through the ranks — belts & medallions of virtue —
> and wander the skill-scroll libraries. The bell is ringing. 🐕" — [⛩ ENTER THE DOJO →]

| Trial | Verdict | Why |
|---|---|---|
| Vanity | **Pass** | About the visitor becoming "Sovereign," not about the dojo's own greatness. |
| Authority | **Pass** | Zero feature-list/credential-dump; pure voice and invitation. |
| Insincerity | **Pass** | Consistent mythic register, not guessed-at demographic slang. |
| Puffery | **Pass** | "WELCOME, CADET" is a specific character (Sifu Xibu) speaking, not a disembodied voice-of-God. |
| Gimmickry | **Pass, narrowly** | The 🐕 and playful tone ride on top of a real progression structure (belts), not instead of one — but it's close to the line; don't add more jokes without more substance underneath. |

**Simple Story Test**: Tangible (belts, medallions, skill-scrolls — concrete) ✅. Relatable
("CADET" directly casts the reader as a character) ✅. Emotional (warmth + adventure framing) ✅.
Immersive/Memorable — weaker; "wander the skill-scroll libraries" gestures at exploration but
doesn't give a scene the way Ch 7's "freak/cheat/familiar" devices would.

**Verdict: this copy already passes the book's own tests better than most brand copy the book
critiques.** It was built on instinct, not the framework — which is exactly why formalizing the
underlying Core Story Elements (below) matters: instinct got the tone right, but nobody has
declared the strategy on purpose, so it can drift.

## Core Story Elements — made explicit for the first time

| Element | What's already implicit | Gap |
|---|---|---|
| **Brand Hero** | The "Cadet" — a new visitor entering the dojo | Fine as-is; matches Ch 6's "one hero, don't fragment" |
| **Brand Mentor** | Sifu Xibu (landing) — **but silently replaced by Merlin partway through onboarding** | **Verified, not assumed**: grepped every gate module. Landing = Xibu. Gates 00/01/03/04/06 = unvoiced/neutral (fine on their own). Gates 02 (First Contact) and 05 (Priority Star) = explicitly **"Merlin, Supreme Architect"** — a different named character, with zero narrative acknowledgment of the switch. This is exactly Ch 6/7's "one mentor, one consistent voice" rule, violated. Resolution (not a redesign — a handoff): **Xibu = Captain** (Wholeness/Perfection/Truth — matches his established measured, disciplined dojo voice). **Merlin = Magician** (Playfulness/Perfection/Beauty — and the book's own Magician archetype table literally lists "Merlin" among its named famous examples — this alignment already existed by coincidence, just never noticed). Fix: narrate the handoff in gate 02's copy instead of silently swapping mentors. |
| **Brand Gift** | Belts, medallions, skill-scrolls — the actual progression system | This is a real Brand Gift by the book's own definition (empowering magic, not just a USP) — the mistake would be treating it as a mere game mechanic instead of the thing that makes the journey *feel possible*. Keep leaning on it in copy, don't bury it under feature lists. |
| **Moral of the Story** | **Decided** (2026-08-08): *"Rise through the ranks — a Sovereign Generation is built one cadet at a time."* Echoes the landing hero's own verbatim phrases (`#dojoHero`: "Rise through the ranks", "Sovereign Generation") rather than inventing new vocabulary — the moral was already latent in the copy, just never stated as one sentence. Every future onboarding gate's copy should trace back to this. |
| **Brand Boon** | **Wired** (2026-08-08): the "diminish entropy in self, projects, and larger community" framing from the Mirror/Hypersigil program (`bd dashboard_v3-y0vo`, Phase 5's Coherence score) *is* the Brand Boon — what the hero brings back to the wider world after the journey. Connected at the exact verified completion moment: `public/js/fork-scape.js`'s "You are now a Sefue." graduation toast now shows a second line, "what do you bring back? →", linking to `window.openTheMirror()` (guarded, only fires if the function exists). The Mirror's own Coherence header (`public/js/the-mirror.js`) echoes back: "What you bring back to the world... shows up in every quest you walk." Both ends of the bridge now use consistent language. |

## Where Ch 8 (Live the Truth) cuts differently here than for a big brand

The book's authenticity-team apparatus (recruit outside critics, formalize reactive/proactive
audits) is built for organizations at BP/Nike/Pepsi scale, where the story and the operating
reality can drift apart for years before anyone notices. Dreamballz is the opposite case: solo,
beginner-coder-built, real collaborators, genuinely small. The risk here isn't manufactured
authenticity hiding real dysfunction — it's the reverse opportunity: **authenticity is cheap here
and should be spent generously**, because there's no gap yet between the mythic framing and the
actual person building it. The equivalent of Ch 8's advice for this project isn't "build an
authenticity team" — it's "let the real, ongoing build process (the CLAUDE.md journal, `poem log`
breadcrumbs, this very rnd/ folder) BE the documentary story," per Ch 7's third story type. Nobody
has to manufacture a genesis story or recruit outside critics; it already exists in this repo's own
history, mostly untold outside of it.

## What NOT to do with this

- Don't retrofit Sachs's language onto every existing module — most of `public/js/*.js` is
  mechanics, not marketing copy, and doesn't need a Brand Hero/Mentor treatment.
- Don't rewrite the landing copy just because a framework exists — it already passes the Five
  Trials; the actionable gap is the *undeclared* Moral of the Story and missing Brand Boon, not the
  existing prose.
- Don't conflate this with the Hypersigil/Unconcealing program's own mythology (Ren/Bija/Tonal/
  Telos, the Compass/Mirror split) — that's a parallel, newer narrative layer (personal identity)
  built independently of the dojo/Cadet framing (community onboarding). Where they might connect —
  a Hypersigil's Telos as literally *is* a personal Brand-Boon-in-miniature — is worth a future
  pass, not resolved here.
