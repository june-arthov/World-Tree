// onioncam-check.mjs — Wing-School proof for the onion cockpit mode machine:
// TOP-DOWN pins pitch near-vertical, CHASE follows the marker, CINEMATIC spins
// faster than ORBIT, FREE releases the override (Vow 4 ceremony).
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 420000 });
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
await new Promise(r => setTimeout(r, 14000));

const steps = [];
const ok = (name, cond, extra) => steps.push({ name, pass: !!cond, extra });

const r = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const res = {};
  for (let i = 0; i < 40 && !window.FieldOnionLayer; i++) await sleep(500);
  if (!window.FieldOnionLayer || !window.__dfCam) return res;
  res.mounted = true;
  const cam = window.__dfCam, L = window.FieldOnionLayer;
  const tick = n => { for (let i = 0; i < n; i++) L.update(0.016, performance.now()); };
  const yawOf = () => Math.atan2(cam.position.x, cam.position.z);
  const pitchOf = () => Math.asin(Math.max(-1, Math.min(1, cam.position.y / Math.max(0.001, cam.position.length()))));

  // TOP-DOWN (mode 2): pitch must pin near-vertical
  L.setCamMode(2); tick(80);
  res.topPitch = pitchOf();

  // CHASE (mode 3): camera must leave the spherical orbit and approach behind-marker
  L.setCamMode(3);
  const before = cam.position.clone(); tick(60);
  res.chaseMoved = cam.position.distanceTo(before);

  // ORBIT (mode 1) yaw rate vs CINEMATIC (mode 4) yaw rate
  L.setCamMode(1); tick(40);
  const y1 = yawOf(); tick(60);
  res.orbitSpin = Math.abs(yawOf() - y1);
  L.setCamMode(4); tick(40);
  const y2 = yawOf(); tick(60);
  res.cineSpin = Math.abs(yawOf() - y2);

  // FREE (mode 0): override releases (Vow 4 ceremony)
  L.setCamMode(0);
  res.released = window.__onionCamOverride === false;
  return res;
});

ok('onion layer mounted + camera exposed', r.mounted);
ok('TOP-DOWN pins pitch ≈1.35 (not the old chase bug)', Math.abs((r.topPitch || 0) - 1.35) < 0.25, 'pitch=' + (r.topPitch || 0).toFixed(2));
ok('CHASE actually chases (camera moved)', (r.chaseMoved || 0) > 1, 'moved=' + (r.chaseMoved || 0).toFixed(1));
ok('ORBIT spins gently', (r.orbitSpin || 0) > 0.01, 'Δyaw=' + (r.orbitSpin || 0).toFixed(3));
ok('CINEMATIC spins faster than ORBIT (≥1.5×)', (r.cineSpin || 0) > (r.orbitSpin || 0.001) * 1.5, 'orbit=' + (r.orbitSpin || 0).toFixed(3) + ' cine=' + (r.cineSpin || 0).toFixed(3));
ok('FREE releases the override (Vow 4)', r.released);

console.log(JSON.stringify(steps, null, 1));
await browser.close();
const fails = steps.filter(s => !s.pass);
console.log(fails.length ? `\n✗ ${fails.length} FAIL` : '\n✓ ALL PASS');
process.exit(fails.length ? 1 : 0);
