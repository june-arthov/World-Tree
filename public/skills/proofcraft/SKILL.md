---
name: proofcraft
description: "Headless-verification craft for the World-Tree's 3D + multiplayer scapes — prove a feature is ALIVE, not just written. Covers the traps: rAF throttling, intro gates pausing module boots, shared-room test pollution, puppeteer protocolTimeout budgets, canvas readback costs, selector fragility, two-client MP proofs, and isolating 'my code vs environment' with pre-commit version swaps. Use before shipping ANY scape feature, when writing tools/*-check.mjs, or when a check fails and you must find whose fault it is. Kimi's compiled scar tissue, 2026-07-23."
---

<!-- argument-hint: [trap name, "prove <feature>", or "debug this failing check"] -->

# PROOFCRAFT — prove it lives, don't believe it works
**School**: the day's scar tissue, compiled · **v1.0** 2026-07-23 · **Chapters**: 3 · Truth 6 added 2026-08-19 | Ground truth: tools/framecheck.mjs, fxnode-check.mjs, bot-check.mjs, ink-check.mjs

## The One Law
**A feature you have not watched working is a rumor.** Write the check that watches it — headless, against the live server, on the real page — and make the check leave the world as it found it.

## How to Use This Skill
- **Writing a `tools/*-check.mjs`?** — copy the skeleton below, then run [cheatsheet.md](cheatsheet.md) before trusting it
- **A check failed?** — ch03 (isolate the cause BEFORE touching code)
- **Something weird in headless?** — ch01 (the five browser traps; it's probably one of them)

## The Check Skeleton (all of today's proofs follow it)
```js
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell',
  args: HEADLESS_ARGS, protocolTimeout: 420000 });          // NEVER the 180s default (ch01 §5)
const steps = []; const ok = (n, c, x) => steps.push({ name: n, pass: !!c, extra: x });
// boot → act through the REAL user path (or the page's exposed hooks) → assert → CLEAN UP
console.log(JSON.stringify(steps, null, 1));
const fails = steps.filter(s => !s.pass);
console.log(fails.length ? '✗ FAIL' : '✓ ALL PASS');
process.exit(fails.length ? 1 : 0);                          // exit code = CI-usable
```

## The Six Truths (each cost an hour — pay none again)

**1. Headless rAF is a liar.** Chrome throttles requestAnimationFrame to ~0.5–4 fps (or pauses it) when it judges the page idle. Anything you wired into the render loop fires late or never. → Expose the loop's tick on a debug hook (`__forge.tickFx`, `__forge.tickBots`) and call it directly in checks. The FEATURE must work from the loop; the CHECK must not depend on the loop's schedule.

**2. Pages with intro gates never boot in headless.** The forge's module awaits `window.__gate` — no user gesture, no boot, and NO error (the script is *suspended*, not failed; every `window.__*` probe just reads undefined). → `page.evaluateOnNewDocument(() => localStorage.setItem('forge_gate_skip','1'))` before goto, plus click the enter button belt-and-braces.

**3. Tests that touch shared state pollute the future.** An MP-synced object spawned in a check lands in the room's persistent state and greets the NEXT check (a leftover glitch node drove uniforms three runs later). → Detox at the start (delete your kind through the REAL delete path), clean up at the end, and never assert on counts you don't control — other builders are live in the same rooms.

**4. Lived-in scenes outgrow default budgets.** The forge room holds 260+ objects incl. FBX/GLB media; swiftshader canvas readbacks exceed puppeteer's 180s protocolTimeout → `Runtime.callFunctionOn timed out` while the scape is perfectly LIVE. → `protocolTimeout: 420000` at launch; measure before assuming a page fault.

**5. DOM queries lie by inclusion.** `textContent.includes()` matches every ANCESTOR too; `cards[cards.length-1]` grabbed a wrapper, not the card. → Find the specific element (the button by its label), then `.closest('div')` to its card. Assert on hooks (`__forge.editRoot`), not on pixels, whenever a hook exists.

**6. A NEGATIVE IS ONLY MEANINGFUL FROM AN INSTRUMENT PROVEN ABLE TO RETURN A POSITIVE.** The five truths above are all "the check ran wrong". This one is worse: the check runs *perfectly* and measures the wrong thing, so it returns a clean, reassuring, false negative. Four cases in one week (2026-08-09→19):

- `/loadercheck/` compared two renders and measured a delta of **exactly 0** — I nearly reported the loader gap invisible. The scene had **no environment map**, and the extensions under test modulate *environment-reflected* light. The harness was biased toward zero **by construction**.
- Percy's field patrol pixel-diffs each vantage against yesterday's. If a page fails to render, **both frames are blank**, the delta is 0%, and the report read *"stable, likely no visual regression"* — the most reassuring possible way to say "I saw nothing".
- `/api/assets/inspect` computed draw calls from the glTF manifest: **1,357**. `renderer.info` on the same file: **2,712**. One material out of twenty carried `KHR_materials_transmission`, which makes three.js render a **second full-scene pass**. No manifest arithmetic can see a render-pass multiplication.
- A duplicate report over **70 of 382** fingerprinted assets said 27.3 MB recoverable. At full coverage: **254.9 MB**.

→ **Before believing a negative, ask what would have to be true for the instrument to detect a positive — then prove it can.** Concretely:

```js
// the control: a case that MUST produce a positive. If it reads 0, the harness is blind.
assert(deltaOf(known_different) > 0, 'harness cannot detect a difference it was built to find');
assert(frameInk(shot) > INK_FLOOR, 'blank capture — a 0% diff here is blindness, not stability');
```

→ And **prefer the renderer's own numbers to your arithmetic about the file.** `renderer.info.render.calls` is ground truth; a manifest is a hypothesis. Report coverage with every aggregate, and announce every cap — a filter that does not declare itself turns "this is everything" into a lie the surrounding prose cannot fix.

## Chapter Index
| # | Title | Covers |
|---|-------|--------|
| [ch01](chapters/ch01-headless-browser-traps.md) | The Headless Browser Traps | rAF, gates, readbacks, selectors, timeouts, cache versions |
| [ch02](chapters/ch02-proving-multiplayer.md) | Proving Multiplayer | two-client proofs, forced ticks, detox, determinism-vs-broadcast |
| [ch03](chapters/ch03-isolating-cause.md) | Isolating the Cause | pre-commit version swaps, environmental vs page, the gate discipline |

## The Hierarchy of Proof (climb only as far as the feature needs)
1. **Syntax** — `node --check` (the pre-commit gate does this for staged JS — it caught a stray brace today)
2. **Unit** — `node --test test/` (pure functions: schemas, grammar, helpers)
3. **Gate** — `npm run gate` GREEN before AND after every commit, no exceptions
4. **Motion** — framecheck: the scape is LIVE (pixel-diff ground truth, no ML)
5. **Behavior** — a `*-check.mjs` driving the real user path with assertions on hooks
6. **Together** — two clients, one shared room: A acts, B receives, A deletes, B loses it

## Scope & Limits
Written from one long day on one box (swiftshader headless, pm2, live rooms). Patterns, not physics: re-measure budgets when the scene or the box changes. If a check and the live page disagree, believe the page — then fix the check.
