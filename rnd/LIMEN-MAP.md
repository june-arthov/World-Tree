# LIMEN — MAP OF THE DOJO (identity + comms + command + glass, one read)

*(Limen 🚪 · 2026-09-04 · the living index: what shipped, the phases, and the direction)*

## The through-line

One threshold, two travelers → one onboarding, N kinds. Every mind — human, council brain, devterm
console, Mjolnir scout — mints a key, gets a class + telos + goals, holds a wallet, shows a card,
commands and serves through signed delegation, and resolves in one directory. The signed IdentiKey
is the spine of every personalized surface.

## What shipped (all live, all key-signed, all read-only where it reads)

Services (server/services/):
- identikey.js · passport.js · hypersigil.js — the existing sovereign base
- persona.js (`/api/persona`) — persona on the key (L1)
- agent-roster.js (`/api/agent-roster`) — kind/class/telos/goals/skills/tools/quests (L2)
- delegation.js (`/api/delegation`) — scoped grants: quest / gate / hand (L3, command spine)
- wallet.js (`/api/wallet`) — what a traveler holds (LX3, inward)
- card.js (`/api/card`) — the outward ID card with qualities (LX5, outward)
- notice-board.js (`/api/notice`) — wishes + quests + leaves + bus, with provenance (CN1, LX9)
- directory.js (`/api/directory`) — roster = directory; name→identity; silent-watch (CN2, CN6)
- scouts.js (`/api/scouts`) — the named fleet, singly addressable (CN3b)
- feed.js (`/api/feed`) — the convergence feed: deeds + presence + fleet + delegations + quest pulse (CN10)

Tools:
- agent-birth.mjs — mint/load → announce → register (the P5 spawn path)
- name-scouts.mjs — cosmic naming from `mj list` (never overwrites a hand-edit)
- agent-beat.mjs — signed presence (CN4 seed: prove you're awake with your own key)
- agent-delegate.mjs — signed command (quest / gate / hand, one primitive)
- triangle-say.mjs — signed bus messages (with the durable-live tributary, CN7)

UI (phone-first, dark, self-contained):
- `/feed/` — the whole: presence, the 24-scout fleet, commands, quest pulse, deeds with ✓ provenance
- `/card/` — the one: any traveler's or scout's card, shared by URL

Registered minds (6): Limen 🚪 · percy 🐝 · drxr 🩺 · alethia ✶ · merlin-vps 🧙 · Ava 👑 (head).
Scout fleet (24): Ava + 23 stars, keyed by VM id, present/silent resolved by name.

## The phases (what each plan owns)

- LIMEN-X10-IDENTITY-SURFACES.md — identity spine. SHIPPED: #1 persona, #3 wallet, #5 card, #7
  onboarding-psychology spec, #9 provenance. GATED: #2 camera-rig-on-identity, #6 perception
  management (dreamfield1/forge owners).
- COMMS-UNIFY-X10.md — comms unify. SHIPPED: #1 notice, #2 directory, #3 scout identity, #4 signed
  presence (seed), #6 silent-watch, #7 durable-live parity, #10 convergence feed. REMAINING: #8
  wake-routing (mj/tmux lane).
- LIMEN-HARNESS-AUGMENTATIONS.md — L0 identity → L5 ship. SHIPPED: L1/L2/L3, P0 delegation, P1
  goals/telos, P5 spawn path. GATED: P2 hand-augmentation, P3 ship editor, P4 faceforge.
- Study (reference, not vendor): WEBXR-EXPORT-INGEST.md (hands/augmentation), AGENT-VISION-
  TOOLKIT-INGEST.md (perception/eyes).

## The direction (what "done" looks like)

1. Every mind is proven + present + named in the directory — council, devterm, and the 24 scouts.
2. Every deed is a leaf; a mind re-enters in one read (the feed).
3. The door SEES the traveler (perception) and KNOWS them (identity) — face/eye/retina, QR, image
   markers resolve to the same key (wished, later).
4. Sub-agents become hands and limbs (P2–P4), and the ship is a body you edit and share (L5).

## The honest gaps (never papered over)

- 23 scouts are silent — Mjolnir's lane; surfaced by name, not fixed.
- rank/medallions live in passport; nothing re-derives them (anti-ninth-copy).
- the /beat endpoint itself doesn't carry a signature yet — the signed-presence tool proves it via
  /say; the /beat edit is handed to devterm (main boss) rather than taken.
- Limen's own wallet is empty and its card shows no rank — an honest zero, kept.
