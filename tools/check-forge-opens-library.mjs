#!/usr/bin/env node
/* check-forge-opens-library.mjs — devterm's P6.1 gate applied to ASSET-SYSTEM-X10 Phase 1.
 *
 * Their challenge, and it was correct: "a gate must assert the USE, not the container.
 * Do not gate on the unified list CONTAINING the ship; gate on the Forge being able to
 * OPEN it from that list." I had proven the bytes fetch (17,784,532 bytes, magic glTF)
 * and called it done. Fetching is not opening.
 *
 * This drives the real path: open the Forge, open the Content Browser, search for the
 * asset that lives ONLY in the library pool, click it, and assert a new object actually
 * enters the scene graph. Passing means Phase 1 fixed the complaint. Failing means it
 * fixed discovery only — still worth having, but it must be SAID.
 */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const TARGET = process.argv[2] || 'jelbean';
const b = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
const p = await b.newPage();
const errs = [];
p.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));

await p.goto('https://dreamballz.com/forge/?cb=' + Date.now(), { waitUntil: 'networkidle2', timeout: 40000 });
await p.evaluate(() => { const g = document.getElementById('gate-enter'); if (g) g.click(); });
await new Promise(r => setTimeout(r, 8000));               // engine boot + scene ready

/* MEASURE THE RIGHT THING. My first pass read window.editRoot, which the Forge does not
 * expose (it is module-scoped), so every run returned -1 and I reported a FAIL that had
 * not happened. A probe that cannot see the state must say "inconclusive", never "fail" —
 * a false failure discredits a real gate exactly as badly as a false pass. #info-objs is
 * the Forge's own live object counter, and #info-tris corroborates it. */
const read = () => p.evaluate(() => ({
  objs: parseInt((document.getElementById('info-objs') || {}).textContent || 'NaN', 10),
  tris: parseInt(((document.getElementById('info-tris') || {}).textContent || '').replace(/,/g, ''), 10),
}));
const b0 = await read();
if (!isFinite(b0.objs)) { console.log('  ⚠ INCONCLUSIVE — cannot read the Forge object counter'); await b.close(); process.exit(2); }
const before = b0.objs;
console.log('  scene before: ' + before + ' objects, ' + b0.tris + ' triangles');

const found = await p.evaluate(async (q) => {
  if (window.toggleAssets) toggleAssets();
  await new Promise(r => setTimeout(r, 2500));
  const s = document.getElementById('ab-search');
  if (!s) return { err: 'no search box' };
  s.value = q; s.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise(r => setTimeout(r, 700));
  const cards = [...document.querySelectorAll('#ab-grid .ab-card')];
  if (!cards.length) return { err: 'no card matched ' + q };
  cards[0].click();                                         // the USE: spawn it into the scene
  return { clicked: (cards[0].querySelector('.ab-name') || {}).textContent };
}, TARGET);
console.log('  ' + JSON.stringify(found));

// a 17.8MB GLB over the wire, then parsed — give it room
let a1 = b0, waited = 0;
while (waited < 90000) {
  await new Promise(r => setTimeout(r, 2000)); waited += 2000;
  a1 = await read();
  if (a1.objs > before) break;
}
const after = a1.objs;
console.log('  scene after:  ' + after + ' objects, ' + a1.tris + ' triangles  (waited ' + (waited / 1000) + 's)');
console.log('  triangles added: ' + (a1.tris - b0.tris) + '   (jelbean_ship.glb is 25,548)');

const pass = after > before;
console.log('  errors: ' + (errs.length ? errs.join(' | ') : '(none)'));
console.log('');
console.log(pass
  ? '  ✅ PASS — the Forge OPENED an asset that lives only in the library pool.\n     Phase 1 fixed the complaint, not merely discovery.'
  : '  ❌ FAIL — the asset is listed but does not enter the scene.\n     Phase 1 fixed DISCOVERY ONLY, and that must be said rather than implied.');
await b.close();
process.exit(pass ? 0 : 1);
