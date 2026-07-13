# Structure + UX audit — the client sprawl, and the shell that fixes it (2026-07-13)

Master asked to continue analysis of structures + UX. Roadmap focus D (UX): "the room UI is cluttered
because ~33 modules each mount their own panel; consolidate/tidy WITHOUT removing features." Full cited
re-measure vs MODULE-INVENTORY.md (2026-06-18 baseline, 101 modules).

## Headline — the sprawl grew, the cure was invented but never applied

Same shape as the System Loom finding: ONE good pattern exists, un-adopted everywhere.

| metric | 2026-06-18 | today | Δ |
|---|---|---|---|
| files in `public/js` | 101 | **142** | +41% |
| modules AUTO-LOADING in the main room | (target ~30) | **118** | ~4× target |
| plan step-1 (comment out experimentals) | 0 | **0** | never started |
| duplicate groups consolidated | 0/8 | **0/8** | none |
| self-mounting floating panels restored in-room | ~33 | **84** | grew |
| z-index ≥ 99999 occurrences | ~33 | **58** | grew |
| scapes with VR/passthrough entry | — | **16/45** (29 missing) | — |

## The findings (cited)

1. **118 modules load on every room open** (`public/index.html`, 153 `<script>` tags, 0 commented out).
   Nearly every module MODULE-INVENTORY flagged EXPERIMENTAL (dm2-10, scape-*, g/h/j/k1-5, ux*, f*,
   axiohm, dreamseed, morton, crdt-webgpu…) still auto-loads. (~24 newer alphabet-soup files are DEAD/
   never-loaded — harmless; the live 118 are the cost.)
2. **8 duplicate groups, 0 consolidated, all LIVE:** 5 cameras (the-one-camera/cam-switcher/camera-
   transitions/hudl-master/scene-transitions), 5 menu bars (menu-bar-clean/galactic-topbar/room-hud-bar/
   mode-system/ui-mode-toggle), 4 panel frameworks (jelly-panels/panel-factory/composable-ui/room-dock),
   2 perf, 3 scene-analyze, 2 floor, 3 audio. The camera/menu conflicts + perf jank CLAUDE.md warns of.
3. **84 self-mounting floating panels restored simultaneously in-room** — 95 modules do
   `position:fixed`+`document.body.appendChild`; 84 auto-load. `room-ui-gate.js` (`:29-55`) is a
   MutationObserver sledgehammer that HIDES all body-level fixed panels outside a room and RESTORES all
   84 on room entry. It solves the LEAK onto landing/dashboard, but in-room it un-hides the whole pile —
   it treats the symptom, not the disease. Every new panel must also be hand-added to a static CSS gate
   (`index.html:92-127`, ~22 named ids) — doesn't scale.
4. **29/45 scapes have NO VR entry + no shared chrome.** worlds/skygraph/loom/TARS1/dreamballs/noda/
   theater have no XR way-in (violates the scape-wiring checklist). Each scape rolls its own topbar/panel
   CSS or has none.
5. **DESIGN.md contract unenforced.** It names a z-index LADDER (`--z-ground 0 … --z-hud 40 / --z-panel
   200 / --z-overlay 1000 / --z-toast 4000 / --z-summon 9000`, MAX-INT banned) — used in exactly ONE file
   (scape-shell.js). `design-tokens.css` loaded by 2/45 scapes; `theme-override.js` by 0 scapes.
   z-index ≥ 99999 appears 58× across ~20 scrambled values (99996×42, 99999×30, 99995×21…). 3
   unreconciled palettes hardcoded (forge orange #f5792a ×43, scape cyan #6fd8ff ×71, GitHub-dark set).
6. **The forge is a file-level monolith (3626 lines, 295 ids, 118 onclicks) — but its UI CORE is the
   best pattern in the codebase.** `FORGE_PANELS` (`:2175`) is a declarative registry
   `{id,label,surfaces:['dom','world','overlay']}` driving a real Panel Composer: Save/Restore/Reset
   whole-HUD layout (clampPos, localStorage), overlap-check + auto-arrange repulsion solver, per-panel
   show/hide+opacity, surface tags (🖥/🥽/🪟), runtime `registerForgePanel()`. Kept to 5 declared panels
   it NEVER has the 84-panel problem — because ONE registry knows them all.

## The cure — ONE UI shell, many scapes (mirrors the loom's ONE node model)

Two seeds already exist:
- **`ScapeShell`** (`public/farmforge/lib/scape-shell.js`, 73 lines) — a `.scape-ui` topbar (⌂/title/
  status) + `toast()` + a collapsible `panel()` factory, and the ONLY code using the DESIGN.md z-ladder.
  Adopted by 7/45 scapes. It has the CHROME.
- **`FORGE_PANELS` + Panel Composer** — the registry + layout management. It has the PANEL-MANAGEMENT.

**The move:** fold FORGE_PANELS' registry/composer INTO ScapeShell so `ScapeShell.registerPanel()` is the
one API — chrome + panel-management unified — then make that the shell every scape (and eventually the
main room's 84 panels) registers through. One z-ladder, one save/restore, one auto-arrange, one composer.
The `room-ui-gate.js` sledgehammer retires once the registry knows its own panels.

## Phased plan — reversible, removes NOTHING (CLAUDE.md law)

- **UX0 — measure & fence.** `?debug=modules` flag logging which of the 118 actually mount UI this
  session; a bd issue per confirmed-dead group. Ground truth before touching loads. SAFE/additive.
- **UX1 — stop the experimental bleed (finally do plan step 1), reversibly.** Gate the ~30 experimental/
  dm/scape-*/alphabet modules behind a `window.__DOJO_EXPERIMENTAL` flag (default off) instead of
  deleting — one `if` around their `<script>` injection or a `?exp=1` opt-in. Cuts in-room load 118→~40.
  Highest leverage / lowest risk. **Touches the main-room index.html (Merlin-shared, 118 tags) — needs
  master's go-ahead + careful per-module classification first.**
- **UX2 — merge duplicate groups behind the survivor's API (shim, not delete).** Each loser becomes a
  thin delegate to the keep (the-one-camera/room-hud-bar/panel-factory/perf-suite/scene-inspector/
  floor-system/spatial-audio). Live collisions → 1-per-group; every old entry point still resolves.
- **UX3 — unify the shell.** Merge FORGE_PANELS registry/composer into ScapeShell; expose
  `registerPanel()`; migrate the 84 in-room panels to register through it. room-ui-gate retires.
- **UX4 — enforce the contract.** Load design-tokens.css + theme-override.js from the shell so every
  scape gets tokens free. Archimedes/lint check failing on raw `z-index:`≥100 + hardcoded hex in new
  scape UI (DESIGN.md:43 already names Archimedes the enforcer). Backfill VR entry into the 29 scapes.

## Constraints / laws
- **Remove NOTHING** (CLAUDE.md) — flags + shims, no deletes; each phase independently revertible.
- **The main-room index.html load list is the riskiest surface** (production room, Merlin-shared,
  118 tags) — UX1 needs master's eyes + a careful per-module classification pass, NOT an unattended edit.
- **Discuss CORE-vs-OFF with the teammate** (their modules) before any trim — the June plan's own rule.
- Ties: `[[open-design-ingest]]` (DESIGN.md z-ladder + tokens), `[[2026-06-20-room-dock]]`,
  `[[composable-ui-xhardware]]` (the forge surfaces model → surface tags), `[[system-loom]]` (same
  "one spine, un-unified rest" shape), `[[state-of-the-system]]`, MODULE-INVENTORY.md.

**One line:** the client has 118 modules + 84 floating panels + 8 live duplicate groups + a 20-value
z-index scramble, and the fix isn't deletion — it's giving the 84 panels ONE registry (fold FORGE_PANELS
into ScapeShell) and gating the ~30 experimentals behind a flag, both reversible; the cure already ships
in 7 scapes, it just needs to become the default.
