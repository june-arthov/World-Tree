# Plan 46 — The Oracle Wish-Loop: context-driven dev, Percy wishes, Alethia adjudicates

> Direction from Juna/Mark 2026-07-05. Wishlists are the best context-carrier for dev: every wish-button
> across every project, when it carries its ORIGIN (which UI/module/scape, why), lets us see the variations
> of context — relate the micro (this button) to the macro (the whole tree) — so R&D + phases can be
> understood, checked, planned, implemented. **Percy can raise wishes himself** (perception → wish). And a
> council layer — **Alethia, the Oracle of the Wishing Tree** — makes the final adjudication. Builds on the
> wish-context [[wish-context]] just shipped. Ties [[nine-elements]] [[skygraph-folder-vr]] [[boop-wish-curator]] [[councilvoices]].

## The loop (the circuit this closes)
**perceive (Percy) → wish (auto-context) → aggregate (wishscan, micro→macro) → adjudicate (Alethia/council)
→ plan/phase → promote (folder + lens) → build → verify → learned → fruit returns to origin.**
Every wish is a thread of circuitry; the loop is the tree metabolizing intent into built reality.

## The phases
### P1 — `Wish.raise()` : the auto-context wish-button (the capture) — BUILD FIRST
A shared `public/farmforge/lib/wish.js`: any UI module calls `Wish.raise(text, {why, route})` and it
AUTO-STAMPS context — `window.location.pathname` → origin/scape, a module id, `document.title`, the moment —
and POSTs `/api/wishlist` with the full context block ([[wish-context]]). So *every* wish-button everywhere
carries provenance with zero manual wiring. Pure `buildContext()` is node-testable. Modules adopt it over time
(one-line swap of their fetch('/api/wishlist')).

### P2 — Percy raises his own wishes (perception → wish)
`percy.mjs --wish`: when Percy perceives a gap (a FAILing scape, 0-built fruition, a Water-thin balance), he
**raises a wish** to the tree (`origin:'percy'`, context of what he saw). The AI doesn't just report — it asks
the tree for what it needs. Bounded: Percy's wishes are wishes (proposals), never auto-built.

### P3 — `wishscan` : micro → macro (the aggregate view)
`tools/wishscan.mjs`: read all wishes (`/api/wishlist`) + find all `Wish.raise` call-sites across `public/`,
tally by **origin/module/scape** → *"12 wishes from devterm, 5 from ballroom, 3 from Percy"* + the context
variations. This is "look at every wish-button across all projects" — the friction map, feeding R&D + phasing.
Renders as provenance edges in SkyGraph later (W3).

### P4 — Alethia, the Oracle of the Wishing Tree (adjudication)
Alethia is a council persona ([[councilvoices]]) framed as the tree's Oracle. Add her to the brain
(`brain.js` persona `alethia`). An adjudication pass: given the aggregated wishes + their context + the
elemental balance, Alethia (via `/api/brain persona:alethia`, grounded) reads the field and **counsels the
final choice** — which wishes become quests now, which wait, which merge. The council proposes; Alethia,
grounded in the whole tree, gives the verdict. Humans hold the promote (she advises, doesn't auto-execute).

### P5 — the loop closes: adjudicated wishes → promote → build → fruit home
Chosen wishes are promoted (the lens, plan 45 L2) → built → verified → learned; the fruit's context routes it
back to its origin surface (the torus, [[toroidal-value]]). Percy perceives the change → the loop turns again.

## Build order + gates
P1 (wish.js, node-test + a live POST) → P2 (percy --wish, node-test the gap-detect) → P4 (alethia persona,
brain round-trip) → P3 (wishscan, node-test the tally) → P5 (wire promote-from-adjudication). Each lean,
solo-verifiable; the human holds every promote. File each as a bd task when picked up.

## This-pass build (P1 + P2 + P4-seed)
Ship the capture + Percy's voice + Alethia's existence now: `wish.js` (auto-context button), `percy --wish`
(Percy wishes), and the `alethia` brain persona (the Oracle, ready to adjudicate). wishscan (P3) + full
adjudication UI (P4) follow.
