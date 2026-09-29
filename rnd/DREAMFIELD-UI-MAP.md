# Dreamfield1 UI — module map & organization plan

Surveyed 2026-09-15. The dreamfield1 UI is loaded by `public/dreamfield1/index.html` as **193 flat
`<script src>` tags across three directories** — that is the root of the chaos. This document maps
what exists, names the anti-patterns, and proposes a phased, non-destructive way to organize it.

**STATUS (2026-09-15): ALL SIX PHASES DONE.** Phase 1 (9 orphans archived) · Phase 2 (registry
`modules.json` + `tools/gen-dreamfield-manifest.mjs` + pointer comment) · Phase 3 (disambiguation:
`field-xela` → `field-xela-math`; the "duplicates" were complementary split-responsibilities) ·
Phase 4 (Xela namespace: 10 files → `public/dreamfield1/xela/`) · Phase 5 (self-containment: 36
dreamfield1-only `/js/` files → `public/dreamfield1/lib/` via `tools/move-dreamfield1-js.mjs`;
farmforge debt was already gone) · Phase 6 (pure-math labelled in the manifest). End state: 196
script tags = 151 dreamfield1-owned + 6 genuinely-shared `/js/` (logdepth, ui-kit, identity-resolve,
call-pulse, living-poem, ambient-sound) + 2 CDN vendor + 6 intentional placeholders.

## 1. Scope (measured)

- **197 script tags** in index.html, drawn from three roots:
  - `/dreamfield1/*` — ~117 modules (the field proper)
  - `/farmforge/lib/*` — ~40 modules (a *different app's* library, borrowed)
  - `/js/*` — ~37 modules (a third shared layer)
- **28,607 lines** of JS in `public/dreamfield1/` alone.
- **index.html is 108 KB** but the body is only a shell — 8 static anchors (`hud`, `sky`, `stats`,
  `attrib`, `df1-badge`, the `df1-buildpw` gate). All tabs/menus/panels are built at runtime by the
  modules, with no central registry.
- **9 orphan files** in the dir that index.html never loads (dead code): `board-xela.js`,
  `demo-helm.js`, `dreamfield1-palette.js`, `dreamfield1-tier.js`, `field-moon.js`,
  `field-moon-core.js`, `field-moon-sites.js`, `field-wobble.js`, `wish.js`.
  (Note: the entire *moon* subsystem is orphaned.)

## 2. Classification (functional domains)

Grouped by what a module DOES, not by its current filename. Counts are approximate; several modules
span two domains.

**A. Planet / sky rendering (the cosmos)** — `field-earthskin`, `dreamfield1-earth-skin`,
`field-planets`, `field-planets-core`, `field-orbits`, `field-orbits-core`, `field-nebula`,
`field-volumetrics`, `field-shells`, `field-onion-layer`, `field-forcefield`, `field-suntrack`,
`field-realism`, `dreamfield1-graticule`, `gauss-splat`, `field-trails`.

**B. Camera / view / rigs** — `field-camera`, `dreamfield1-camera-rig`, `dreamfield1-camera-clip`,
`field-trinocular`, `field-lens`, `field-spatial`, `dreamfield1-spatial-rig`,
`dreamfield1-spatial-compass`, `dreamfield1-head-rig`, `dreamfield1-headset`, `dreamfield1-avatar`,
`dreamfield1-face`, `dreamfield1-pilot` (camera mode buttons).

**C. Cockpit / HUD frames (the chrome)** — `field-helm`, `field-cockpit`, `field-seat`,
`dreamfield1-ui`, `hudl-kit`, `hudl-sweep`, `field-board`, `field-mobile`, `field-mode`,
`field-guide`, `dreamfield1-arrival`, `field-ovation`, `dreamfield1-ui-fx`, `field-layer-stack`.

**D. Xela (the ship / AI companion)** — ELEVEN files: `dreamfield1-xela`, `field-xela`,
`dreamfield1-xela-hub`, `-screens`, `-voice`, `-boarding`, `-copilot`, `-perceive`, `-pilot`,
`-interior`, plus `xela-ship` in farmforge. The single biggest sprawl.

**E. Crew / NPC comms** — `field-crew`, `dreamfield1-crew` (duplicate), `field-council`,
`dreamfield1-dialogue`, `dreamfield1-banter`, `field-roster` (farmforge), `mdr-panel`,
`dreamfield1-mdr-compass`.

**F. Characters / bots** — Percy (`dreamfield1-percy`, `-percy-hud`, `-percy-hub`, `percy-avatar`),
Honeypot (`dreamfield1-honeypot11`, `-npc`), `dreamfield1-ava-bot`, `dreamfield1-bot-classes`,
`dreamfield1-scout-body`, `dreamfield1-vm-scouts` (1579 lines — the largest module).

**G. Mycelia / graph / survey** — `field-mycelia`, `field-mycelia-render`,
`dreamfield1-mycelia-boot`, `dreamfield1-mycelia-controller`, `field-survey`, `field-resolve`,
`field-scenegraph`.

**H. Wishing tree / quests** — `field-wish`, `wish-beacons`, `quest-panel`, `dreamfield1-skrolls`,
`field-seed`.

**I. Build / forge / editor** — `dreamfield1-build`, `field-forge`, `field-compose`, `field-gizmo`,
`field-asset-resolve`, `field-inventory-deck`, `field-scale-lever`, `field-scale-probe`,
`field-scale-card`, `dreamfield1-gate`, `df1-trust-gate`, `df1-forge-space`.

**J. Dream loop / game verbs** — `field-dreams`, `field-perceive`, `field-disengage`, `field-seeker`,
`field-voyage`, `dreamfield1-story`, `dreamfield1-cinematics`, plus `/js` `collect`, `avoid`,
`field-hold`.

**K. Interaction / hands / VR** — `dreamfield1-hands`, `dreamfield1-claw-hand`,
`dreamfield1-hand-rig`, `dreamfield1-spectral-hands`, `spectralhands`/`xrmode`/`flymode` (farmforge).

**L. Presence / identity / network** — `dreamfield1-presence`, `/js` `presence`, `identikey`,
`identity-resolve`, `sovereign-core`, `field-scape-invite`, `field-beacons`, `forge-presence`.

**M. Audio** — `audiobus`, `field-audio`, `ambient-sound`, `field-voice`, `dreamfield1-xela-voice`.

**N. Pure math / constants (no DOM, node-testable)** — `field-lexicon`, `field-seed` (PRNG),
`field-seeker`, `field-scale-probe`, `field-spatial` (radius), `field-perceive` (bearing),
`field-orbit-formation`, `field-wobble`, `field-moon-sites`, `field-moon-core`. These are the
clean, reusable part of the codebase.

## 3. The chaos — six anti-patterns (with evidence)

1. **Two naming conventions, no rule.** 56 `field-*` + 52 `dreamfield1-*`, split by nothing
   consistent — `field-xela` and `dreamfield1-xela` are *both* live and both about the same ship.
2. **Live duplicates.** `field-earthskin` + `dreamfield1-earth-skin` (two Earth skins loaded);
   `field-crew` + `dreamfield1-crew` (two crew layers); `field-xela` + `dreamfield1-xela` (two Xela
   cores) + 9 more Xela files.
3. **Cross-app borrowing.** 77 of the 197 scripts load from `/farmforge/lib/` and `/js/` — a
   separate feature's library pulled into the field. One bug in farmforge's `identikey` or `avatar`
   breaks dreamfield1, and vice-versa.
4. **Orphans / dead subsystems.** 9 files never loaded, including the entire moon subsystem
   (`field-moon`, `field-moon-core`, `field-moon-sites`) and `wish.js`.
5. **The `-core` split, applied inconsistently.** `field-planets`+`-core`, `field-orbits`+`-core`
   split pure math from render (good pattern) — but `field-moon`+`-core` are orphaned and
   `field-earthskin` has no `-core` twin, so the pattern was never finished.
6. **197 flat script tags, no manifest.** Load order is implicit (whatever the HTML lists), nothing
   is lazy-loaded, and there is no single place to answer "what is actually running here?".

## 4. Organization plan (phased, non-destructive)

The goal is a *registry*, not a rewrite. Each phase is independently shippable and reversible.

**Phase 1 — Kill the dead weight (zero-risk).** Move the 9 orphans to `dreamfield1/_archive/`
(or delete after a beat). Removes the moon dead code + `wish.js` + `board-xela` + `demo-helm`.

**Phase 2 — One manifest.** Add `dreamfield1/modules.json` — an ordered manifest of
`{ domain, files[] }` — and a tiny loader that injects the tags from it. index.html goes from 197
hand-maintained tags to one manifest + one loader. This is the single biggest organizational win and
touches no module internals.

**Phase 3 — Consolidate the duplicates.** Merge `field-earthskin`+`dreamfield1-earth-skin` into one
Earth module; `field-crew`+`dreamfield1-crew` into one crew; `field-xela`+`dreamfield1-xela` into one
Xela core (the 9 satellite xela files stay, but under one namespace). Delete the loser of each pair,
keep the winner, update the manifest.

**Phase 4 — Namespace Xela.** The 11 Xela files become `xela/*` (or a single `xela-hub` that
`import`s its satellites). One entry point, not eleven.

**Phase 5 — Decide the farmforge + /js debt.** For each of the 77 borrowed scripts, either (a) it's
genuinely shared → promote to a `/shared/` dir with a real dependency contract, or (b) it's
dreamfield1-specific → move it into dreamfield1 and cut the cross-app coupling.

**Phase 6 — Split pure vs DOM.** The `field-*` "pure math" modules (lexicon, seed, seeker, spatial,
perceive, orbit-formation) are already node-testable and reusable. Group them under a `pure/` label
in the manifest so the test harness + the field share one definition.

### What NOT to do
Do not bundle (no build step — the field is static-served and hot-reloaded by `?v=` cache-busting),
do not rename files in-place across all 197 tags at once (breaks the `?v=` cache-busting convention
and the golden-thread headless checks), and do not touch `field-dreams.js` (the canonical Earth
shader, memory-noted) during consolidation.

### Suggested first concrete step
Phase 1 + Phase 2 together: archive the 9 orphans, introduce `modules.json` + the loader, and cut
index.html down to a handful of tags. That alone turns "197 unlabelled scripts" into "one registry
of ~14 domains" without changing a single module's behaviour.
