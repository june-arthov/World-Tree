# Patterns — the World Tree's design moves

## One-Contract Unification (the voice.js pattern)
**When to use**: any scattered element (audio, grammar, events, identity)
**How**: write ONE small contract every consumer mounts in a line (voice.js → audiobus; composer.js; leaf:1); make the biggest existing system its FIRST customer; adopt scape-by-scape
**Trade-offs**: slower than a rewrite, but nothing ever breaks — the monolith is shimmed, not smashed

## Spec Before Code (one-page sacred formats)
**When to use**: anything others will parent to (addresses, leaves, grammars)
**How**: write the format as a one-page spec FIRST (dfa:1, leaf:1, forgeobj/1); freeze early; version later; keep it boring and small
**Trade-offs**: resists over-engineering by construction — the dragon is named in advance

## Shim, Never Smash
**When to use**: migrating N parallel systems onto one contract
**How**: the new stream runs alongside; old logs retire one by one behind adapters; the product keeps working every single day
**Trade-offs**: temporary duplication, permanent safety

## Audit Adoption, Not Existence (the loom pattern)
**When to use**: "we already built that" claims
**How**: the cure is often invented but mounted by NOBODY (audiobus: six buses, zero mounts). Grep for actual mounts/joins, then adopt where missing
**Trade-offs**: none — this is the cheapest bug-hunt there is

## Consent-Moment Proofs (privacy-as-proofs-not-tracks)
**When to use**: any feature needing real-world position or personal data
**How**: data leaves the device ONLY at the instant of a user-chosen act (reveal a drop, plant a place), as a single proof, server-verified (haversine gate), witnessed as a leaf. Store stations, never paths
**Trade-offs**: no analytics gold mine — by design

## Witnessed Qualities, Not Counted Scores (the mandala math)
**When to use**: any reputation/progress system
**How**: qualities lit only by witnessed deeds; log-scale growth (volume can't farm it); similarity by cosine-of-shape (no shared quality = zero resonance); NO ranking — matching instead
**Trade-offs**: no leaderboard dopamine; in exchange, no grind and no false kinship

## The Earned Ladder (hands.js)
**When to use**: gating any capability
**How**: observation free and safe (ghosts); one warm-tap claim ceremony to key up; skills witnessed on the tree unlock tools; earned rungs constitutionally protected (never unilaterally erased). Start with 3 rungs, not 30
**Trade-offs**: slower onboarding to power; process legitimacy is the payment

## Custodial-Default Sovereignty (the Bluesky shape)
**When to use**: identity/key UX
**How**: self-certifying IDs; keys held gently by default (kind custodian + email-grade recovery + guardian friends); full self-custody one ceremony away; exit door always open (reversible migration)
**Trade-offs**: purists object; 40M users vs the SSI graveyard says otherwise

## Design-Before-Coin (the TRIBUTE discipline)
**When to use**: anything touching money/value
**How**: charter written in the open BEFORE any coin moves; Ostrom principles; gift rails before market rails; honest cost meters; amendments as witnessed wishes
**Trade-offs**: revenue delayed deliberately; every dragon lives in this layer

## Five-Faces Phase Planning
**When to use**: any roadmap
**How**: per phase: Myth (meaning) · Goal (one sentence) · Keystones (small shippable stones) · Real-when (plain acceptance) · Dragons (named risks). Laws: each phase makes the previous un-loseable; every keystone one-person-days sized
**Trade-offs**: none found yet — this is the Bible's own skeleton

## Same-Day Poems (the scattering cure)
**When to use**: after ANY substantial build session — agents, systems, aspects
**How**: write the canon poem the same day (substance, XELA, seed, bible); place it at a URL; link it from the workshop. "Everything that is made gets a poem, or it will be lost"
**Trade-offs**: ~an hour per poem vs whole sessions lost to sleep

## Adversarial Research Panels
**When to use**: load-bearing external claims
**How**: fan out agents by lane; extract claims; verify the top ones with 3-vote adversarial panels; record verdicts + read-by dates; keep empty lanes as honest gaps and next sorties
**Trade-offs**: expensive; reserve for foundations (identity, money, standards)
