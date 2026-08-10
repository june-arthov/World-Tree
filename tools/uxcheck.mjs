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

// ── SV3: THE TOUCH PASS ───────────────────────────────────────────────────────────────────────
// Added 2026-08-09. SV1/SV2 above analyse zones and overlap at ONE desktop viewport (1280x800), which
// is how three real defects reached master's phone with every gate green:
//   · 51 of 52 controls in a panel were under 44px — the checker enumerated `button` and the panel was
//     built from divs, labels and inputs
//   · a page silently zoomed itself to 76% to fit, and "no horizontal scroll" was TRUE afterwards
//   · a chat input sat below the visible edge while its panel's rect fitted perfectly
// Each assertion was truthful and each conclusion was wrong, because it measured the container and not
// the use (rnd/FOUNDATIONS-BUILD-PHASES.md P6.1). This pass asks the three questions a finger asks.
//
// It reports; it does not fail the run. Zone/overlap findings and touch findings are different kinds of
// problem and squashing them into one exit code would make both easier to ignore.
const MIN_TAP = 44;                       // Apple HIG · WCAG 2.5.5 Target Size (Minimum)
const PHONE = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 '
  + '(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

function touchProbe(min) {
  const vis = (e) => {
    const c = getComputedStyle(e);
    if (c.display === 'none' || c.visibility === 'hidden' || c.opacity === '0') return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // enumerate by WHAT A FINGER HITS, not by one tag the checker happened to be written around
  const all = [...document.querySelectorAll(
    'button,[role="button"],a[href],input,select,textarea,label,summary,[onclick],[tabindex]')]
    .filter(vis)
    // a checkbox inside a big enough label is covered by the LABEL's target area
    .filter((e) => { if (e.type !== 'checkbox' && e.type !== 'radio') return true;
      const l = e.closest('label'); return !(l && l.getBoundingClientRect().height >= min); });

  // A rect smaller than 44px is NOT automatically a violation: a control can carry an expanded hit
  // area (a transparent ::after, or padding on a wrapper) so a finger still lands on it. Measuring the
  // element's own box and calling that the target is the same container-not-use error this pass exists
  // to catch — so probe what elementFromPoint actually returns at finger distance, and only report the
  // ones where nothing catches the touch.
  const hits = (e, dx, dy) => {
    const r = e.getBoundingClientRect();
    const t = document.elementFromPoint(r.left + r.width / 2 + dx, r.top + r.height / 2 + dy);
    return !!t && (t === e || e.contains(t) || t.contains(e));
  };
  const effectiveTarget = (e) => {
    const r = e.getBoundingClientRect();
    const reach = min / 2 - 2;                       // just inside the 44px box, so edges are honest
    const vert = (hits(e, 0, -reach) ? 1 : 0) + (hits(e, 0, reach) ? 1 : 0);
    const horz = (hits(e, -reach, 0) ? 1 : 0) + (hits(e, reach, 0) ? 1 : 0);
    return {
      h: r.height >= min ? r.height : (vert === 2 ? min : r.height),
      w: r.width >= min ? r.width : (horz === 2 ? min : r.width),
      expanded: (r.height < min && vert === 2) || (r.width < min && horz === 2)
    };
  };

  const small = all.filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.height >= min && r.width >= min) return false;
    const eff = effectiveTarget(e);
    return eff.h < min || eff.w < min;               // still short AFTER accounting for the hit area
  }).map((e) => ({
    tag: e.tagName.toLowerCase(),
    id: e.id || null,
    label: (e.textContent || e.value || e.getAttribute('aria-label') || '').trim().slice(0, 24),
    w: Math.round(e.getBoundingClientRect().width),
    h: Math.round(e.getBoundingClientRect().height),
    owner: ((e.closest('[id]') || {}).id) || null
  }));

  // Anything interactive a finger genuinely CANNOT reach. Being outside the viewport is not enough:
  // an item in a scrollable list is off-screen and perfectly reachable — you scroll to it. Flagging
  // those would make the tool cry wolf, and a gate that cries wolf is one people learn to ignore.
  // So: off-screen AND with no scrollable ancestor that could bring it into view.
  const scrollableAncestor = (e) => {
    for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) {
      const c = getComputedStyle(n);
      const canY = /(auto|scroll)/.test(c.overflowY) && n.scrollHeight > n.clientHeight + 2;
      const canX = /(auto|scroll)/.test(c.overflowX) && n.scrollWidth > n.clientWidth + 2;
      if (canY || canX) return true;
    }
    return false;
  };
  const offscreen = all.filter((e) => {
    const r = e.getBoundingClientRect();
    const out = r.bottom > innerHeight + 1 || r.top < -1 || r.right > innerWidth + 1 || r.left < -1;
    return out && !scrollableAncestor(e);
  }).map((e) => ({ tag: e.tagName.toLowerCase(), id: e.id || null,
    label: (e.textContent || '').trim().slice(0, 24),
    owner: ((e.closest('[id]') || {}).id) || null }));

  // THE ZOOM TELL: the layout viewport and the visual viewport agree unless the browser has rescaled
  // the page to fit something wider than the screen. After that rescale, scrollWidth === innerWidth and
  // a "no horizontal overflow" check reads clean while the whole page is shrunk.
  const layoutW = document.documentElement.clientWidth;
  const zoomed = layoutW !== innerWidth;

  const expanded = all.filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.height >= min && r.width >= min) return false;
    return !effectiveTarget(e).h || effectiveTarget(e).expanded;
  }).length;

  return { interactive: all.length, small, offscreen, expanded, layoutW, visualW: innerWidth, zoomed,
    scrollW: document.documentElement.scrollWidth };
}

// WHAT IS MAKING THE PAGE TOO WIDE — the hunt that used to be done by hand.
//
// The touch pass can already SAY a page has rescaled, and that was the state of things while the same
// bug was found three times in one day by hand: /roundtable/ #tools, and the forge's #toolbar and
// #drxr-menubar. All three were the identical shape — `position:fixed; left:50%; translateX(-50%)` on a
// bar wider than the screen — and each time the tool reported the symptom and a human hunted the cause.
//
// The hunt only works with mobile emulation OFF. Under emulation the browser has already zoomed out to
// fit, so every element measures inside the (widened) visual viewport and nothing looks too big. With
// emulation off at the same CSS width, the offenders stick out and can be named.
//
// It reports only UNCLIPPED elements: a child inside an overflow:auto/hidden ancestor is contained and
// does not extend the page, so listing it would be noise — the same cry-wolf failure the touch pass was
// corrected for twice.
function overflowProbe(width) {
  const out = [];
  const els = document.querySelectorAll('*');
  for (const e of els) {
    const c = getComputedStyle(e);
    if (c.display === 'none' || c.visibility === 'hidden') continue;
    const r = e.getBoundingClientRect();
    if (r.height <= 0 || r.right <= width + 1) continue;
    let clipped = false;
    for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) {
      if (/(hidden|auto|scroll|clip)/.test(getComputedStyle(n).overflowX)) { clipped = true; break; }
    }
    if (clipped) continue;

    // ROLL UP TO THE THING SOMEBODY CAN FIX. The widest element is usually a leaf — `div.drxr-menu`,
    // a label inside a bar. Nobody fixes a label; they fix the bar. So walk up to the nearest
    // positioned ancestor carrying an id and report THAT, with the leaf kept as evidence. A finding
    // you cannot act on is half a finding.
    let box = e, boxC = c;
    const isControl = (el) => /^(button|a|input|select|textarea|label|summary)$/i.test(el.tagName)
      || el.hasAttribute('onclick') || el.getAttribute('role') === 'button';
    for (let n = e; n && n !== document.body; n = n.parentElement) {
      const nc = getComputedStyle(n);
      // Skip the control itself: #btn-splatpaint is positioned and has an id, but nobody fixes a
      // button — they fix the bar it sits in. Take the first positioned, id-carrying CONTAINER.
      if (isControl(n) || n.children.length < 2) continue;
      if (nc.position === 'fixed' || nc.position === 'absolute' || nc.position === 'sticky') {
        if (n.id) { box = n; boxC = nc; break; }
      }
    }
    const centred = boxC.position === 'fixed' && /matrix|translate/i.test(boxC.transform || '')
      && boxC.transform !== 'none'
      && (boxC.left === '50%' || (parseFloat(boxC.left) > 0 && parseFloat(boxC.left) < width));
    // If no positioned container was found above it, fall back to the nearest id-carrying ANCESTOR
    // (excluding the element itself) so the report still points at something with a name in the CSS.
    if (box === e && e.parentElement) {
      const up = e.parentElement.closest('[id]');
      if (up) { box = up; boxC = getComputedStyle(up); }
    }
    const name = (el) => el.id ? '#' + el.id : el.tagName.toLowerCase()
      + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : '');
    out.push({
      sel: name(box), leaf: box === e ? null : name(e),
      right: Math.round(r.right), width: Math.round(r.width), pos: boxC.position, centred,
      owner: ((e.closest('[id]') || {}).id) || null
    });
  }
  out.sort((a, b) => b.right - a.right);
  const seen = new Set();
  const rolled = out.filter((o) => { if (seen.has(o.sel)) return false; seen.add(o.sel); return true; });
  out.length = 0; out.push(...rolled);      // one row per fixable container, widest first
  // The determinant is the element whose right edge equals the page width — that is the one deciding
  // how far the browser must zoom out.
  const pageW = document.documentElement.scrollWidth;
  return { pageW, viewport: width, offenders: out.slice(0, 8),
    determinant: out.find((o) => Math.abs(o.right - pageW) < 2) || out[0] || null };
}

async function runTouch(browser, p) {
  const url = `${BASE}/${p}${p && !p.endsWith('/') ? '/' : ''}`;
  const page = await browser.newPage();
  try {
    await page.setViewport(PHONE);
    await page.setUserAgent(PHONE_UA);
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message.split('\n')[0].slice(0, 80)));
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.evaluate(() => { const b = document.getElementById('start')
      || Array.from(document.querySelectorAll('button')).find((x) => /start|begin|enter/i.test(x.textContent || ''));
      if (b) b.click(); });
    await new Promise((r) => setTimeout(r, 6000));
    const t = await page.evaluate(touchProbe, MIN_TAP);

    // Only hunt the cause when there IS one. A healthy page pays nothing for this.
    let cause = null;
    if (t.zoomed) {
      const bare = await browser.newPage();
      try {
        await bare.setViewport({ width: PHONE.width, height: PHONE.height });   // emulation OFF, on purpose
        await bare.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await bare.evaluate(() => { const b = document.getElementById('start')
          || Array.from(document.querySelectorAll('button')).find((x) => /start|begin|enter/i.test(x.textContent || ''));
          if (b) b.click(); });
        await new Promise((r) => setTimeout(r, 6000));
        cause = await bare.evaluate(overflowProbe, PHONE.width);
      } catch (e) { cause = { error: e.message.split('\n')[0].slice(0, 60) }; }
      finally { try { await bare.close(); } catch (e) {} }
    }
    return { path: p || '(landing)', ...t, cause, pageErrors: errs.length };
  } catch (e) {
    return { path: p || '(landing)', error: e.message.split('\n')[0].slice(0, 90) };
  } finally { try { await page.close(); } catch (e) {} }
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
        if (FILE) { const ok = await fileWish(p, f); if (ok) filed++; console.log(`     ${ok ? '✦ filed' : '✦'} ${f}`); }
        else console.log(`     ✦ ${f}`);
      }

      // ── SV3 touch pass, same page on a phone ────────────────────────────────────────────────
      const t = await runTouch(browser, p);
      if (t.error) { console.log(`     ✗ touch pass: ${t.error}`); continue; }
      console.log(`     📱 390x844 — ${t.interactive} interactive · ${t.small.length} under ${MIN_TAP}px`
        + (t.expanded ? ` (${t.expanded} small but hit-expanded — not counted)` : '')
        + ` · ${t.offscreen.length} unreachable${t.pageErrors ? ' · ' + t.pageErrors + ' page errors' : ''}`);
      if (t.zoomed) {
        if (t.cause && t.cause.determinant) {
          const d = t.cause.determinant;
          console.log(`       ✦ WHAT IS MAKING IT WIDE: ${d.sel}`
            + (d.leaf ? ` (via ${d.leaf})` : '') + ` reaches x=${d.right} `
            + `— page ${t.cause.pageW}px vs screen ${t.cause.viewport}px`);
          if (d.centred) {
            console.log('         ↳ a CENTRED FIXED BAR (position:fixed + translate). Same shape as '
              + '/roundtable/ #tools and forge #toolbar — fix: below the desktop width stop centring, '
              + 'span the screen, overflow-x:auto, children flex:0 0 auto.');
          }
          const others = t.cause.offenders.filter((o) => o.sel !== d.sel).slice(0, 3);
          if (others.length) {
            console.log('         also over the edge: '
              + others.map((o) => `${o.sel}→x=${o.right}`).join(', '));
          }
        }
        const f = `page RESCALED on a phone: layout ${t.layoutW}px vs visual ${t.visualW}px `
          + `(scrollWidth ${t.scrollW}) — something is wider than the screen, and a "no horizontal `
          + `overflow" check reads CLEAN after the browser shrinks to fit`;
        if (FILE) { const ok = await fileWish(p, f); if (ok) filed++; }
        console.log(`     ✦ ${f}`);
      }
      if (t.small.length) {
        // group by owning panel — "13 under 44px in #df-hdri" is actionable, thirteen lines are not
        const by = {};
        for (const x of t.small) { const k = x.owner || '(no id)'; (by[k] = by[k] || []).push(x); }
        for (const owner of Object.keys(by).sort((a, b) => by[b].length - by[a].length)) {
          const list = by[owner];
          const worst = list.slice().sort((a, b) => (a.h * a.w) - (b.h * b.w))[0];
          const f = `${list.length} touch target(s) under ${MIN_TAP}px in ${owner} `
            + `— smallest ${worst.tag}${worst.label ? ' "' + worst.label + '"' : ''} at ${worst.w}x${worst.h}px`;
          if (FILE) { const ok = await fileWish(p, f); if (ok) filed++; }
          console.log(`     ✦ ${f}`);
        }
      }
      if (t.offscreen.length) {
        const f = `${t.offscreen.length} interactive element(s) outside the phone viewport — `
          + t.offscreen.slice(0, 3).map((x) => x.owner || x.tag).join(', ');
        if (FILE) { const ok = await fileWish(p, f); if (ok) filed++; }
        console.log(`     ✦ ${f}`);
      }
      if (!t.small.length && !t.offscreen.length && !t.zoomed) {
        console.log('     ✓ touch clean — every target reachable at 44px, no rescale');
      }
    }
  } finally { await browser.close(); }
  console.log(`\n📐 done${FILE ? ` — ${filed} wishes filed` : ' (dry-run; --wish to file)'}.`);
})();
