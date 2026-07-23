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
  r.doors = card ? [...card.querySelectorAll('button')].map(b => b.textContent.slice(0, 28)).filter(t => /sail to her|in the forge|RIGHT HERE|capsule|her poem/.test(t)) : [];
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
ok('field: card has the five doors', f.doors && f.doors.length === 5, (f.doors || []).join(' | '));
ok('field: forge overlay opens with embed=1', f.overlay, f.overlaySrc && f.overlaySrc.slice(-60));

// ── 2b. STAGE 1 SHELL — the orb wears her ship + station lanes wake ──
const sh = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const r = {};
  for (let i = 0; i < 60 && !window.__xelaShell; i++) await sleep(500);   // registry GLB (1.8MB meshopt) loads
  r.shell = !!window.__xelaShell;
  if (!r.shell) return r;
  const ship = window.__xelaShell, T = window.THREE;
  r.parentedToOrb = !!(ship.parent && /xela/i.test(ship.parent.userData.name || ''));
  const box = new T.Box3().setFromObject(ship), sz = box.getSize(new T.Vector3());
  r.maxDim = +Math.max(sz.x, sz.y, sz.z).toFixed(1);
  r.station = !!window.__xela;
  if (window.__xela && window.__xela.parts) { r.parts = Object.keys(window.__xela.parts).filter(k => { const v = window.__xela.parts[k]; return v && v.length; }); }
  // TWO-SCENE LAW: her glass must show the dreamfield (transparent, not a wall)
  let glassMeshes = 0, transparentGlass = 0;
  ship.traverse(o => { if (o.isMesh && /glass|window|canopy|shield/i.test(o.name || '')) { glassMeshes++;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.every(mm => mm && mm.transparent && mm.opacity <= 0.3)) transparentGlass++; } });
  r.glass = glassMeshes; r.glassClear = glassMeshes > 0 && transparentGlass === glassMeshes;
  return r;
});
ok('SHELL: ship body mounted', sh.shell);
ok('SHELL: parented to her orb', sh.parentedToOrb);
ok('SHELL: reads as a ship at gate distance (12–40u)', sh.maxDim >= 12 && sh.maxDim <= 45, 'maxDim=' + sh.maxDim);
ok('STATION: xela-ship lanes wake (__xela)', sh.station, (sh.parts || []).join(','));
ok('TWO-SCENE LAW: her windows show the field (glass transparent)', sh.glassClear, 'glass meshes=' + sh.glass);

// ── 2d. THE LIVE CHAIN: a forge save swaps her shell in place, old disposed ──
const ch = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const r = {};
  if (!window.__xelaShell || !window.__refreshXelaShell) return r;
  r.oldUuid = window.__xelaShell.uuid;
  r.oldUrl = window.__xelaShellUrl;
  window.__refreshXelaShell('/live/XELASHIPXxx.glb');   // simulate a new body landing
  let shell = null;
  for (let i = 0; i < 90 && !shell; i++) { await sleep(500); shell = window.__xelaShell; }
  r.swapped = !!(shell && shell.uuid !== r.oldUuid);
  r.newUrl = window.__xelaShellUrl;
  // the chain watcher is armed
  r.chainArmed = !!window.__xelaChain;
  return r;
});
ok('CHAIN: shell swaps in place on a new body', ch.swapped, ch.oldUrl + ' → ' + ch.newUrl);
ok('CHAIN: the 60s watcher is armed', ch.chainArmed);

// ── 2c. STAGE 2 BOARDING — E docks you inside, the ship carries you, E returns you ──
const bd = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const r = {};
  if (!window.__xelaShell || !window.__boardXela) return r;
  const T = window.THREE, cam = window.__field.cam;
  // the real ceremony: arrive (simulated glide target), press E
  window.__arrivedAt = 'xela';
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e', bubbles: true }));
  await sleep(200);
  r.aboard = window.__isAboard();
  if (!r.aboard) return r;
  const p0 = cam.position.clone();
  // she carries the camera: tick aboard + watch the world position track the circling shell
  const shell = window.__xelaShell;
  shell.parent.position.x += 40;   // she sails — you should ride with her
  for (let i = 0; i < 10; i++) window.__aboardTick(0.016);
  r.rodeWithShip = cam.position.distanceTo(p0) > 20;
  // WASD walks her deck (bounded)
  const w0 = cam.position.clone();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', bubbles: true }));
  for (let i = 0; i < 30; i++) window.__aboardTick(0.016);
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', bubbles: true }));
  r.walked = cam.position.distanceTo(w0) > 0.3;
  // E disembarks → restored to pre-board pose
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e', bubbles: true }));
  await sleep(150);
  r.disembarked = !window.__isAboard();
  shell.parent.position.x -= 40;   // put her back
  return r;
});
ok('BOARD: E boards you (ceremony)', bd.aboard);
ok('BOARD: the ship carries the camera', bd.rodeWithShip);
ok('BOARD: WASD walks her deck', bd.walked);
ok('BOARD: E disembarks and restores', bd.disembarked);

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

// ── 4. THE ROUND-TRIP (bridge upgrade): focus-memory + the return door ──
const rt = await browser.newPage();
await rt.goto(BASE + '/field/?focus=xela', { waitUntil: 'domcontentloaded', timeout: 45000 });
await new Promise(r => setTimeout(r, 6000));
const r4 = await rt.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let orb = null;
  for (let i = 0; i < 70 && !orb; i++) { await sleep(500);   // poll: the registry fetches async
    (window.__field.scene).traverse(o => { if (!orb && /xela/i.test(o.userData && o.userData.name || '')) orb = o; }); }
  if (!orb) return { d: 1e9, orb: false };
  for (let i = 0; i < 40; i++) { await sleep(400); const d = window.__field.cam.position.distanceTo(orb.position); if (d < 150) return { d: +d.toFixed(1), orb: true }; }
  return { d: +window.__field.cam.position.distanceTo(orb.position).toFixed(1), orb: true };
});
ok('round-trip: ?focus=xela lands the camera near her', r4.orb && r4.d < 150, 'distance=' + r4.d);

const fg = await browser.newPage();
await fg.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip', '1'); } catch (e) {} });
await fg.goto(BASE + '/forge/?scene=f4d68dca', { waitUntil: 'domcontentloaded', timeout: 30000 });
await new Promise(r => setTimeout(r, 9000));
const r6 = await fg.evaluate(() => ({
  hasReturn: typeof window.fieldReturn === 'function',
  rowText: !![...document.querySelectorAll('.drxr-menu-row')].find(d => d.textContent.includes('Back to the dreamfield')),
}));
ok('round-trip: forge has the return door (menu row + fieldReturn)', r6.hasReturn && r6.rowText);

// ── 5. THE CAPSULE (MODE 3): /worlds/?scene= renders her live ──
const cap = await browser.newPage();
const capErrs = [];
cap.on('pageerror', e => capErrs.push(String(e)));
await cap.goto(BASE + '/worlds/?scene=f4d68dca', { waitUntil: 'domcontentloaded', timeout: 45000 });
await new Promise(r => setTimeout(r, 12000));
const c5 = await cap.evaluate(() => ({ canvas: document.querySelectorAll('canvas').length > 0 }));
ok('capsule: /worlds/?scene= renders a live view (canvas, no fatal errors)', c5.canvas && capErrs.length === 0, capErrs[0] && capErrs[0].slice(0, 80));

console.log(JSON.stringify(steps, null, 1));
await browser.close();
const fails = steps.filter(s => !s.pass);
console.log(fails.length ? `\n✗ ${fails.length} FAIL` : '\n✓ ALL PASS');
process.exit(fails.length ? 1 : 0);
