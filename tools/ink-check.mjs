// ink-check.mjs — live E2E of the Pointing Hand P1 on /dreamfield/:
// draw synthetic ink → 👁 perceive (REAL vision call through /api/dreamfield/perceive)
// → draft note card appears → pin → leaf posted + pinned card + Lens organ.
// Also verifies the forge mount exposes Inkline.
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 420000 });
const steps = [];
const ok = (name, cond, extra) => steps.push({ name, pass: !!cond, extra });

// ── dreamfield: the full P1 loop ──
const page = await browser.newPage();
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 250)));
await page.setViewport({ width: 1280, height: 800 });
await page.goto(BASE + '/dreamfield/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await new Promise(r => setTimeout(r, 3000));
await page.evaluate(() => {
  const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
    .find(el => /enter|take a seat|start|forge|cockpit|dream/i.test(el.textContent || ''));
  if (b) b.click();
});
await new Promise(r => setTimeout(r, 12000));   // dreamfield boots heavy (NASA textures)

const boot = await page.evaluate(() => ({ inkline: !!window.Inkline, lens: !!window.FieldLens }));
ok('Inkline mounted on dreamfield', boot.inkline);
ok('FieldLens present', boot.lens);

// draw a synthetic circle over the earth
const drew = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  window.Inkline.toggle(true);
  await sleep(200);
  const cv = [...document.querySelectorAll('canvas')].find(c => c.style.zIndex === '9400');
  if (!cv) return { canvas: false };
  const cx = innerWidth / 2, cy = innerHeight / 2, R = 90;
  const ev = (type, x, y) => cv.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, bubbles: true, pressure: 0.8 }));
  ev('pointerdown', cx + R, cy);
  for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.18) { ev('pointermove', cx + Math.cos(a) * R, cy + Math.sin(a) * R); await sleep(12); }
  ev('pointerup', cx + R, cy);
  await sleep(400);
  return { canvas: true, strokes: window.Inkline.count() };
});
ok('ink canvas found', drew.canvas);
ok('circle drawn → stroke lives', drew.strokes > 0, 'strokes=' + drew.strokes);

// the real perception (kimi-k3 vision — reasoning models take a while)
const t0 = Date.now();
await page.evaluate(() => window.Inkline.perceive());
const seen = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 75; i++) {   // up to ~150s
    await sleep(2000);
    if (window.Inkline.lastPerception) return { ann: window.Inkline.lastPerception, draft: window.Inkline.draftOpen() };
  }
  return { ann: null, draft: window.Inkline.draftOpen(), toast: document.body.textContent.match(/👁[^\n]{0,80}/)?.[0] };
});
const secs = Math.round((Date.now() - t0) / 1000);
ok('vision returned an annotation (' + secs + 's)', !!seen.ann, seen.ann ? JSON.stringify(seen.ann).slice(0, 220) : ('toast: ' + (seen.toast || 'none')));
ok('draft note card opened', seen.draft);

if (seen.ann) {
  const card = await page.evaluate(() => {
    const pinBtn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('pin this annotation'));
    const c = pinBtn ? pinBtn.closest('div') : null;
    return { found: !!c, hasTarget: !!(c && c.textContent.includes('target')), hasPinBtn: !!pinBtn };
  });
  ok('card anatomy: PERCEIVED + rows', card.found && card.hasTarget);
  ok('card has 📌 pin action', card.hasPinBtn);

  // pin it — real leaf on the trunk
  const pinned = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('pin this annotation'));
    if (!btn) return { pinned: -1, organs: [] };
    const inp = btn.closest('div').querySelector('input');
    if (inp) inp.value = 'ink-check self-test pointing';
    btn.click();
    for (let i = 0; i < 25; i++) { await sleep(400); if (window.Inkline.pinnedCount() > 0) break; }
    return { pinned: window.Inkline.pinnedCount(), organs: window.FieldLens ? FieldLens.organs() : [] };
  });
  ok('pin → annotation pinned', pinned.pinned === 1, 'pinned=' + pinned.pinned);
  ok('📌 Annotations organ in the Lens', pinned.organs.includes('notes'), pinned.organs.join(','));
}

// ── forge: the mount line exposes Inkline ──
const f = await browser.newPage();
await f.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip', '1'); } catch (e) {} });
await f.goto(BASE + '/forge/', { waitUntil: 'domcontentloaded', timeout: 30000 });
await new Promise(r => setTimeout(r, 10000));
const fm = await f.evaluate(() => ({ inkline: !!window.Inkline, btn: !![...document.querySelectorAll('div')].find(d => d.textContent === '✍' && d.title && d.title.includes('Pointing Hand')) }));
ok('Inkline mounted on /forge/', fm.inkline);
ok('✍ button present on /forge/', fm.btn);

console.log(JSON.stringify(steps, null, 1));
await browser.close();
const fails = steps.filter(s => !s.pass);
console.log(fails.length ? `\n✗ ${fails.length} FAIL` : '\n✓ ALL PASS');
process.exit(fails.length ? 1 : 0);
