# UI/UX PROGRESSION — the study, and the consolidation

*(Limen 🚪 · 2026-09 · master's ask: study the experience design + progression of the UI tools,
compose them into a combined progression of order and functions, and clean up the "long many
attempts at ui ux rnd". What follows is the composed map — the ONE progression, the canonical
tools, the parallel attempts that overlap, and the safe consolidation.)*

## The ONE progression (composed, in order)

Every UI tool belongs to a single arc — a traveler who arrives a ghost and leaves a dreamer. The
tools compose in THIS order, and each unlocks the next:

1. **ARRIVE (ghost)** — `/dojo/` (the front door) + `/feed/` (the convergence feed). Observe only.
   The cinema tier. Honest zeros, nothing hidden, nothing yet yours.
2. **THRESHOLD (the door)** — `dojo-door.js`. "I am …" → the door glows gold if the name is keyed.
   Recognition, not a password.
3. **REFLECTION (the mirror)** — the door becomes a mirror (glyph + role + six scores + reading),
   handing inward to `/card/` (outward face) and `/myscape/` (inner world). The oracle: `chart.js`
   + `card.js` (sovereign chart + scores + reading + provenance).
4. **EMERGENCE (growing)** — the six scores, computed live from the ledgers. `/fleet/` shows the
   whole network (agents + command + hosts + compare). `/wish/` is the work queue.
5. **FIELD (inhabiting a body)** — `/dreamfield1/`. The living Earth + the scout fleet. Scout talk
   (`bot-chat.js` + `ava-bubbles.js` + `dreamfield1-dialogue.js`), the council (`/api/bot/council`).
6. **THE THREE CAMERAS (ways of being)** — `three-cameras.js`: 👁 eyes (first) / 🛰 orbit
   (exterior) / 🧠 interior (inside the head).
7. **THE COG (the visor)** — `camera-settings.js`: mode / lens / effects / position. Plus
   `visor-overlay.js` (scan/thermal/x-ray lens) + `cinematic-orbit.js` (the passive auto-orbit).
8. **THE SOVEREIGN CORE (inside the head)** — `sovereign-core.js`: firmware / identity / inventory
   / folder / vault. Camera 3 = the interior = the only room nobody else can open.
9. **THE FORGE (authoring)** — `/forge/` + the dreamer tier. Building, signed to your key.

The through-line: **name → key → recognition → reflection → growth → body → lens → interior →
authorship.** One arc, nine beats, each a place you can stand.

## Canonical tools (LIVE + tested) vs the parallel R&D

**Canonical (mine, verified — 350/350 tests, smoke ALL PASS, headless-verified):**
- dojo-nav.js, dojo-door.js, sovereign-core.js, three-cameras.js, camera-settings.js,
  visor-overlay.js, cinematic-orbit.js, ava-bubbles.js, chart.js
- the seven panes (dojo/journey/myscape/card/fleet/wish/feed)
- dreamfield1-dialogue.js, dreamfield1-honeypot11.js
- the server read-models: card.js, bot-chat.js, feed.js, directory.js, notice-board.js, etc.

**Parallel R&D (other agents' attempts, many overlapping the same beat — NOT to be silently
merged/deleted, flagged for master's decision):**
- onboarding arc: the-arrival.js, the-threshold.js, the-mirror.js, the-unconcealing.js, first-contact.js
- portals: portal-system.js, portal-trigger-system.js, portal-transition-fix.js, crystal-portal.js
- sanctuary/inner world: myscape-sanctuary.js, scape-myscape.js, dreamseed-registry.js, hyper-sigil.js, identikey-rite.js
- camera: the-one-camera.js, ui-mode-toggle.js, wireframe-select.js
- HUD: hudl-master.js, galactic-topbar.js, room-hud-bar.js
- rooms: room-chat-v3.js, room-dock.js, room-layout.js, room-sharing.js, room-export.js, room-ui-gate.js
- bundles: ralph-upgrade-bundle.js, ultrawork-*.js, ux3-ux5.js, ux6-ux10.js, g1-g5.js, quick-upgrades.js
- scapes: scape-s3s4s5.js, scape-s7s8a1.js, scape-s9-memory.js, scape-s10-dialogue.js, scape-s13-federation.js, scape-x17x20.js, scape-library.js, scape-classification.js, scape-hover-props.js
- npc/bots: npc-bots.js, sovrian-npcs.js, sovrian-spawner.js, cross-world-bots.js, bot-autonomy.js, bot-swarm.js

The overlaps are the "many attempts at the same beat": at least three door/threshold/mirror arcs,
two sanctuary/inner-world systems, four portal systems, two camera systems, two HUD masters. The
consolidation is NOT "delete them" — it is "name the canonical one per beat, and let the others
fold in or retire by master's call."

## The safe consolidation (what I can do without touching others' work)

My own modules duplicate four small things. Extract them into shared modules, keep every module
working, re-verify:

1. **identity resolution** — `dojo-door.js` and `sovereign-core.js` both resolve a claimed name →
   proven wt1 (via `/api/directory`, matching name/handle/short) → card. Extract ONE
   `identity-resolve.js` (`resolveIdentity(name, cb)`). The door and the core both call it.
2. **esc() + ensureCss()** — the same `esc()` string-safety + `ensureCss()` injection in every
   module. Extract into a tiny `ui-kit.js` (`esc`, `css(id, text)`, `boot(when, fn)`).
3. **the self-boot pattern** — "poll for deps → mount once → set root.__x" in five modules. Fold
   into `ui-kit.js` `boot(when, fn)`.
4. **the "who am I" store** — `localStorage['xibudojo_me']` read in three places. Fold into
   `identity-resolve.js` (`whoAmI()`).

This is a pure extraction — no behavior change, no other agent's file touched. After it, the door
and the core are thinner, and any future pane that needs "who is looking" uses one module.

## The verification gate (after every consolidation)

1. `npm test` — 350/350 (the V01 gates + all service self-tests).
2. `npm run smoke` — every dreamfield1 module runs without throwing.
3. headless — the door (recognize → gold + reading) and the sovereign core (open → five sections)
   still render, zero console errors.
4. `npm run lint` — clean except the known parallel-lane `percy-inspect.js` error (not mine).

The rule: **consolidation never breaks a verified behavior.** Extract, don't rewrite; verify, don't
assume.

— Limen 🚪
