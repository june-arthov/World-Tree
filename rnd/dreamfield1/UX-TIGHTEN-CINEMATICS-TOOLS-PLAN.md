# dreamfield1 — UX tighten + story cinematics + tools

*2026-09-06 · the plan for tightening the dreamfield1 UI/UX, adding story cinematics, and surfacing the tools. Consolidates the existing layer-stack work (rnd/dreamfield1/UX-LAYER-STACK.md), the sprawl audit (rnd/STRUCTURE-UX-AUDIT.md), and ports the cinematic pattern proven in Jellyforge (`jellyforge-cinematics.js`). This is the BUILD companion to those docs — what to ship, in order.*

---

## The one sentence

dreamfield1 already has the right grammar — a four-depth layer stack (cinema→play→build→dreamer) and a full toolchain — but the layers are half-applied, the panels sprawl, and the STORY is told in code comments instead of on screen. The fix: finish the layer peel, tell the mythos as fade-to-black cinematic beats, and surface the tools through the slider instead of scattered buttons.

## Current state (what is actually there)

- **The layer stack is designed, half-shipped.** `hudl-kit.js` has the reveal engine (`applyTier`), `dreamfield1-tier.js` the three-tier bar, the build gate is key "8" (`window.__dfBuildGate`). UX-LAYER-STACK.md's plan (append `'dreamer'`, add the slider, dim the ghost layer) is written but not built. `rnd/dreamfield1/UX-LAYER-STACK.md`.
- **The toolchain is built** — inventory deck, crosshair drop, gizmo, anchor snap, scale card, scale probe, scene-graph inspector — but each mounts its own button, contributing to the panel sprawl the audit flags.
- **The story exists but is invisible.** The mythos lives in the graticule (altitude → tone), the Earth (the Blue Marble), XELA, the council — but there is no fade-to-black beat, no whisper, no hint. The arrival sequence (`dreamfield1-arrival.js`) is a boot, not a story.
- **The sprawl is real.** STRUCTURE-UX-AUDIT: 84 self-mounting floating panels, one UI shell invented (ScapeShell) but adopted by only 7/45 scapes, 29/45 scapes with no VR entry.

## Part A — tighten the UX (finish the layer peel + the shell)

**A1 — Four tiers, not three.** Append `'dreamer'` to `HUDL.TIERS`; stamp every floating panel with its true layer. Deliverable: `HUDL.tierCensus()` returns a four-bucket budget so each layer's reveal set is auditable, not assumed. (UX-LAYER-STACK P1.)

**A2 — The slider, not three buttons.** One horizontal bottom slider (cinema · play · build · dreamer), the build key gates the top stop, mid-slide tick ("you are at PLAY — slide right to build"). `data-tier-keep` so it survives every layer. Persist to `localStorage.df1_tier`. (UX-LAYER-STACK P2.)

**A3 — Progressive reveal, not binary.** `applyTier` sets `display:none`; upgrade to two-pass: active layer full, the layer below dimmed to ~0.35 "ghost." Peeling, not flipping. (UX-LAYER-STACK P3.)

**A4 — One shell, one registry.** Fold FORGE_PANELS' declarative registry into ScapeShell so `ScapeShell.registerPanel()` is the single way every floating tool mounts — the panel composer (save/restore layout, overlap-repair, surface tags) becomes the field's one truth. Kills the 84-panel sprawl and the hand-added CSS gate. (STRUCTURE-UX-AUDIT.)

**A5 — Dev-flash fix + phone polish.** Dev panels default hidden at mount (no 2s flash); thumb-sized (44px) slider with a haptic tick, tucked into the bottom dock. (UX-LAYER-STACK P5+P6.)

## Part B — story cinematics (port the Jellyforge pattern)

The Jellyforge cinematic is the proven template: **fade to black → a whisper (the mythos) → a hint (how to proceed) → fade back.** Port it to dreamfield1 as `dreamfield1-cinematics.js`, with the same pure beat-script + overlay, and wire these moments:

**B1 — The arrival.** First load = fade from black, "You are at the true scale of the Earth — 1 field unit is 63.71 km," then a hint: "drag to look. The slider at the bottom peels the layers."

**B2 — The graticule.** Crossing an altitude band (sea → Kármán → orbit → the marble HOME → geostationary → cislunar) is a story beat, not just a tone shift: fade, "this is the HOME band — G3, 196 Hz, Earth fills half the view," hint: "farther is a bright coin; closer is face-against-glass."

**B3 — XELA.** Boarding XELA (`dreamfield1-xela-boarding.js`) = fade, the XELA whisper (its purpose, its voice), hint: "the pilot seat is yours."

**B4 — The build gate.** Sliding past build = fade, "you are crossing into DREAMER — the layer where the world is authored," hint: "this is the key (8)." The gate becomes a cinematic threshold, not a popup.

**B5 — The Earth.** The Blue Marble reveal (already ships via the GIBS skin) gets a beat: "the Earth is a mirror — albedo 0.30," hint: "the lit side is day, the dark side holds city lights."

The rule, carried over: *fun yet mysterious.* Whisper = the mythos, hint = the nudge, pace = a breath, not a blink.

## Part C — tools (surface through the slider, not scattered buttons)

**C1 — The toolchain rides the tiers.** Inventory deck, crosshair drop, gizmo, anchor snap, scale card, probe, scene-graph — all become `data-tier="build"` panels surfaced by the slider, not individual floating buttons. One place to find every tool, ordered by the workflow (drop → snap → scale → inspect).

**C2 — A "story" tool.** A replay panel (in dreamer): the list of cinematic beats, rewatchable — the mythos as a tool you can reopen, not a one-time flash.

**C3 — The council tool.** The banter/consult surface (`dreamfield1-banter.js`, `/api/council/consult`) becomes a dreamer-tier panel: ask the six personas from inside the field. This is the "authoring with the council" contract already designed.

## Recommended order

1. **A1 + A2** — the four tiers + the slider (the whole UX restructure hangs on these).
2. **B1** — the arrival cinematic (proves the port, lowest risk).
3. **A3** — the ghost-dim reveal (the "peel" feel; isolated, per UX-LAYER-STACK's own note).
4. **B2 + B3 + B4** — the graticule, XELA, and gate beats (the story told in place).
5. **C1** — surface the toolchain through the slider (kills the button sprawl).
6. **A4 + A5** — the shell registry + flash/phone polish.
7. **C2 + C3** — the story tool + the council tool.

## Hard constraints

- The gate stays at ONE place (`window.__dfBuildGate`) — the slider rides the same lock, never a second key.
- Phase A3 (ghost-state) touches `applyTier`, the riskiest single change — isolate it, ship last among the UI phases.
- Every panel change is a `data-tier` stamp, not a rewrite; unstamped elements default to build (safe for a child's screen).
- Cinematics are pure-script + overlay, exactly like Jellyforge — the beat list is Node-testable, the overlay is the browser half.

## Where it lives

- Layer stack: `rnd/dreamfield1/UX-LAYER-STACK.md`, `public/dreamfield1/hudl-kit.js`, `dreamfield1-tier.js`
- Sprawl audit: `rnd/STRUCTURE-UX-AUDIT.md`, `public/farmforge/lib/scape-shell.js`
- The cinematic template to port: `public/jellyforge/jellyforge-cinematics.js`
- The toolchain: `field-inventory-deck.js`, `field-gizmo.js`, `field-anchor-snap.js`, `field-scale-card.js`, `field-scale-probe.js`, `field-scenegraph.js`
- The story moments: `dreamfield1-arrival.js`, `dreamfield1-graticule.js`, `dreamfield1-xela-boarding.js`, `dreamfield1-gate.js`

## Status (what has landed)

- **A1 + A2 + A3 — ALREADY SHIPPED** (prior session). `hudl-kit.js` carries the four tiers (`TIERS = ['cinema','play','build','dreamer']`), the ghost-reveal in `applyTier`, and `tierCensus()`; `index.html` carries the full four-stop slider (key-8 gate, mid-slide tick, haptic, `localStorage.df1_tier`, `data-tier-keep`, shared `window.__dfBuildGate`). No work needed here.
- **B1 (arrival) + B4 (gate) — SHIPPED (2026-09-06).** `dreamfield1-cinematics.js` (seven beats, pure + overlay, ported from Jellyforge); wired into `index.html`: the arrival beat plays once on first load (fade from black), and the gate beat plays when the build key is entered for DREAMER. Smoke 28/28, suite 349/349, headless-verified (mount + play + overlay, zero errors).
- **B2 (graticule HOME) + B3 (XELA) + B5 (Earth mirror) — SHIPPED (2026-09-06).** Added `onBandChange` to `dreamfield1-graticule.js` (fires on altitude-band crossing, headless-verified to fire `marble`); wired in `index.html` so crossing into the HOME band plays the graticule beat once. `dreamfield1-xela-boarding.js` plays the XELA beat on the `aboard` transition (after the portal, no fade clash). The Earth mirror beat plays for returning travellers (arrival plays on first load, mirror on later loads — exactly one beat per load).
- **C1 + C3 — ALREADY SATISFIED.** The toolchain (inventory deck, gizmo, scale card, scale probe, anchor snap) is tiered to build and the scene-graph to dreamer via `dfTierOf` in `index.html`; the council is already a dreamer-tier chat bar (`field-council.js` → `fcouncil-bar`, posts to `/api/brain`). No new code needed.
- **C2 (story replay tool) — SHIPPED (2026-09-06).** `dreamfield1-story.js` — a dreamer-tier panel listing all seven beats; click one to replay it. Fixed the cinema mount to expose its `BEATS` (the mounted API only returned `play`/`busy`, so the tool read an empty list). Headless-verified: 7 rows, dreamer tier, click → `cinema.play`. Smoke 29/29, suite 349/349.
- **B-complete — ALL SEVEN BEATS WIRED (2026-09-06).** `scouts` plays on first flock summon (F, in `dreamfield1-vm-scouts.js` `summon()`); `moon` plays on crossing the cislunar band (the Moon's orbit, in the graticule `onBandChange`). Arrival → graticule (HOME) → XELA → scouts → gate → Earth → Moon — the whole mythos now told in place.
- **Jellyforge integration — SHIPPED (2026-09-06).** `dreamfield1-jellyforge-beacon.js` — a glowing seed-world dreamball (violet ball + golden ring + halo) drifting in a low orbit near Earth; fly close and it offers "enter the plasmatic amoeba" (plays the seed beat, then carries you to `/jellyforge/`). An eighth beat `jellyforge` (The Seed) added to the cinematics; the story tool now lists eight. Jellyforge's own page gained a `← dreamfield` back-link. Headless-verified: mesh + proximity (far hides / near shows the entry prompt), zero errors. Smoke 30/30, suite 349/349.
- **Remaining:** A4 (shell registry — fold FORGE_PANELS into ScapeShell), A5 (phone polish). Both are structural/polish, lower value than the shipped work.

