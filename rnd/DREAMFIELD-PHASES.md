# Dreamfield — the game-loop completion phases

Status of the place/consume arc (all verified live):

- ✅ Earth render + onion-layer outliner + 7-layer data stack
- ✅ Spatial markers, mouse highlight, info cards
- ✅ Right-click context menu + place verbs (pin / dreamball / media / portal)
- ✅ Orbit + zoom gestures
- ✅ Place persistence (the /api/dreamfield/place store, one store, no ninth copy)
- ✅ Gallery picker + media upload + portal traversal
- ✅ Collect loop (approach → reveal → gift) + signed inventory write (gift → owned ball)
- ✅ Percy the NPC (seeds the field from his bag, one every ~45 min)
- ✅ Clue-chain (gold trail between chained drops) + toolbar (visible verbs)

The four master loops are "find, collect, avoid, clues". Find/collect/clues are shipped.
Avoid is the last loop, then the economy + finder identity that make the loops *worth* it.

## Phase 1 — Avoid / trap (the danger loop) ✅
A `trap` kind in the place store. Approaching within its radius trips a warning and a
coherence penalty. The finder steers away — that's the "avoid" loop. Shipped: `avoid.js`
(2s poll + 10s re-sync, red flash, 9s cool-down per trap), toolbar ⚠ + context-menu ⚠ verbs,
and the place service now stores `_drop.radius` even without a gift (the trap's danger zone).

## Phase 2 — Collection economy (the HUD) ✅
`hud.js` — coherence 🜂 (balls collected + traps avoided) vs entropy ⚠ (traps tripped),
persisted to localStorage. `collect.js` → DreamfieldScore.collect(), `avoid.js` → .trip().
Verified: trip fires on approach (entropy increments), npm test 389/0/1.

## Phase 3 — Finder's gallery (the owned balls view) ✅
`gallery.js` — a 🛸 panel (toolbar button) listing the balls you own, read from
GET /api/inventory/:name under your browser's IdentiKey name. The marketplace spine made
visible: collect → sign → the ball appears in your gallery. Verified end-to-end (sign + write
→ read back shows the ball).

## Phase 4 — Percy the visible NPC ✅
`percy-avatar.js` — Percy's head-ship is now the REAL gaussian splat (the /splat capture), loaded
into the field via SplatLayer (mode `splats`, 32,768 gaussians, taste 100%). It orbits the Earth
with a perception halo and, when a new Percy ball lands in the store, DIVES to it and pulses —
Percy visibly plants, not just in the background. Verified: avatar group in scene + dive fires on
a fresh plant.

## Phase 5 — The quest (a multi-step find) ✅
`server/services/quest.js` + `public/js/quest-panel.js` — a named clue-chain ("The Firefly Trail":
3 drops, each gift a clue pointing via `drop.next` + the gold trail to the next, the last drop the
reward). Seeded via POST /api/dreamfield/quest/seed (or the 🗺 panel's 🌱 button); the finder
follows the gold trail, reveals each clue, collects the reward. Verified: 3 chained drops
(clue → clue → reward), panel renders, npm test 396/0/1.

ALL FIVE PHASES SHIPPED. The four master loops (find/collect/avoid/clues) + the economy + the
gallery + the living Percy + the quest are live in the dreamfield.

Order of work: 1 → 2 (coupled, one build) → 3 → 4 → 5. Phase 1+2 are this increment.
