# ch01 — The Headless Browser Traps
*Five traps, five hours, one chapter. Each is exactly as it bit on 2026-07-23.*

## 1. rAF throttling — the loop you can't schedule
Headless Chrome decides a page is idle and throttles `requestAnimationFrame` to ~0.5–4 fps, or pauses it entirely. Observed live: forge 1 frame/2s, dreamfield 4 frames/2s, on the same box minutes apart.

**Bite**: a feature that releases a uniform when a node hides worked from the render loop, but the loop didn't tick inside the test's 400ms window — fail, pass, fail, at random.

**Fix**: expose the tick the loop calls as a hook and call it directly:
```js
// page:  get fxDriven(){...}, tickFx:()=>tickEffectNodes(), tickBots:()=>tickBots(0.016)
// check: fxNode.visible = false; __forge.tickFx(); assert(uniform === 0);
```
The FEATURE must be loop-driven (real browsers tick 60fps). The CHECK must drive the clock itself.

**Sibling trap**: `renderer.setAnimationLoop` is equally throttled. And framecheck's rAF-gated sampler hangs forever when rAF starves — see §5.

## 2. The suspended boot — no error, no page
The forge's engine module begins `if (window.__gate) await window.__gate;` — a top-level await for a human gesture. In headless, the module **suspends**: no exception, no console error, and every `window.__*` hook the module would have set reads `undefined`. It looks like a catastrophic boot failure; it's just a closed door.

**Bite**: `window.__forge === undefined`, zero pageerrors, module syntax-checks clean. Chased a phantom "my edit broke boot" before finding the await at line 1093.

**Fix**:
```js
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip','1'); } catch(e){} });
await page.goto(url);
// belt-and-braces: click the enter button too
```

## 3. Canvas readback cost (swiftshader physics)
`ctx.drawImage(webglCanvas)` + `getImageData` forces a full pipeline flush and CPU readback. On a scene with 260+ objects, full post chain (bloom, SSAO slot, camfx), at 1280×800, on software GL: seconds per readback. This is not throttling — it's the bill.

**Fix**: accept it and budget for it (§5). Downsample in-page (framecheck reads 64×64), sample few frames, and never read back inside a hot loop you also time-assert on.

## 4. Selector inclusion lies
`el.textContent.includes(s)` is true for the element AND every ancestor. `cards[cards.length-1]` returned the page wrapper; `querySelector('button')` inside it found nothing.

**Fix**: select the specific element by its unique trait, walk UP with `.closest()`:
```js
const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('pin this annotation'));
const card = btn && btn.closest('div');
```

## 5. The 180s wall — protocolTimeout
Puppeteer's default `protocolTimeout` is 180s. A long `page.evaluate` (N rAF-gated samples on a heavy scene) exceeds it and dies with `Runtime.callFunctionOn timed out` — **while the scape is perfectly LIVE**. framecheck errored 3× on a healthy forge before this landed:

```js
puppeteer.launch({ ..., protocolTimeout: 420000 });   // fxnode/bot/ink-checks + framecheck all carry this now
```
Tell-tale: the error names `Runtime.callFunctionOn` — that's the budget, not your page.

## 6. Cache-version pins (bonus)
Pages pin libs with `?v=N` query tags. If your edit doesn't show in the served page: check the file on disk (`grep`), check what the server serves (`curl | grep`), and bump the tag if the page pins an old one. Two of today's "my code vanished" mysteries were a stale tag and a teammate's overwrite — grep both ends before anything else.
