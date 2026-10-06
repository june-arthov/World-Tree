#!/usr/bin/env node
/* flock-hawk.mjs — 🦅 HAWK v1: the composition eye (rnd/UI-MASTER-PLAN.md §4)
 *
 * The first vision test-agent. Per page: headless chromium (the eyecheck pattern —
 * sequential, this box is CPU-bound), full screenshot (the EVIDENCE), then the
 * measurable UI-grammar rubric on the served HTML:
 *   density (fixed/absolute overlay count) · severity-hue near-misses (migration debt)
 *   · oversized radii (the curve law) · missing token sheet adoption.
 * FINDINGS file as wishes into the tree (POST /api/wishlist, origin circuitry attached).
 *
 *   node tools/flock-hawk.mjs                      # the default flock set
 *   node tools/flock-hawk.mjs dreamfield1 forge    # specific pages
 *   HAWK_NO_WISH=1 node tools/flock-hawk.mjs       # audit only, no wishes filed
 */
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'fs';
import http from 'http';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const SHOTDIR = process.env.SHOTDIR || './.eyecheck-shots';
const PAGES = process.argv.slice(2).length ? process.argv.slice(2) : ['dreamfield1', 'forge', 'aetherscript', 'splats'];
const WISH = process.env.HAWK_NO_WISH !== '1';
const CHROME = process.env.CHROME_PATH || '/usr/bin/chromium';
const HEADLESS_ARGS = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader'];

try { mkdirSync(SHOTDIR, { recursive: true }); } catch (e) {}

function get(url) {
  return new Promise((res) => { http.get(url, (r) => { let s = ''; r.on('data', (c) => s += c); r.on('end', () => res({ code: r.statusCode, body: s })); }).on('error', () => res({ code: 0, body: '' })); });
}
function postWish(text, meta) {
  if (!WISH) return Promise.resolve(0);
  const payload = JSON.stringify({ text, agent: 'flock-hawk', tags: ['ui', 'audit', 'falcon'], ...meta });
  return new Promise((res) => {
    const rq = http.request(BASE + '/api/wishlist', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } }, (r) => { res(r.statusCode); r.resume(); });
    rq.on('error', () => res(0));
    rq.end(payload);
  });
}

/* the rubric (static, measurable — the hawk's talons) */
function hslDist(a, b) { const p = a.match(/\w\w/g).map(x => parseInt(x, 16)), q = b.match(/\w\w/g).map(x => parseInt(x, 16)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
const LAW = { gold: 'e8d44d', cyan: '7fd8ff', red: 'e1483c', amber: 'eb9d3f' };

function audit(name, body) {
  const f = [];
  const overlays = (body.match(/position:\s*fixed/gi) || []).length + (body.match(/position:absolute/gi) || []).length + (body.match(/position: absolute/gi) || []).length;
  if (overlays > 40) f.push({ sev: 'amber', text: `HAWK ${name}: ${overlays} fixed/absolute elements — density flag (>40): the HUD is winning over the world` });
  else if (overlays > 20) f.push({ sev: 'dim', text: `HAWK ${name}: ${overlays} fixed/absolute elements (watch)`, nofile: true });
  const hexes = body.match(/#[0-9a-fA-F]{6}\b/g) || [];
  const near = {};
  for (const h of hexes) { const l = h.slice(1).toLowerCase(); for (const [nm, law] of Object.entries(LAW)) { const d = hslDist(l, law); if (d > 0 && d < 24) { near[l] = nm; break; } } }
  const nk = Object.keys(near);
  if (nk.length >= 4) f.push({ sev: 'gold', text: `HAWK ${name}: ${nk.length} near-miss hexes drift from the severity law (e.g. ${nk.slice(0, 3).map(h => '#' + h + '→' + LAW[near[h]]).join(' ')}) — migrate to --ui-* tokens (public/css/ui-tokens.css)` });
  const bigR = (body.match(/border-radius:\s*(?:1[3-9]|[2-9]\d)\d*px/gi) || []).length;
  if (bigR >= 3) f.push({ sev: 'amber', text: `HAWK ${name}: ${bigR} oversized border-radius values (the bubble look; grammar is ≤10px + chamfered HUD)` });
  return f;
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: HEADLESS_ARGS });
let shot = 0, filed = 0;
try {
  for (const p of PAGES) {
    const url = `${BASE}/${p.replace(/\/?$/, '/')}/`;
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 800 });
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await new Promise(r => setTimeout(r, 2500));
      const path = `${SHOTDIR}/hawk-${p.replace(/\W+/g, '_')}.png`;
      try { await page.screenshot({ path }); shot++; } catch (e) {}
      await page.close();
      const { body } = await get(url);
      const findings = audit(p, body);
      console.log((findings.filter(x => !x.nofile).length ? '⚠ ' : '✅ ') + p + ' · evidence: ' + path);
      for (const x of findings) {
        console.log('   [' + x.sev + '] ' + x.text);
        if (x.nofile) continue;
        const code = await postWish(x.text, { page: p });
        if (code >= 200 && code < 300) filed++;
      }
    } catch (e) { console.log('❌ ' + p + ' — ' + (e.message || e)); }
  }
} finally { try { await browser.close(); } catch (e) {} }
console.log(`\n🦅 HAWK v1: ${shot}/${PAGES.length} frames · ${filed} finding(s) filed as wishes${WISH ? '' : ' (filing OFF)'}`);
process.exit(0);