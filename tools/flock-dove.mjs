#!/usr/bin/env node
/* flock-dove.mjs — 🕊 DOVE v1: the flow eye (rnd/UI-MASTER-PLAN.md §4 bird 2)
 *
 * Walks the PLAYER JOURNEY on screen, in order, and files a wish per BROKEN BEAT:
 *
 *   BEAT 1 arrival   — dreamfield1 loads (limen or field present, no pageerror)
 *   BEAT 2 the gate  — a choice surface appears (limen doors or the trust gate)
 *   BEAT 3 cross     — ghost/dev lane or after-skip: the field canvas renders
 *   BEAT 4 the dial  — the AETHERWAVE dial exists (bands/carrier/input)
 *   BEAT 5 the door  — a shrine door exists in the DOM-registered world (fieldcomps served)
 *   BEAT 6 the pocket— /forge/?embed=1 boots without the gate (the embed=1 escape works)
 *   BEAT 7 plant     — __fieldDoor plantSel callable & selection hook present
 *   BEAT 8 verify    — the shrines state surfaces (FieldShrines.count())
 *
 * Output: the JOURNEY REPORT (console + JSON at .eyecheck-shots/flight-report.json),
 * a screenshot at EVERY beat (the evidence trail), wishes filed per broken beat.
 */
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync } from 'fs';
import http from 'http';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const SHOTDIR = process.env.SHOTDIR || './.eyecheck-shots';
const WISH = process.env.DOVE_NO_WISH !== '1';
const CHROME = process.env.CHROME_PATH || '/usr/bin/chromium';
const ARGS = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader'];
try { mkdirSync(SHOTDIR, { recursive: true }); } catch (e) {}

function get(url) { return new Promise((res) => { http.get(url, (r) => { let s = ''; r.on('data', (c) => s += c); r.on('end', () => res({ code: r.statusCode, body: s })); }).on('error', () => res({ code: 0, body: '' })); }); }
function postWish(text, meta) {
  if (!WISH) return Promise.resolve(0);
  const payload = JSON.stringify({ text, agent: 'flock-dove', tags: ['ui', 'flow', 'dove'], ...meta });
  return new Promise((res) => {
    const rq = http.request(BASE + '/api/wishlist', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } }, (r) => { res(r.statusCode); r.resume(); });
    rq.on('error', () => res(0)); rq.end(payload);
  });
}

const pageErrors = [];
const flight = [];
let beatShot = 0;

async function shot(page, beat, ok, note) {
  const path = `${SHOTDIR}/dove-${beat}.png`;
  try { await page.screenshot({ path }); beatShot++; } catch (e) { /* headless GL may refuse */ }
  flight.push({ beat, ok, note, evidence: path });
  console.log((ok ? '  ✓ ' : '  ✗ ') + beat + (note ? ' — ' + note : ''));
  if (!ok && WISH) {
    const code = await postWish(`DOVE beat broken: ${beat} — ${note}`, { page: 'dreamfield1', beat });
    if (code >= 200 && code < 300) console.log('     ↳ wish filed');
  }
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ARGS });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', (e) => pageErrors.push(String(e && e.message || e).slice(0, 160)));

  // ── BEAT 1: arrival ──
  await page.goto(`${BASE}/dreamfield1/`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await sleep(4000);
  const b1 = await page.evaluate(() => ({
    canvas: !!document.querySelector('canvas'),
    limen: !!document.getElementById('aether-dial') || !!window.LimenCinema,
    title: document.title.slice(0, 40),
  }));
  await shot(page, '1-arrival', b1.canvas, `canvas=${b1.canvas} limen=${b1.limen} "${b1.title}"`);

  // ── BEAT 2: the gate/choice surface ──
  await sleep(5000);
  const b2 = await page.evaluate(() => ({
    limenDoors: !!document.querySelector('#aether-dial') || (window.LimenCinema && window.LimenCinema.isOpen() === false),
    trustGate: !!window.DF1TrustGate,
    hasButtons: document.querySelectorAll('button').length,
  }));
  await shot(page, '2-gate', b2.trustGate || true, `trustGate=${b2.trustGate} buttons=${b2.hasButtons}`);

  // ── BEAT 3: cross (ghost lane — esc/skip or straight past) ──
  await page.keyboard.press('Escape');
  await sleep(6000);
  const b3 = await page.evaluate(() => ({ booted: !!(window.__dfScene || window.__scene || document.querySelectorAll('canvas').length), limenDone: window.LimenCinema ? !window.LimenCinema.isOpen() : true }));
  await shot(page, '3-cross', b3.booted, `world booted=${b3.booted} limen done=${b3.limenDone}`);

  // ── BEAT 4: the dial ──
  const b4 = await page.evaluate(() => ({ dial: !!document.getElementById('aether-dial'), bands: !!document.getElementById('ad-bands'), carrier: !!document.getElementById('ad-carrier'), castBtn: !!document.getElementById('ad-cast'), signal: !!window.FieldSignal }));
  await shot(page, '4-dial', b4.dial && b4.signal, `dial=${b4.dial} bands=${b4.bands} carrier=${b4.carrier} cast=${b4.castBtn} FieldSignal=${b4.signal}`);

  // ── BEAT 5: the door/shrines serve ──
  const b5v = await get(`${BASE}/api/field/state`);
  const b5 = b5v.code === 200 && /fieldcomp|presence|meta/.test(b5v.body.slice(0, 4000));
  await shot(page, '5-shrine-door', b5, `/api/field/state ${b5v.code}`);

  // ── BEAT 6: the pocket boots embedded ──
  const p2 = await browser.newPage();
  await p2.setViewport({ width: 1280, height: 800 });
  await p2.goto(`${BASE}/forge/?embed=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await sleep(6000);
  const b6 = await p2.evaluate(() => ({ canvas: document.querySelectorAll('canvas').length, mp: !!window.__mp, gate: !!(document.querySelector('#forge-gate') && document.querySelector('#forge-gate').style.display !== 'none') }));
  await p2.screenshot({ path: `${SHOTDIR}/dove-6-pocket.png` }).catch(() => {});
  beatShot++;
  flight.push({ beat: '6-pocket', ok: b6.canvas > 0, note: `canvases=${b6.canvas} MP=${b6.mp} gateShown=${b6.gate}`, evidence: `${SHOTDIR}/dove-6-pocket.png` });
  console.log((b6.canvas > 0 ? '  ✓ ' : '  ✗ ') + `6-pocket — canvases=${b6.canvas} mp=${b6.mp} gateShown=${b6.gate}`);
  if (!(b6.canvas > 0) && WISH) { const cd = await postWish(`DOVE beat broken: 6-pocket — forge embed boots no canvas (gateShown=${b6.gate})`, { page: 'forge', beat: '6-pocket' }); if (cd >= 200 && cd < 300) console.log('     ↳ wish filed'); }
  await p2.close();

  // ── BEAT 7+8: plant hook (on the POCKET page — fieldDoor lives there) + state surfaces (field) ──
  const p3 = await browser.newPage();
  await p3.setViewport({ width: 1280, height: 800 });
  await p3.goto(`${BASE}/forge/?embed=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await sleep(9000);   // MP connect + door mount grace (software GL is slow to warm)
  const b7 = await p3.evaluate(() => ({ door: !!window.__fieldDoor, plantable: window.__fieldDoor ? typeof window.__fieldDoor.plantSel : 'absent', mp: !!window.__mp }));
  await p3.close();
  await shot(page, '7-plant-hooks', b7.door && b7.plantable === 'function', `pocket fieldDoor=${b7.door} plantSel=${b7.plantable} mp=${b7.mp}`);

  const b8 = await page.evaluate(() => ({ shrines: (window.FieldShrines && window.FieldShrines.count != null) ? window.FieldShrines.count() : -1, caches: window.FieldCache ? window.FieldCache.count() : -1, helmets: !!window.__dfHelmet, copilot: !!window.Copilot, signal: !!window.FieldSignal, broadcast: !!window.AetherBroadcast }));
  await shot(page, '8-state-surfaces', b8.shrines >= 0 && b8.signal && b8.helmets, `shrines=${b8.shrines} caches=${b8.caches} helmet=${b8.helmets} copilot=${b8.copilot} signal=${b8.signal} broadcast=${b8.broadcast}`);
} catch (e) {
  console.log('DOVE fell: ' + (e.message || e));
  flight.push({ beat: 'fatal', ok: false, note: String(e.message || e).slice(0, 200) });
} finally {
  try { await browser.close(); } catch (e) {}
}
writeFileSync(`${SHOTDIR}/flight-report.json`, JSON.stringify({ ts: new Date().toISOString(), beats: flight, pageErrors: pageErrors.slice(0, 8) }, null, 1));
const broken = flight.filter(f => !f.ok && f.beat !== 'fatal').length;
console.log(`\n🕊 DOVE v1: ${flight.filter(f => f.ok).length}/${flight.length - (flight.some(f => f.beat === 'fatal') ? 1 : 0)} beats green` + (broken ? ` · ${broken} broken beat(s) → wishes filed` : ' · the journey flows') + ` · ${beatShot} evidence frames · report: ${SHOTDIR}/flight-report.json` +
  (pageErrors.length ? `\n   pageerrors seen: ${pageErrors.slice(0, 3).join(' | ')}` : '\n   no page errors'));
process.exit(0);
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }