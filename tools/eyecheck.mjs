#!/usr/bin/env node
/* eyecheck.mjs — the headless eyes-pass (adopted from threejs-game-skills QA; rnd/THREEJS-GAME-SKILLS.md).
 * Drives the ALREADY-INSTALLED system chromium (/usr/bin/chromium) via puppeteer-core to actually
 * LOAD a scape, boot its scene, and report what a human would check first:
 *   - zero Uncaught / pageerror / failed requests   (console-clean)
 *   - the scapecheck 🩺 scorecard: triangles > 0 (canvas non-blank) and no ⚠blank / ⚠draws
 * This closes part of the "proven headless, OWED eyes" gap WITHOUT a human headset — the in-page
 * scorecard (renderer.info) is the signal, since a WebGL canvas without preserveDrawingBuffer can't
 * be pixel-read reliably.
 *
 * Dev-only, on-demand (NOT in the commit gate — too heavy). Read-only: it just visits pages on the
 * running dashboard like any guest. Usage:
 *   node tools/eyecheck.mjs                     # default scape set
 *   node tools/eyecheck.mjs roundtable ballroom # specific scapes
 *   BASE=http://127.0.0.1:3000 node tools/eyecheck.mjs
 */
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const CHROME = resolveChrome();   // Chrome-for-Testing; Debian chromium 150 SIGTRAPs headless (see tools/browser.mjs)
const SHOTDIR = process.env.SHOTDIR || './.eyecheck-shots';
// every three.js scape under public/ (loads three.min.js); `all` or no-arg sweeps them all
const DOM_OK = ['voices', 'myscape', 'command'];   // 2D DOM pages (no 3D canvas) — pass on console-clean
// vrlab is NOT in the default sweep: its tower builds slower than the 8s sample window on
// swiftshader (△0 false-FAIL); tools/facecheck.mjs covers it end-to-end (boot+MP+voice+face).
const ALL = ['ballroom', 'ballroomdevterm', 'blenderz', 'voices', 'dojo', 'dreamballforge', 'editor', 'farmforge', 'roundtable', 'splat', 'starseed', 'theater', 'devfield', 'soundgarden'];
const argv = process.argv.slice(2).filter(a => a !== 'all');
const SCAPES = argv.length ? argv : ALL;
try { mkdirSync(SHOTDIR, { recursive: true }); } catch (e) { /* ok */ }

// benign noise we don't fail on: favicon, autoplay/mic gating, external CDNs (Suno radio, etc.),
// generic resource-load lines (real bad responses are tracked via the response listener with URLs).
const IGNORE = [/favicon/i, /the AudioContext was not allowed/i, /gl_.*extension/i, /WebGL.*deprecat/i,
  /suno\.ai/i, /cdn1\.suno/i, /Failed to load resource/i, /mic denied/i, /play\(\) request/i, /NotAllowedError/i,
  // external content a user posted (media wall URLs, etc.) that can't load cross-origin — the app
  // degrades gracefully (slate tile); a smoke check shouldn't fail on user-supplied external URLs.
  /blocked by CORS/i, /Access to (image|fetch|XMLHttpRequest|script)/i, /ERR_BLOCKED_BY_ORB/i];
const isExternal = u => !/127\.0\.0\.1|localhost/.test(u);

async function checkScape(browser, scape) {
  const url = `${BASE}/${scape}/`;
  const errors = [];
  let page = null;
  let chip = '(no scapecheck chip)', canvases = 0, verdict = 'FAIL', note = '';
  try {
    // newPage() itself can throw on a flaky/dying browser (protocol timeout) — keep it INSIDE the try so
    // one bad scape returns a FAIL result instead of rejecting Promise.all and crashing the whole sweep.
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    page.on('pageerror', e => errors.push('pageerror: ' + (e && e.message || e)));
    page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!IGNORE.some(r => r.test(t))) errors.push('console: ' + t.slice(0, 200)); } });
    page.on('requestfailed', r => { const u = r.url();
      const err = (r.failure() && r.failure().errorText) || '';
      // headless Chrome ABORTS media it can't autoplay-decode (user-recorded webm/mp3 loops) —
      // that's a headless artifact, not a broken scape; the file itself serves 200.
      if (err === 'net::ERR_ABORTED' && /\.(webm|mp3|wav|ogg|mp4)(\?|$)/i.test(u)) return;
      if (!isExternal(u) && !IGNORE.some(rx => rx.test(u))) errors.push('reqfail: ' + u.slice(0, 120) + ' (' + err + ')'); });
    // real 404s/500s on OUR origin (with the URL), ignoring favicon + external CDNs
    page.on('response', r => { const s = r.status(), u = r.url(); if (s >= 400 && !isExternal(u) && !/favicon/i.test(u)) errors.push('http ' + s + ': ' + u.replace(BASE, '').slice(0, 120)); });

    // live scapes hold the WS + audio open forever, so networkidle never settles — use domcontentloaded.
    // one retry: transient nav timeouts (the flakiness) self-heal instead of failing the scape.
    let navErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 }); navErr = null; break; }
      catch (e) { navErr = e; }
    }
    if (navErr) throw navErr;
    // boot the scene: click the enter/start affordance if present
    await page.evaluate(() => {
      const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
        .find(el => /enter|take a seat|start|forge|cockpit/i.test(el.textContent || ''));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 8000));   // let the loop run + scapecheck sample (swiftshader is slow)
    const info = await page.evaluate(() => {
      const c = document.getElementById('scapecheck-chip');
      const vis = i => i && i.offsetParent !== null;
      // gated? a visible password/email field = login wall (theater); a visible file input = the
      // scene needs an asset before it builds (splat viewer). Either means "can't boot headless".
      const login = Array.from(document.querySelectorAll('input[type=password],input[type=email]')).some(vis);
      const fileWall = Array.from(document.querySelectorAll('input[type=file]')).some(vis);
      return { chip: c ? c.textContent : null, canvases: document.querySelectorAll('canvas').length, gated: login || fileWall, gate: login ? 'login wall' : (fileWall ? 'needs a file/asset' : '') };
    });
    chip = info.chip || chip; canvases = info.canvases;
    try { await page.screenshot({ path: `${SHOTDIR}/${scape}.png` }); } catch (e) { /* headless GL may refuse; non-fatal */ }
    const blank = /⚠blank/.test(chip), heavy = /⚠draws/.test(chip);
    const triM = chip.match(/△([\d.]+)(k?)/);
    const tris = triM ? (parseFloat(triM[1]) * (triM[2] === 'k' ? 1000 : 1)) : (canvases > 0 ? -1 : 0);
    const domPage = DOM_OK.includes(scape);
    const rendered = domPage ? true : (canvases > 0 && !blank && tris !== 0);
    if (info.gated) { verdict = errors.length === 0 ? 'GATED' : 'FAIL'; note = (info.gate || 'gated') + ' (console ' + (errors.length ? errors.length + ' errors)' : 'clean)'); }
    else if (errors.length === 0 && rendered && !heavy) verdict = 'PASS';
    else if (errors.length === 0 && rendered && heavy) { verdict = 'WARN'; note = 'high draw calls'; }
    if (verdict === 'FAIL' && !rendered && !note) note = blank ? 'scene BLANK (0 triangles)' : (canvases ? 'no scorecard (add getInfo?)' : 'no canvas');
  } catch (e) { errors.push('load: ' + (e && e.message || e)); note = note || 'load failed'; }
  finally { if (page) { try { await page.close(); } catch (e) { /* browser already gone — ignore */ } } }
  return { scape, verdict, errors, chip, canvases, note };
}

(async () => {
  const launchOpts = {
    executablePath: CHROME, headless: true,
    args: HEADLESS_ARGS,
  };
  // launch with one retry — a transient protocol/launch timeout (the flakiness) self-heals on retry.
  let browser = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try { browser = await puppeteer.launch(launchOpts); break; }
    catch (e) { if (attempt === 1) throw e; await new Promise(r => setTimeout(r, 1500)); }
  }
  let bad = 0;
  const ICON = { PASS: '✅', WARN: '🟡', GATED: '🔒', FAIL: '❌' };
  // Obscura's "parallel headless crawl" skill — TESTED + MEASURED here (Archimedes: prove it):
  // running 3 swiftshader pages at once STARVES each scene's render loop -> the scapecheck scorecard
  // never samples in the 8s window -> FALSE fails. Software WebGL is CPU-bound; it can't parallelise
  // on this box. So the honest verdict: default SEQUENTIAL (CONC=1, correct). The pool is kept for
  // DOM-only runs (voices/myscape/command need no GPU) — opt in with EYE_CONC=3 for those.
  const CONC = Math.max(1, Math.min(SCAPES.length || 1, parseInt(process.env.EYE_CONC || '1', 10) || 1));
  const results = new Array(SCAPES.length);
  let next = 0;
  async function worker() { for (;;) { const i = next++; if (i >= SCAPES.length) return; results[i] = await checkScape(browser, SCAPES[i]); } }
  await Promise.all(Array.from({ length: CONC }, worker));
  results.forEach(r => {
    if (r.verdict === 'FAIL') bad++;
    console.log(`\n${ICON[r.verdict] || '❌'} ${r.scape} — ${r.verdict}${r.note ? ' (' + r.note + ')' : ''}`);
    console.log('   chip: ' + (r.chip || '—') + '   shot: ' + SHOTDIR + '/' + r.scape + '.png');
    if (r.errors.length) { console.log('   errors (' + r.errors.length + '):'); r.errors.slice(0, 8).forEach(e => console.log('     • ' + e)); }
  });
  await browser.close();
  // machine-readable results so Percy (the AI perception layer) can READ render-health
  try { writeFileSync(`${SHOTDIR}/results.json`, JSON.stringify({ at: new Date().toISOString(), results: results.map(r => ({ scape: r.scape, verdict: r.verdict, note: r.note, chip: r.chip, errors: r.errors.length })) }, null, 2)); } catch (e) { /* non-fatal */ }
  console.log(`\n${bad === 0 ? '🟢 no FAILs — all scapes render clean (see 🔒 gated / 🟡 warn above)' : '🔴 ' + bad + ' scape(s) FAILED'}`);
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error('eyecheck crashed:', e); process.exit(2); });
