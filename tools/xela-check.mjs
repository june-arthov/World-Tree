// xela-check.mjs — prove the ship's front doors:
// /xela/ hub shows her current body + lineage; /field/ orb card opens (sail/forge/overlay/poem);
// the forge overlay boots past the gate via embed=1.
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 420000 });
const steps = [];
const ok = (name, cond, extra) => steps.push({ name, pass: !!cond, extra });

// ── 1. the /xela/ front door ──
const hub = await browser.newPage();
await hub.goto(BASE + '/xela/', { waitUntil: 'domcontentloaded', timeout: 30000 });
await new Promise(r => setTimeout(r, 4000));
const h = await hub.evaluate(() => ({
  status: document.getElementById('status').textContent,
  forgeHref: document.getElementById('d-forge').href,
  rows: document.querySelectorAll('#lin .row').length,
  doors: document.querySelectorAll('.door').length,
}));
ok('hub: current body named', /current body:/.test(h.status), h.status.slice(0, 90));
ok('hub: forge door points at a scene', /\/forge\/\?scene=[a-f0-9]{8}/.test(h.forgeHref), h.forgeHref);
ok('hub: lineage rows present', h.rows > 5, 'rows=' + h.rows);
ok('hub: three doors', h.doors === 3, 'doors=' + h.doors);

// ── 2. the field orb card + forge overlay ──
const page = await browser.newPage();
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 800 });
await page.goto(BASE + '/field/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await new Promise(r => setTimeout(r, 14000));

const f = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const r = { orb: false };
  // find her orb through the registry-loaded balls
  let orb = null;
  (window.__field.scene).traverse(o => { if (/xela/i.test(o.userData && o.userData.name || '')) orb = o; });
  if (!orb || !window.__xelaCard) return r;
  r.orb = true;
  window.__xelaCard(orb);
  await sleep(400);
  const card = [...document.querySelectorAll('.hudl-panel')].find(d => d.textContent.includes('the ship who wakes'));
  r.card = !!card;
  r.doors = card ? [...card.querySelectorAll('button')].map(b => b.textContent.slice(0, 28)) : [];
  // open the forge overlay via the card's third button
  if (card) { const b = [...card.querySelectorAll('button')].find(x => x.textContent.includes('RIGHT HERE')); if (b) b.click(); }
  await sleep(600);
  const fr = document.querySelector('iframe[src*="/forge/?scene="][src*="embed=1"]');
  r.overlay = !!fr;
  r.overlaySrc = fr ? fr.src : null;
  return r;
});
ok('field: her orb found in the scene', f.orb);
ok('field: orb click opens HER card (not a teleport)', f.card);
ok('field: card has the four doors', f.doors && f.doors.length === 4, (f.doors || []).join(' | '));
ok('field: forge overlay opens with embed=1', f.overlay, f.overlaySrc && f.overlaySrc.slice(-60));

// ── 3. the overlay boots past the gate (embed skip) ──
if (f.overlay) {
  const frame = page.frames().find(fr => fr.url().includes('/forge/') && fr.url().includes('embed=1'));
  let booted = false;
  if (frame) {
    for (let i = 0; i < 30 && !booted; i++) {
      await new Promise(r => setTimeout(r, 1000));
      booted = await frame.evaluate(() => !!window.__forge).catch(() => false);
    }
  }
  ok('forge boots inside the overlay (embed skips the gate)', booted);
}

console.log(JSON.stringify(steps, null, 1));
await browser.close();
const fails = steps.filter(s => !s.pass);
console.log(fails.length ? `\n✗ ${fails.length} FAIL` : '\n✓ ALL PASS');
process.exit(fails.length ? 1 : 0);
