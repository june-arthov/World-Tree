#!/usr/bin/env node
/* tools/uxcheck.mjs — SV1+SV2 (rnd/SUPERVISION-CV-INGEST.md): UX zone/overlap analyzer.
 *
 * SV1 = the JS Detections contract: every UI/scene element normalizes to
 *   { xyxy:[x1,y1,x2,y2], kind, id, conf }   (supervision's model-agnostic Detections,
 * on OUR ground truth — DOM getBoundingClientRect + Three camera-projection. Zero ML.)
 *
 * SV2 = zones + overlap + dead-space over those detections:
 *   3×3 screen zones (corners/edges/center) → occupancy per zone, overlapping fixed-panel
 *   pairs, offscreen strays, viewport coverage. Output = a UX zone report; --wish files
 *   each finding as a context-stamped wish (source:ux-zone) so R&D rounds build from it.
 *
 * Usage:
 *   node tools/uxcheck.mjs [path...]          # default: "" (landing) and forge
 *   node tools/uxcheck.mjs forge --wish       # file findings as wishes
 *   BASE=http://127.0.0.1:3000 node tools/uxcheck.mjs
 */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const argv = process.argv.slice(2);
const FILE = argv.includes('--wish');
const paths = argv.filter(a => !a.startsWith('--'));
if (!paths.length) paths.push('', 'forge');

const ZONES = ['top-left', 'top-center', 'top-right', 'mid-left', 'center', 'mid-right', 'bottom-left', 'bottom-center', 'bottom-right'];

// SV1: in-page detections — DOM panels (fixed/absolute, visible) + biggest canvas + Three objects
function extractDetections() {
  const W = innerWidth, H = innerHeight, out = [];
  // DOM adapter: every visible fixed/absolute element directly under body (the floating-panel class)
  for (const el of document.body.children) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) continue;
    out.push({ xyxy: [r.left, r.top, r.right, r.bottom], kind: el.tagName === 'CANVAS' ? 'canvas' : 'panel',
      id: el.id || el.className.toString().split(' ')[0] || el.tagName.toLowerCase(), conf: 1 });
  }
  // Three adapter (best-effort): project named scene objects to screen
  try {
    const S = window.builderScene, C = window.builderCamera;
    if (S && C && window.THREE) {
      let n = 0;
      S.traverse(o => {
        if (n >= 40 || !o.isMesh || !o.name) return;
        const v = new THREE.Vector3(); o.getWorldPosition(v); v.project(C);
        if (v.z > 1) return; // behind camera
        const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
        out.push({ xyxy: [x - 12, y - 12, x + 12, y + 12], kind: 'mesh', id: o.name.slice(0, 40), conf: 0.8 }); n++;
      });
    }
  } catch (e) {}
  return { w: W, h: H, detections: out };
}

// SV2: zone/overlap math (node-side, pure)
export function analyze({ w, h, detections }) {
  // full-viewport rects are overlay LAYERS (label layers, backdrops), not panels —
  // counting them as panels makes everything "overlap" and coverage read 100% falsely.
  const isOverlay = d => ((d.xyxy[2] - d.xyxy[0]) * (d.xyxy[3] - d.xyxy[1])) >= 0.85 * w * h;
  const overlays = detections.filter(d => d.kind === 'panel' && isOverlay(d)).map(d => d.id);
  const panels = detections.filter(d => d.kind === 'panel' && !isOverlay(d));
  const zoneOf = d => {
    const cx = (d.xyxy[0] + d.xyxy[2]) / 2, cy = (d.xyxy[1] + d.xyxy[3]) / 2;
    const col = cx < w / 3 ? 0 : cx < 2 * w / 3 ? 1 : 2, row = cy < h / 3 ? 0 : cy < 2 * h / 3 ? 1 : 2;
    return ZONES[row * 3 + col];
  };
  const zones = {}; ZONES.forEach(z => zones[z] = []);
  const offscreen = [];
  for (const p of panels) {
    if (p.xyxy[2] < 0 || p.xyxy[0] > w || p.xyxy[3] < 0 || p.xyxy[1] > h) { offscreen.push(p.id); continue; }
    zones[zoneOf(p)].push(p.id);
  }
  // overlapping pairs (intersection area ≥ 40% of the smaller panel)
  const overlaps = [];
  for (let i = 0; i < panels.length; i++) for (let j = i + 1; j < panels.length; j++) {
    const a = panels[i].xyxy, b = panels[j].xyxy;
    const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
    const iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const inter = ix * iy;
    const small = Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]));
    if (small > 0 && inter / small >= 0.4) overlaps.push(panels[i].id + ' × ' + panels[j].id);
  }
  // coverage: how much viewport the panels claim (rough union via 24×24 grid)
  const G = 24, cells = new Uint8Array(G * G);
  for (const p of panels) {
    const x1 = Math.max(0, Math.floor(p.xyxy[0] / w * G)), x2 = Math.min(G - 1, Math.floor(p.xyxy[2] / w * G));
    const y1 = Math.max(0, Math.floor(p.xyxy[1] / h * G)), y2 = Math.min(G - 1, Math.floor(p.xyxy[3] / h * G));
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) cells[y * G + x] = 1;
  }
  const coverage = Math.round(cells.reduce((a, b) => a + b, 0) / (G * G) * 100);
  // findings — concrete, wishable
  const findings = [];
  for (const z of ZONES) if (zones[z].length >= 3) findings.push(`${zones[z].length} panels crowd the ${z} zone (${zones[z].slice(0, 4).join(', ')}) — stack/dock them`);
  for (const o of overlaps.slice(0, 5)) findings.push(`panels overlap ≥40%: ${o} — collides, needs offset or merge`);
  if (offscreen.length) findings.push(`${offscreen.length} panel(s) fully offscreen (${offscreen.slice(0, 3).join(', ')}) — dead weight or lost drag`);
  if (coverage > 55) findings.push(`floating panels cover ${coverage}% of viewport — content buried, gate or dock more of them`);
  return { panels: panels.length, overlays, meshes: detections.filter(d => d.kind === 'mesh').length, zones, overlaps, offscreen, coverage, findings };
}

async function run(browser, p) {
  const url = `${BASE}/${p}${p && !p.endsWith('/') ? '/' : ''}`;
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.evaluate(() => { const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big')).find(el => /enter|start|forge/i.test(el.textContent || '')); if (b) b.click(); });
    await new Promise(r => setTimeout(r, 6000));
    const raw = await page.evaluate(extractDetections);
    return { path: p || '(landing)', ...analyze(raw) };
  } catch (e) { return { path: p || '(landing)', error: e.message.split('\n')[0].slice(0, 90) }; }
  finally { try { await page.close(); } catch (e) {} }
}

async function fileWish(where, text) {
  const r = await fetch(`${BASE}/api/wishlist`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agent: 'uxcheck', text: '[ux-zone] ' + text, priority: 3, source: 'ux-zone',
      tags: ['ux-zone', 'scape:' + (where || 'landing')],
      context: { origin: 'ux-zone', scape: where || 'landing', by: 'uxcheck', why: 'zone/overlap geometry audit', where: `${BASE}/${where}`, route: 'council' } }) });
  return r.ok;
}

// node self-test of the pure zone math (no browser needed): `node tools/uxcheck.mjs --selftest`
if (argv.includes('--selftest')) {
  const t = analyze({ w: 900, h: 900, detections: [
    { xyxy: [10, 10, 100, 100], kind: 'panel', id: 'a', conf: 1 },
    { xyxy: [20, 20, 110, 110], kind: 'panel', id: 'b', conf: 1 },   // overlaps a
    { xyxy: [15, 15, 95, 95], kind: 'panel', id: 'c', conf: 1 },     // crowds top-left
    { xyxy: [2000, 10, 2100, 100], kind: 'panel', id: 'gone', conf: 1 } // offscreen
  ] });
  const ok = t.zones['top-left'].length === 3 && t.overlaps.length >= 1 && t.offscreen[0] === 'gone' && t.findings.length >= 3;
  console.log(ok ? 'uxcheck self-test: OK' : 'uxcheck self-test: FAIL ' + JSON.stringify(t));
  process.exit(ok ? 0 : 1);
}

(async () => {
  console.log(`📐 uxcheck (SV1+SV2) → ${BASE}  [${paths.map(p => p || '(landing)').join(', ')}]  ${FILE ? 'FILING wishes' : 'dry-run'}`);
  const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
  let filed = 0;
  try {
    for (const p of paths) {
      const r = await run(browser, p);
      if (r.error) { console.log(`  ✗ ${r.path}: ${r.error}`); continue; }
      console.log(`\n  📐 ${r.path} — ${r.panels} panels · ${r.meshes} meshes · ${r.overlaps.length} overlaps · ${r.coverage}% covered`);
      const hot = ZONES.filter(z => r.zones[z].length).map(z => `${z}:${r.zones[z].length}`).join('  ');
      if (hot) console.log(`     zones  ${hot}`);
      if (!r.findings.length) console.log('     ✓ no zone/overlap findings — layout clean');
      for (const f of r.findings) {
        if (FILE) { const ok = await fileWish(p, f); if (ok) filed++; console.log(`     ${ok ? '✦ filed' : '✗'}: ${f}`); }
        else console.log(`     ✦ ${f}`);
      }
    }
  } finally { await browser.close(); }
  console.log(`\n📐 done${FILE ? ` — ${filed} wishes filed` : ' (dry-run; --wish to file)'}.`);
})();
