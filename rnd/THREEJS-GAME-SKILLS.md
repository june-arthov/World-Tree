# R&D — threejs-game-skills (majidmanzarpour) — analysis + what we adopt

> Ingested 2026-07-01. Source: https://github.com/majidmanzarpour/threejs-game-skills (MIT).
> A pack of **AI-agent skills** (Claude Code / Codex) that build polished Three.js browser games:
> a **director** skill orchestrates specialists — gameplay-systems, aaa-graphics, ui-designer,
> debug-profiler, qa-release, plus 3D/image/audio generators (Tripo/Gemini/ElevenLabs). Stack:
> **Vite + TypeScript**, GLB/FBX, live demos on Netlify (racing, snooker, dogfight…).

## Verdict: adopt the DISCIPLINE, not the stack
Their engine/tooling does NOT port to us (we're **r128 CDN globals, no build, no TS, guest-WS
multiplayer**; they're Vite+TS single-player with paid asset-gen APIs). Same rule as every prior
ingest — **concepts port, engines don't** (cf. [[node-vr-swisscheese]], [[webxr-sandbox-rnd]],
[[dreamballs-master-keystones]]). What's genuinely valuable is their **evidence-based QA culture**,
which maps onto our exact weak spot: the recurring "proven headless, OWED eyes."

## Best practices worth taking
1. **Director → specialists orchestration.** One entry skill pulls in focused experts. We already
   have this shape (the Council + `/archimedes` + `verify` + `code-review`); their taxonomy
   (gameplay / graphics / ui / debug / qa) is a good lens for future skills.
2. **Evidence before "done" (their strongest idea).** Never claim complete on a static scene or
   placeholder cubes. Require: build passes · console clean · **canvas non-blank pixels** ·
   desktop+mobile viewport · interaction check on the main path · **perf snapshot** when
   graphics change · UI text-fit / safe-area / touch-target · a **visual scorecard**. This is the
   headless-verification muscle we lack.
3. **Perf budgets as first-class.** Draw-call + triangle + texture-memory budgets, checked, not
   vibes.
4. **Mobile discipline.** Safe-area insets, touch-target sizing, text-fit — matters because Juna
   drives from a phone.
5. **Procedural fallback when asset-gen keys are absent.** We already do this (canned/placeholder).

## What we REFUSE / defer
- Vite/TS scaffold, `npx skills add`, the paid generators (Tripo/Gemini/ElevenLabs) — off-stack.
- **A headless browser (Playwright/puppeteer/chromium) is NOT installed** and installing one on
  the production VPS is a heavy, semi-irreversible infra change — do NOT add unprompted. Their
  `inspect-threejs-canvas.mjs` (Playwright screenshot + non-blank pixel check) is the ideal way to
  actually close our eyes-gap headlessly; **flagged as an R&D proposal pending Juna's OK** (would
  let CI/agents verify "scene renders, zero Uncaught" without a human). Until then we use the
  in-page proxy below.

## ✅ IMPLEMENTED this pass (in-stack adoption of #2 + #3)
`lib/scapecheck.js` gained a **perf/visual scorecard** (`ScapeCheck.scorecard(renderer.info)`,
pure + unit-tested) surfaced on the 🩺 diagnostics chip + detail panel:
- **draw calls · triangles · textures · geometries** — a live perf snapshot (their "perf budget").
- **⚠blank** — presenting/loaded but **0 triangles** = a blank/placeholder scene (their "canvas
  non-blank", done in-page via `renderer.info.render.triangles` instead of pixel readback — no
  headless browser needed). Logs a console warning too.
- **⚠draws** — >800 draw calls = runaway budget signal; turns the chip red.
Opt-in per scape via `getInfo:()=>renderer.info`; wired into roundtable/ballroom/starseed/
dreamballforge/ballroomdevterm. Backward-compatible (no scorecard if `getInfo` absent).

## ✅ IMPLEMENTED (2) — the headless eyes-pass
`tools/eyecheck.mjs` (`npm run eyecheck [scape…]`): drives the **already-installed** system
chromium (`/usr/bin/chromium`) via `puppeteer-core` (devDep, no browser download) to load each
scape, click ENTER, run the loop, and report a human's first checks — zero Uncaught/pageerror/
our-origin-404s (favicon + external CDNs ignored) + the scorecard (canvas present, triangles>0,
no ⚠blank). Dev-only, on-demand, read-only, NOT in the commit gate. **First run immediately caught
a real `voiceOn is not defined` ReferenceError in 6 scapes** (status() read a var that became
private to voice.js) — fixed. Composer scapes (lens/bloom) read ~1 triangle via renderer.info's
final pass, so scapecheck now tracks the per-window PEAK; eyecheck treats triangles>0 (not the
exact count) as non-blank. This is the biggest single dent in the "OWED eyes" debt.

## Next candidates (not yet built)
- Extend eyecheck: **screenshot artifacts** + a Playwright-style visual diff; run it across ALL scapes.
- A **"visual scorecard" pass in `/archimedes`** — before a premium/visual claim, require the
  scorecard be non-blank + within budget (encode their "no unverified screenshots" rule).
- Mobile safe-area/touch-target audit of the tool bars.
