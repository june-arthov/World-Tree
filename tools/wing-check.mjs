// wing-check.mjs — Wing-School proof for /field/ flight feel:
// boost dilates FOV ≤15° and eases home on release (Vow: FOV as emotion),
// never touches projection in a sovereignty path, fly toggle stays a ceremony.
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 420000 });
const page = await browser.newPage();
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 250)));
await page.setViewport({ width: 1280, height: 800 });
await page.goto(BASE + '/field/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await new Promise(r => setTimeout(r, 14000));   // NASA textures boot

const steps = [];
const ok = (name, cond, extra) => steps.push({ name, pass: !!cond, extra });

const r = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const res = {};
  if (!window.__field || !window.__field.cam) return res;
  const cam = __field.cam;
  res.base = cam.fov;

  const key = (type, k) => window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true }));

  // fly ON (the real path — the F key ceremony)
  key('keydown', 'f'); key('keyup', 'f');
  await sleep(300);
  res.flyOn = window.__fly === true;

  // hold W + SHIFT (boost) — headless rAF is throttled (proofcraft §1), give it real time
  key('keydown', 'w'); key('keydown', 'Shift');
  let peak = cam.fov;
  for (let i = 0; i < 20; i++) { await sleep(500); if (cam.fov > peak) peak = cam.fov; if (cam.fov >= res.base + 10.8) break; }
  res.peak = peak;
  res.dilated = peak - res.base;

  // release boost → eases home
  key('keyup', 'Shift');
  let settled = cam.fov;
  for (let i = 0; i < 40; i++) { await sleep(600); settled = cam.fov; if (settled <= res.base + 1.5) break; }
  res.settled = settled;
  res.recovered = settled - res.base;

  // release everything (cleanup: nothing here is MP-synced — flight is local)
  key('keyup', 'w'); key('keydown', 'f'); key('keyup', 'f');
  await sleep(200);
  res.flyOff = window.__fly === false;
  return res;
});

ok('__field + camera exposed', r.base > 0, 'base fov=' + r.base);
ok('fly ceremony toggles on (F)', r.flyOn);
ok('boost dilates FOV toward +12°', r.dilated > 6, 'Δpeak=' + (r.dilated || 0).toFixed(1));
ok('dilation stays ≤15° (the cap)', r.dilated <= 15.01, 'Δpeak=' + (r.dilated || 0).toFixed(1));
ok('release eases home (≤1.5° residue)', r.recovered < 1.5, 'residue=' + (r.recovered || 0).toFixed(2));
ok('fly ceremony toggles off', r.flyOff);

console.log(JSON.stringify(steps, null, 1));
await browser.close();
const fails = steps.filter(s => !s.pass);
console.log(fails.length ? `\n✗ ${fails.length} FAIL` : '\n✓ ALL PASS');
process.exit(fails.length ? 1 : 0);
