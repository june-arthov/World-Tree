# 15 — THE SELF-UPGRADING LOOP (combine the tested stacks → heartbeat → upgrade)

Juna's weave: *combine what we tested (the dev cornerstones of communication test loops) +
a universal VR hand R&D test loop + BOOP scanning wishlists + a devterm heartbeat that
auto-pulls wishes & analysis → and from that, keep upgrading the stable stacks (tools, edit
modes).* This is the engine that makes the System Tree upgrade **itself**, safely.

## The shape (one turn of the wheel)
```
   ┌──────────────────────────────────────────────────────────────┐
   │  1 CORNERSTONES   prove the comm + hand stacks still hold      │
   │        ↓          (comm-tests 9/9 · lib self-tests 44 · 🧪)    │
   │  2 HEARTBEAT      devterm pulls wishes + Percy analysis         │
   │        ↓          (timed; never edits code)                    │
   │  3 BOOP           sort wishes → quest board → next quest        │
   │        ↓          (data-only curator)                          │
   │  4 BUILD (hand)   pick ONE quest, build on the stable stack     │
   │        ↓          (safe-restart + verify)                      │
   │  5 RE-PROVE       cornerstones + 🧪 again → commit              │
   └───────────────────────────── loop ──────────────────────────────┘
```
**Law:** the loop *points and proves*; a human/builder hand does the editing. Nothing here
auto-edits production code. (CLAUDE.md + DREAMBALL-LOOP discipline.)

## ═══ GROUNDED — every piece already exists ═══
- **Communication cornerstones (NEW, stable).** `tools/comm-tests.js` — 9/9: auth/join · chat ·
  object add/remove/update · follow · summon · ready-check · online beacon · 8+ capacity. Plus
  `lib/selftest.js` (44, the net contract) + `lib/scapecheck.js` (in-scape) + `lib/verify.js`
  (in-world 🧪). The tested loops, combined + rerunnable.
- **BOOP.** `game-workspace/boop/boop.js` + `server/lib/classify.js` → sorts `/api/wishlist`
  into 7 realms → `quest-board`. Data-only, self-expiring cron.
- **Devterm heartbeat (partial).** The pod already has 🌀 BOOP + 🩺 Percy diagnostic + ★ wish
  (`devterm-mobile.js`). `/api/percy/diagnose` = real ops analysis. Missing: the *timed auto-pull*
  that surfaces "here's what the wishes want + what Percy sees → suggested upgrade."
- **Universal VR hand (partial).** `lib/avatar.js` spectral hands (6-joint pools) + the `xr`
  field `{p,m,h}` + `lib/scapecheck.js` hand-ctrl auto-check on VR entry. Verified rig; no
  universal *test loop* or upgrade path (GLB hands / finger-tracking / lip-sync / IK — the
  `agent-drxr-avatar-rig` backlog) yet.
- **Stable stacks to upgrade.** The 13-lib spine (net·avatar·scapecheck·chat·touch·verify·
  invite·doors·percy·edit·glb·oracle·chime) + edit-mode (`lib/edit.js`).

## ⏭ The ralph plan
- **SL1 — One cornerstone command.** A `tools/cornerstones.sh` that runs, in order:
  `node lib/selftest.js` (44) · `node tools/comm-tests.js` (9) · `./archimedes.sh` (syntax+health).
  One green/red verdict = "the foundation holds." Run before every upgrade. *(cold-verifiable.)*
- **SL2 — Universal-hand test loop.** A `lib/handtest.js` (extends scapecheck): on VR entry, log
  joint count / handedness / tracking-source / pinch, and a 📋 hand-report (like 🧪). Gives the
  hand R&D a measured baseline so each upgrade (GLB → finger-tracking → IK) is provable, not vibes.
  *(self-test cold; live needs a headset.)*
- **SL3 — Devterm heartbeat.** A timed pull in `devterm-mobile.js`: every N min (gated, gentle)
  fetch `/api/wishlist` + `/api/percy/diagnose` + `/api/public/boop` → render a "💓 Heartbeat"
  card: top wishes · Percy flags · next quest · a one-line **suggested upgrade** to a stable stack
  or edit-mode. **Suggests only** — a button drops it as a wish; never edits code. *(verifiable:
  card renders real data.)*
- **SL4 — Wish→stack linkage.** Tag wishes with the stack they touch (net/avatar/edit/doors…) so
  the board groups "upgrades by stack" — the heartbeat can say "edit-mode has 3 open wishes."
  *(classify.js extension; data-only.)*
- **SL5 — Upgrade ritual (the hand).** For a chosen quest: branch → build on the stable stack →
  `./safe-restart.sh` → `tools/cornerstones.sh` + 🧪 → commit. The loop's "build" step, codified
  so every upgrade re-proves the cornerstones. *(this is the existing discipline, named.)*
- **SL6 — Loop log.** Each turn drops a `poem log` breadcrumb (what proved / built / next) so the
  wheel survives a phone drop — the loop is resumable. *(already how we work; make it explicit.)*

## What stays manual (the safety line)
Heartbeat + BOOP **point**; cornerstones **prove**; the **builder's hand** edits with
safe-restart + verify. No auto-commit, no auto-edit, no production surprises. The loop's job is to
make the *next right upgrade obvious and the foundation re-checkable* — fast, honest, every cycle.

Scrolls: `tools/comm-tests.js`, `lib/{selftest,scapecheck,verify,avatar,edit}.js`,
`game-workspace/boop/`, `server/lib/classify.js`, `devterm-mobile.js`, `DOJO-RND.md`
(the self-upgrading loop), `DREAMBALL-LOOP.md` (the heartbeat), `agent-drxr-avatar-rig`.
