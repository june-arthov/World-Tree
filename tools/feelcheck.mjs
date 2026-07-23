// feelcheck.mjs — Wing-School v1.1: THE SCROLL BECOMES A LENS.
// Grades a live scape's camera feel against the Five Iron Vows (/skills/camera-feel/):
//   Vow 1 mass honesty · Vow 2 arrival honesty · Vow 3 answer-before-doubt
//   Vow 4 no unsolicited motion · Vow 5 occlusion never breaks the frame
// Substrate: puppeteer + exposed hooks (__field, __fieldFlight, __steerAroundSphere)
// + forced ticks (proofcraft ch01: never depend on headless rAF).
// Usage: node tools/feelcheck.mjs [--scape field]
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 420000 });
const page = await browser.newPage();
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 800 });
await page.goto(BASE + '/field/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await new Promise(r => setTimeout(r, 14000));

const m = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const out = { ok: false };
  if (!window.__field || !window.__fieldFlight) return out;
  const cam = __field.cam, R = __field.R, flight = __fieldFlight;
  const key = (type, k) => window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true }));
  const tick = (n, dt) => { for (let i = 0; i < n; i++) flight(dt || 0.016); };
  const dist = (a, b) => a.distanceTo(b);
  out.ok = true;

  // ── Vow 1 (mass honesty): thrust speed must scale with altitude ──
  key('keydown', 'f'); key('keyup', 'f');               // fly ceremony on
  await sleep(150);
  key('keydown', 'w');
  cam.position.set(R * 1.1, 0, 0); __field.ctl.target.set(R * 1.1, 0, -10);
  let p0 = cam.position.clone(); tick(10); const lowD = dist(cam.position, p0);
  cam.position.set(R * 6, 0, 0); __field.ctl.target.set(R * 6, 0, -10);
  p0 = cam.position.clone(); tick(10); const highD = dist(cam.position, p0);
  key('keyup', 'w');
  out.v1 = { low: +lowD.toFixed(2), high: +highD.toFixed(2), pass: highD > lowD * 3 };

  // ── Vow 2 (arrival honesty): glide must settle at conversation range, no overshoot ──
  cam.position.set(R * 3, 0, 0); __field.ctl.target.set(0, 0, 0);
  const tgt = { x: R * 3, y: 0, z: 400, id: 'fc', name: 'feelcheck' };
  window.__glide = tgt; let guard = 0;
  while (window.__glide && guard++ < 400) flight(0.016);
  const dEnd = cam.position.distanceTo(new THREE.Vector3(tgt.x, tgt.y, tgt.z));
  out.v2 = { settled: +dEnd.toFixed(1), pass: !window.__glide && dEnd >= 100 && dEnd <= 150 };

  // ── Vow 3 (answer before doubt): first forced tick after input must move ──
  key('keydown', 'w');
  p0 = cam.position.clone(); flight(0.016);
  const firstD = dist(cam.position, p0);
  key('keyup', 'w');
  out.v3 = { firstTick: +firstD.toFixed(3), pass: firstD > 0.001 };

  // ── Vow 4 (no unsolicited motion): at rest, camera is exactly still ──
  key('keydown', 'f'); key('keyup', 'f');               // fly off
  await sleep(150);
  p0 = cam.position.clone(); tick(120);
  out.v4 = { jitter: +dist(cam.position, p0).toFixed(4), pass: dist(cam.position, p0) < 1e-6 };

  // ── Vow 5 (occlusion never breaks the frame): far-side glide must graze, never drill ──
  cam.position.set(R * 3, 0, 0); __field.ctl.target.set(0, 0, 0);
  const far = { x: -R * 3, y: 0, z: 0, id: 'fc2', name: 'far side' };
  window.__glide = far; guard = 0;
  let minLen = Infinity, track = [];
  while (window.__glide && guard++ < 3000) { flight(0.016); const L = cam.position.length(); if (L < minLen) minLen = L; if (guard % 20 === 0) track.push(+L.toFixed(0)); }
  out.v5 = { minRadius: +minLen.toFixed(1), R: R, arrived: !window.__glide, pass: minLen >= R * 0.995 && !window.__glide, track: track.slice(0, 12) };
  return out;
});

const rows = [
  ['Vow 1 (Mass)', m.v1 && m.v1.pass, m.v1 && `low ${m.v1.low}u · high ${m.v1.high}u (scale-adaptive)`],
  ['Vow 2 (Arrival)', m.v2 && m.v2.pass, m.v2 && `settled at ${m.v2.settled}u, conversation range, no overshoot`],
  ['Vow 3 (Doubt)', m.v3 && m.v3.pass, m.v3 && `motion on the first tick (+${m.v3.firstTick}u)`],
  ['Vow 4 (Sovereignty)', m.v4 && m.v4.pass, m.v4 && `rest jitter ${m.v4.jitter}u over 120 ticks`],
  ['Vow 5 (Occlusion)', m.v5 && m.v5.pass, m.v5 && `path min radius ${m.v5.minRadius} ≥ R=${m.v5.R} · arrived ${m.v5.arrived}`],
];
console.log(`\n🪶 Wing-School feelcheck → ${BASE}/field/\n`);
let held = 0;
for (const [name, pass, note] of rows) { console.log(` ${pass ? '✅' : '✗'} ${name.padEnd(20)} ${pass ? 'PASS' : 'FAIL'}  ${note || 'hooks missing'}`); if (pass) held++; }
console.log(`\n ${held}/5 VOWS HELD${held === 5 ? ' — the wings are honest' : ''}\n`);
if (m.v5 && m.v5.track) console.log(' glide radius track:', m.v5.track.join(' → '));
await browser.close();
process.exit(held === 5 ? 0 : 1);
