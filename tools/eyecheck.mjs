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

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const CHROME = process.env.CHROME || '/usr/bin/chromium';
const SCAPES = process.argv.slice(2).length ? process.argv.slice(2)
  : ['roundtable', 'ballroom', 'starseed', 'dreamballforge', 'ballroomdevterm'];

// benign noise we don't fail on: favicon, autoplay/mic gating, external CDNs (Suno radio, etc.),
// generic resource-load lines (real bad responses are tracked via the response listener with URLs).
const IGNORE = [/favicon/i, /the AudioContext was not allowed/i, /gl_.*extension/i, /WebGL.*deprecat/i,
  /suno\.ai/i, /cdn1\.suno/i, /Failed to load resource/i, /mic denied/i, /play\(\) request/i, /NotAllowedError/i];
const isExternal = u => !/127\.0\.0\.1|localhost/.test(u);

async function checkScape(browser, scape) {
  const url = `${BASE}/${scape}/`;
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + (e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error') { const t = m.text(); if (!IGNORE.some(r => r.test(t))) errors.push('console: ' + t.slice(0, 200)); } });
  page.on('requestfailed', r => { const u = r.url(); if (!isExternal(u) && !IGNORE.some(rx => rx.test(u))) errors.push('reqfail: ' + u.slice(0, 120) + ' (' + (r.failure() && r.failure().errorText) + ')'); });
  // real 404s/500s on OUR origin (with the URL), ignoring favicon + external CDNs
  page.on('response', r => { const s = r.status(), u = r.url(); if (s >= 400 && !isExternal(u) && !/favicon/i.test(u)) errors.push('http ' + s + ': ' + u.replace(BASE, '').slice(0, 120)); });

  let chip = '(no scapecheck chip)', canvases = 0, verdict = 'FAIL', note = '';
  try {
    // live scapes hold the WS + audio open forever, so networkidle never settles — use domcontentloaded
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    // boot the scene: click the enter/start affordance if present
    await page.evaluate(() => {
      const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
        .find(el => /enter|take a seat|start|forge|cockpit/i.test(el.textContent || ''));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 8000));   // let the loop run + scapecheck sample (swiftshader is slow)
    const info = await page.evaluate(() => {
      const c = document.getElementById('scapecheck-chip');
      return { chip: c ? c.textContent : null, canvases: document.querySelectorAll('canvas').length };
    });
    chip = info.chip || chip; canvases = info.canvases;
    const blank = /⚠blank/.test(chip), heavy = /⚠draws/.test(chip);
    const triM = chip.match(/△([\d.]+)(k?)/);
    const tris = triM ? (parseFloat(triM[1]) * (triM[2] === 'k' ? 1000 : 1)) : (canvases > 0 ? -1 : 0);
    const rendered = canvases > 0 && !blank && tris !== 0;
    if (errors.length === 0 && rendered && !heavy) verdict = 'PASS';
    else if (errors.length === 0 && rendered && heavy) { verdict = 'WARN'; note = 'high draw calls'; }
    if (!rendered && !note) note = blank ? 'scene BLANK (0 triangles)' : (canvases ? 'no scorecard (add getInfo?)' : 'no canvas');
  } catch (e) { errors.push('load: ' + (e && e.message || e)); note = 'load failed'; }
  await page.close();
  return { scape, verdict, errors, chip, canvases, note };
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
      '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
  });
  let bad = 0;
  for (const s of SCAPES) {
    const r = await checkScape(browser, s);
    const icon = r.verdict === 'PASS' ? '✅' : r.verdict === 'WARN' ? '🟡' : '❌';
    if (r.verdict === 'FAIL') bad++;
    console.log(`\n${icon} ${r.scape} — ${r.verdict}${r.note ? ' (' + r.note + ')' : ''}`);
    console.log('   chip: ' + (r.chip || '—'));
    if (r.errors.length) { console.log('   errors (' + r.errors.length + '):'); r.errors.slice(0, 8).forEach(e => console.log('     • ' + e)); }
  }
  await browser.close();
  console.log(`\n${bad === 0 ? '🟢 all scapes rendered clean' : '🔴 ' + bad + ' scape(s) FAILED'}`);
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error('eyecheck crashed:', e); process.exit(2); });
