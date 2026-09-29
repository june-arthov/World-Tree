# Chapter 3: Phases 0–4 — Germination to Song
*Source: PRODUCTION BIBLE phases 0–4 (2026-07-19, keystone updates through 07-20)*

## PHASE 0 — GERMINATION ✅ complete
**Myth**: weeks of wandering that looked like chaos were a seed cracking open. **Goal**: know what we have.
**Laid**: the Nine Elements named; the Forge sealing real signed DreamBalls; voice.js proving the one-contract pattern; walkable scapes on one MP fabric; door registry + gateway + tunnels; wishing tree + quests + Memory Well; IdentiKey + ranks; jelly-server Ed25519 minting; the Council (Percy, Merlin, Alethia, Sifu Xibu) + DR XR.
**Real when**: a stranger walks dreamballz.com, enters a world, hears a friend, leaves a wish — no manual. ✅
**Dragons met**: noodle-soup (fought with shared libs); the 6,400-line Forge monolith (contained).

## PHASE 1 — ROOTS · the Key and the Address (ID ⊕ SPACE) ✅ foundation complete
**Myth**: before a tree climbs, it sends down two taproots: WHO and WHERE. **Goal**: every thing has one sovereign owner-key and one findable address.
**Keystones**:
1. **The Binding** ✅ — DreamBall identity ↔ IdentiKey, same Ed25519 curve; every mark provable offline.
2. **Dreamfield Address v1** — `anchor` (earth frame or parent node's key) + `pose` + `what` (content hash). Spec BEFORE code. Pose expressed as **OGC GeoPose 1.0** (adopted 2022, stable). Know the terrain: **no browser ships GPS-anchored WebXR** (WGS84 reference space only proposed to W3C, March 2025) — our geo-alignment layer is the actual frontier, not a workaround.
3. **Registry of Places** ✅ — `dreamfield.js`: dfa:1 validated, `GET /api/dreamfield/places|at`, `POST /place` (signed places answer only their key); every claim a `place-anchored` leaf. **Genesis decree: the World-Tree stands earth-anchored at the NORTH POLE (lat 90)** — the compass's true north made literal — with forge, garden, palace, starseed, ballroom, rings, charter chained to it. **🜨 THE ATLAS at /atlas/** — the dreamfield globe, pole beacon burning, keeper Merlin.
4. **Key mercy** — a key lost must not be a life lost. Research-verified shape: IdentiKey held gently by default (World-Tree as kind custodian), full self-custody one ceremony away, guardian-friend recovery for all. Sovereignty is the DOOR always open — not a cliff newcomers free-solo.
**Real when**: tap any object → see WHO (key, verified) and WHERE (address, walkable-to); a lost key recoverable by friends without any admin.
**Dragons**: over-engineering the address (keep it one page); key-recovery UX (the SSI graveyard — see ch05).

## PHASE 2 — TRUNK · the One Stream (TREE) 🌿 flowing
**Myth**: a thousand tributaries agree to become one river. **Goal**: everything that happens becomes one kind of leaf on one stream.
**Keystones**:
1. **The Leaf format** ✅ — `{who (key), when, where (Address), what, witnesses}` — `leaf:1`, spec rnd/WORLDTREE-LEAF.md; server-clock law; graded witness (told/signed/service).
2. **The Loom becomes the trunk** 🌿 — `tree-trunk.js` live; tributaries joining (wishlist, forge mints, garden deeds, quest presses…); parallel logs retire one by one (**shimmed, never smashed**); coherence rose 0.56 → 0.64.
3. **The Asking** ✅ v1 — `GET /api/tree/leaves` (who/kind/scape/since) + `/api/tree/rings`.
**Real when**: the Kindness Garden's first night replayable from the trunk alone.
**Dragons**: event-format churn (freeze early, version it); migrating everything at once (shim, don't smash).

## PHASE 3 — SIGHT · the One Grammar (EYE) ✅ botany closed
**Myth**: the tree opens its eyes — many eyes, one world seen truly. **Goal**: compose once, walk everywhere; every room opens and seals DreamBalls.
**Keystones**:
1. **composer.js** ✅ — grammar freed; Forge first customer.
2. **ballspawn full grammar** ✅ — media, materials, spatial audio in any scape.
3. **Seal-this-moment** ✅ — scape-native things declare tiny serializers; any room grows a 🔮 seal button. Verified full circle: planted → sealed (`type:field`, Ed25519 ok) → fetched → REOPENED via ballspawn. **The botany is closed: seed → leaf → ring → fruit → seed again.**
4. **The renderer covenant** — one scene description, renderers as delegates. Honest research note: the signed-portable-3D-standards lane came back EMPTY (zero claims survived) — our signed `.jelly` envelope isn't chasing a standard, it may be *ahead* of one. Keep glTF payload inside our own signed envelope.
**Real when**: seal the Kindness Garden at midnight, hand the ball to a friend, she reopens that exact night in the Ballroom.
**Dragons**: the monolith fights extraction (additive only, Forge keeps working every day); grammar creep (freeze what the Forge already speaks, then extend).

## PHASE 4 — SONG · the One Bus (EAR) ✅ essentially realized
**Myth**: the tree learns to sing with one throat and ten thousand voices. **Goal**: every sound through one audio graph; the team can always talk.
**Keystones**:
1. **The Bus covenant** ✅ — audit found audiobus (six named buses) invented but mounted by NOBODY — classic loom pattern. Fixed: mounted in forge/gateway/tunnel/garden/palace/main; 18 orphan AudioContext lines across 14 files now null-guard-join (`Audiobus.ctx() || new AudioContext`).
2. **Ear-stones** ✅ — `lib/earstone.js`: a spatial sound placed in ONE call (`ears.place({url,p,ref,roll,vol})`, `ears.tone({hz,p})`), HRTF through named buses; `ears.update()` glues listener to camera; `ears.all()` serializes for sealing. First mounted in the Memory Palace (110Hz trunk-hum + distant chime). Node self-test 6/6.
3. **Comms hardening** ✅ spreading — audiocheck (the audio scorecard) mounts in one line per scape.
**Real when**: any two people in any two rooms talking within one tap; a new scape gets full audio by mounting one module. ✅
**Dragons**: browser autoplay/gesture law (respect, never fight); WebRTC's cruel networks (TURN + graceful fallback).

## Key Takeaways
1. WHO and WHERE root everything — and both are DONE; parent new things to them.
2. Shim, never smash: parallel logs retire gradually; the Forge never breaks.
3. The classic loom pattern: cures get invented but not mounted — always check adoption, not existence.
4. Freeze small specs early (one-page address, leaf:1), version later.

## Connects To
- **Ch 2**: the foundation stones these phases stand on
- **Ch 4**: the living laws and the forest above
- **Ch 5**: the research behind GeoPose, key mercy, and the .jelly decision
