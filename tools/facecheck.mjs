#!/usr/bin/env node
/* facecheck.mjs — the 2-CLIENT Live-Face verify (plan 62 stones 2-3; WebRTC = risk class, so it gets
 * a real two-client proof, not a self-test). Boots TWO headless chromium pages into /vrlab/ with the
 * fake webcam+mic (--use-fake-device-for-media-stream), lets voice auto-join, then:
 *   1. client A toggles 📷 Face  -> client B must get Avatar.setFace with a video that has real frames
 *   2. client A toggles Face OFF -> client B must get Avatar.clearFace (the frozen-face fix)
 * Observation seam: a pre-load trap on the window.Avatar assignment wraps setFace/clearFace into
 * window.__faceLog — no production code is modified. Dev-only, on-demand (not in the commit gate).
 * Usage: node tools/facecheck.mjs   (BASE=http://127.0.0.1:3000 by default)
 */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const SCAPE = process.env.SCAPE || 'vrlab';   // any scape on the shared spine (#start/#roster/[data-t=face]): vrlab, roundtable, …
const CHROME = resolveChrome();   // Chrome-for-Testing; Debian chromium 150 SIGTRAPs headless (see tools/browser.mjs)

console.log('facecheck: launching', CHROME);
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true, protocolTimeout: 60000,
  args: HEADLESS_ARGS.concat([
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    '--autoplay-policy=no-user-gesture-required']),
});

const IGNORE = [/favicon/i, /AudioContext was not allowed/i, /play\(\) request/i, /NotAllowedError/i, /Failed to load resource/i,
  /blocked by CORS/i, /Access to (image|fetch|XMLHttpRequest|script)/i, /ERR_BLOCKED_BY_ORB/i, /suno\.ai|cdn1\.suno/i];   // user-posted media-wall URLs etc. — same benign classes eyecheck ignores

async function boot(name) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + (e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!IGNORE.some(r => r.test(t))) errors.push('console: ' + t.slice(0, 160)); } });
  await page.setViewport({ width: 320, height: 240 });
  await page.evaluateOnNewDocument((nm) => {
    try { localStorage.setItem('ff_name', nm); localStorage.removeItem('vps_user'); } catch (e) { /* ok */ }
    // 2-core box + 2 swiftshader scenes = starved main threads -> throttle the render loop to ~6fps;
    // everything (WS, WebRTC, facecam draw) still runs, just slower — CPU freed for the protocol.
    window.requestAnimationFrame = function (cb) { return setTimeout(function () { cb(performance.now()); }, 160); };
    window.cancelAnimationFrame = clearTimeout;
    window.__faceLog = [];
    let _A;
    Object.defineProperty(window, 'Avatar', {
      configurable: true,
      get() { return _A; },
      set(v) {
        if (v && v.setFace && !v.__wrapped) {
          const sf = v.setFace, cf = v.clearFace;
          v.setFace = function (T, p, tex, asp) { window.__faceLog.push({ t: 'set', asp: asp, vw: tex && tex.image ? tex.image.videoWidth : -1 }); return sf.apply(this, arguments); };
          v.clearFace = function (p) { window.__faceLog.push({ t: 'clear' }); return cf.apply(this, arguments); };
          v.__wrapped = true;
        }
        _A = v;
      },
    });
  }, name);
  console.log(name + ': goto…');
  await page.goto(BASE + '/' + SCAPE + '/', { waitUntil: 'domcontentloaded', timeout: 20000 });
  console.log(name + ': loaded, clicking start…');
  await page.evaluate(() => document.getElementById('start').click());
  console.log(name + ': entered');
  return { page, errors, name };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function pollLog(page, pred, timeoutMs) {
  const t0 = Date.now();
  for (;;) {
    const log = await page.evaluate(() => window.__faceLog);
    if (pred(log)) return log;
    if (Date.now() - t0 > timeoutMs) return log;
    await sleep(1000);
  }
}

let fails = 0;
const check = (ok, label, extra) => { console.log((ok ? '✅' : '❌') + ' ' + label + (extra ? '  ' + extra : '')); if (!ok) fails++; };

console.log('facecheck: booting 2 clients into /' + SCAPE + '/ …');
const A = await boot('FaceCheck-A');
await sleep(1500);
const B = await boot('FaceCheck-B');
await sleep(12000);   // enter + voice auto-join (1.4s) + offer/answer/ice on throttled swiftshader

// each side should see the other in the roster (MP presence)
for (const c of [A, B]) console.log(`   ${c.name} stat: ` + await c.page.evaluate(() => (document.getElementById('stat') || {}).textContent || '—'));
const rosterB = await B.page.evaluate(() => (document.getElementById('roster') || {}).textContent || '');
check(/FaceCheck-A/.test(rosterB), 'B sees A in roster', JSON.stringify(rosterB.slice(0, 80)));

// 1. A turns the face ON
await A.page.evaluate(() => document.querySelector('[data-t=face]').click());
const onLog = await pollLog(B.page, l => l.some(e => e.t === 'set' && e.vw > 0), 20000);
check(onLog.some(e => e.t === 'set'), 'B got Avatar.setFace (remote face arrived)', JSON.stringify(onLog));
check(onLog.some(e => e.t === 'set' && e.vw > 0), 'B remote face video has REAL frames (videoWidth>0)');
const pipA = await A.page.evaluate(() => !!document.getElementById('facecam-pip'));
check(pipA, 'A self-preview PiP mounted');

// 2. A turns the face OFF -> B must clear (the frozen-face fix)
await A.page.evaluate(() => document.querySelector('[data-t=face]').click());
const offLog = await pollLog(B.page, l => l.some(e => e.t === 'clear'), 15000);
check(offLog.some(e => e.t === 'clear'), 'B got Avatar.clearFace on remote face-off', JSON.stringify(offLog));

// 3. face back ON — rides replaceTrack + the remote 'unmute' (no renegotiation), B must re-set
const bLen = (await B.page.evaluate(() => window.__faceLog)).length;
await A.page.evaluate(() => document.querySelector('[data-t=face]').click());
const reLog = await pollLog(B.page, l => l.slice(bLen).some(e => e.t === 'set'), 20000);
check(reLog.slice(bLen).some(e => e.t === 'set'), 'B re-set face on A\'s re-enable (replaceTrack/unmute path)', JSON.stringify(reLog.slice(bLen)));

// 4. LATE JOINER — C enters voice while A's face is already on; an SDP answer can't add an m-line,
// so this only works via the answer-side follow-up reneg
const C = await boot('FaceCheck-C');
await sleep(8000);   // heavy scapes (roundtable ~1fps on swiftshader) need the scene up before voice negotiates
const cLog = await pollLog(C.page, l => l.some(e => e.t === 'set' && e.vw > 0), 60000);
check(cLog.some(e => e.t === 'set' && e.vw > 0), 'late-joiner C sees A\'s already-on face (answer-side reneg)', JSON.stringify(cLog));

// 5. A closes via the PiP ✕ (facecam-internal stop) — onStop must remove the track -> B clears
const b2 = (await B.page.evaluate(() => window.__faceLog)).length;
await A.page.evaluate(() => { var s = document.querySelectorAll('#facecam-pip .bar span'); s[s.length - 1].click(); });
const xLog = await pollLog(B.page, l => l.slice(b2).some(e => e.t === 'clear'), 15000);
check(xLog.slice(b2).some(e => e.t === 'clear'), 'B cleared face after A\'s PiP ✕ close (onStop hook)', JSON.stringify(xLog.slice(b2)));

for (const c of [A, B, C]) if (c.errors.length) { console.log(`⚠ ${c.name} page errors:`); c.errors.slice(0, 6).forEach(e => console.log('   • ' + e)); fails++; }

await browser.close();
console.log(fails === 0 ? '\n🟢 facecheck PASS — 2-client live face verified' : `\n🔴 facecheck FAIL (${fails})`);
process.exit(fails === 0 ? 0 : 1);
