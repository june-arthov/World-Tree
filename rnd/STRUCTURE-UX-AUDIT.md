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

---

## UX1 CLASSIFICATION — the reviewable per-module list (2026-07-13, evidence-based)

Master asked to find "slop / experiments that went nowhere that can be audited, mixed, finished, united."
This is the concrete sort of all 142 `public/js` files, from ground truth (which load in `index.html`,
which mount an in-room panel, which are referenced anywhere). **READ-ONLY — no file moved, no `<script>`
gated. Gating/attic waits for master's go on this list (index.html is Merlin-shared production).**

Counts: **142 files** = 118 auto-load + 24 never-load. Sorted into 6 buckets:

### A. CORE-KEEP — 43 (the shipping spine; leave loading)
`app upload-tool upload-super room-dock room-hud-bar room-layout room-sharing room-export room-ui-gate
room-chat-v3 the-one-camera panel-factory jelly-panels jelly-forge jelly-outliner scene-inspector
wireframe-select floor-system physics-engine vr-system voice-proximity spatial-audio p2p-network
navmesh-pathfinder speech-bubbles sovrian-npcs sovrian-spawner bot-swarm game-loop-quest wishing-tree
wishlist-pipeline task-status-bar deep-ai theme-override visual-settings mode-system perf-suite
portal-system terminal-panel timeline galactic-topbar first-build-guide df-settings scape-classification`

### B. EXPERIMENTAL / went-nowhere — ~74 (GATE behind `window.__DOJO_EXPERIMENTAL`, default off)
The bleed. 39 of these mount a floating panel in-room = the actual clutter. Total ~657KB.
- **alphabet-soup builders:** `dm2-dm4 dm5-dm7 dm8-dm10 g1-g5 h1-h5 j1-j5 k1-k5 f1-f3 f1-f5 ux3-ux5
  ux6-ux10` (12 — auto-generated experiment bundles, all mount UI)
- **lore scapes:** `scape-library scape-myscape scape-s3s4s5 scape-s7s8a1 scape-s9-memory
  scape-s10-dialogue scape-s13-federation scape-x17x20 scape-hover-props` (9)
- **duplicate/niche systems:** `axiohm-meters dreamseed-registry morton-index crdt-webgpu pub-eco
  persona-card spring-engine gaussian-shader gaussian-splat-loader splat-tools heven-optimizer
  focus-mode sky-achieve-inv jelly-environment anim-terrain-social floor-object-map history-tab
  npc-bots bot-possession composable-ui` (20)
- **lore/portal/bot experiments:** `alethia-torch crystal-portal door-garden first-contact fork-scape
  hyper-sigil identikey-rite myscape-sanctuary priority-star raytrace-interact eevee-look
  dingdong-glass-orb dingdong-launcher bot-autonomy bot-spawner cross-world-bots bleevr-upload-bridge
  portal-trigger-system ui-mode-toggle` (19)

### C. WENT-NOWHERE / bundles — 8 (subset of B, the clearest slop; safe first gate)
`clean-i5 quick-upgrades ultrawork-10 ultrawork-bundle ultrawork-final ralph-upgrade-bundle
s11-merlin-bundle portal-transition-fix` — one-shot "upgrade/final/fix" dumps, superseded, no unique
owner. These are the cleanest "experiments that went nowhere" — gate these first, lowest risk.

### D. DEAD — 24 files (never loaded; ATTIC candidates, 292KB)
Exist in `public/js` but NO `<script>` tag loads them. **21 unreferenced anywhere = zero-risk to attic:**
`aa-ee eee-iii ff-jj jjj-nnn kk-oo l1-l5 m1-m5 n1-n5 o1-o5 ooo-sss p1-p5 pp-tt q1-q5 r1-r5 s1-s5 t1-t5
ttt-xxx u1-u5 v1-z5 yy1-cc3 zz-ddd`. **3 HELD (referenced, verify first):** `module-loader` (known
disabled but 1 ref), `myscape` (12 refs — likely substring-matches scape-myscape etc.), `pirate-radio`.

### E. DUPLICATE GROUPS — 8 live collisions (UX2: shim losers to survivor's API, don't delete)
| group | KEEP (survivor) | shim/delegate the rest |
|---|---|---|
| cameras (5) | `the-one-camera` | cam-switcher, camera-transitions, scene-transitions, hudl-master |
| menu bars (5) | `room-hud-bar` | menu-bar-clean, galactic-topbar, mode-system, ui-mode-toggle |
| panel frameworks (4) | `panel-factory`→ScapeShell | jelly-panels, composable-ui, room-dock |
| perf (2) | `perf-suite` | heven-optimizer |
| scene-analyze (3) | `scene-inspector` | (2 experimental analyzers) |
| floor (2) | `floor-system` | floor-object-map |
| audio (3) | `spatial-audio` | (2 in forge/farm) |

### F. FINISH / UNITE — the "mixed/finished/united" the master asked about
- **UNITE:** fold forge `FORGE_PANELS` registry+composer INTO `ScapeShell` (UX3) → one `registerPanel()`
  API, retires the `room-ui-gate` sledgehammer. The cure exists in 7/45 scapes; make it default.
- **FINISH:** the lore scapes (`scape-s*` dialogue/federation/memory) are half-built surfaces — either
  wire them into the loom as real nodes or attic; don't leave them auto-loading unfinished.
- **MIX:** the 3 DreamBall formats (catalogue/harvest/signed) → ONE fingerprint (SL6, quested).

### Net effect of the plan (all reversible, removes nothing)
in-room module load **118 → ~43** (gate B+C); `public/js` file count **142 → 118** (attic D);
live duplicate groups **8 → 0** (shim E); floating panels get ONE registry (unite F).

**Order of least → most risk (each independently revertible):**
1. ✅ **DONE [3b3bccf]** — attic'd the 21 dead (D) → `_attic/dead-modules-2026-07-13/`. public/js 142→121.
2. ✅ **DONE [4788d57]** — gated the **whole 63-module experimental tier** behind
   `window.__DOJO_EXPERIMENTAL` (default off; opt-in `?exp=1`), NOT just the 8 bundles. A dependency
   scan proved the 8 bundles are entangled (experimental modules hard-ref each other unguarded), so the
   safe unit is the whole tier. `src`→`data-exp-src` + one loader; reversible. In-room load **118→55**,
   panels **~84→42**. Real-browser proof: flag-off vs flag-on(?exp=1) → **0 new errors** (13 fewer,
   actually — the tier spewed CSP/CORS spam). portal-transition-fix kept loading (live fix).
3. 🔄 UX2 — consolidate the duplicate groups. **Perf + Floor already resolved by step-2 gating**
   (1 live each). **Cameras + Menu-bars: safe subset DONE [d8e5884]** — an architecture scan showed
   most "duplicates" aren't rivals, so: GATED cam-switcher (abandoned debug, hijacks OrbitControls +
   auto FOV-test, no consumers) + menu-bar-clean (superseded by galactic-topbar, consumer null-guards);
   FIXED galactic-topbar to stop hiding the live #room-hud-bar (tug-of-war flicker). KEPT
   camera-transitions/scene-transitions/mode-system (real consumers, not dupes). **Remaining UX2:**
   hudl-master camera/render shim (has live `_hudl` dependents — delegate its FOV/render hook to the
   survivor + eevee; needs live-room camera test), and the panel-frameworks group
   (panel-factory vs jelly-panels vs room-dock).
4. ⏳ UX3 — unite FORGE_PANELS→ScapeShell (F). The structural payoff, most care.
   *(Follow-up: classify the ~12 borderline "other/lore" modules left loading; maybe an in-room
   experimental on/off toggle so users opt in without editing the URL.)*
