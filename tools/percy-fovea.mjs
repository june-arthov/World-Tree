#!/usr/bin/env node
/* tools/percy-fovea.mjs — Percy #6 FOVEATED ATTENTION ("Percy looks where it matters").
 *
 * Instead of one whole-frame screenshot, Percy reads the PerfScope telemetry (the
 * worst render-cost offender), projects that object's screen position through the live
 * camera, and captures a HIGH-RES crop around just that region for the vision model.
 * Cheaper + sharper diagnosis than a full 1280x800 frame — and it spends perception
 * where the uncertainty is (the heaviest object / a flagged artifact).
 *
 * This is the last item in PERCY-PERCEPTION-UPGRADES.md build order (1 context → 5
 * grounded → 2 hearing → 4 deltas → 3 stereo → 6 foveated). It composes the organs that
 * already exist: PerfScope (worst offender) + the headless shoot loop of percy-eye.mjs
 * + the same vision lane (/api/kimi/ask). No new surface, no new key.
 *
 * Degrades gracefully: if PerfScope isn't attached, the offender can't be found, or the
 * object is off-screen/behind the camera, it falls back to the full-frame shot (same as
 * percy-eye) so the loop still runs.
 *
 * Usage:
 *   node tools/percy-fovea.mjs [scape...]             # dry-run: foveated crop + analyse, PRINT
 *   node tools/percy-fovea.mjs forge loom --wish      # file the wishes
 *   node tools/percy-fovea.mjs forge --wish --max 2   # cap wishes (default 3)
 *   node tools/percy-fovea.mjs --shot                 # archive the crop to percy-shots gallery
 *   BASE=http://127.0.0.1:3000 node tools/percy-fovea.mjs forge
 *
 * VISION PROVIDER: same as percy-eye.mjs — server /api/kimi/ask by default, or a funded
 * OpenAI-compatible model via LLM_VISION_KEY / LLM_VISION_MODEL / LLM_VISION_BASE_URL.
 */

// ── pure core (node-testable) ────────────────────────────────────────────────
// Given a projected NDC point (x,y in [-1,1], z = camera-space depth, >1 = behind camera)
// and a viewport + half-crop size, return the clamped pixel crop rect, or null if the
// point is off-screen / behind the camera.
export function foveaRect(ndcX, ndcY, ndcZ, vw, vh, half) {
  if (ndcZ > 1) return null;                    // behind the camera
  const px = (ndcX * 0.5 + 0.5) * vw;
  const py = (-ndcY * 0.5 + 0.5) * vh;          // NDC y is up, screen y is down
  const onScreen = px >= 0 && px <= vw && py >= 0 && py <= vh;
  if (!onScreen) return null;
  const side = Math.min(half * 2, vw, vh);      // never larger than the viewport
  const x = Math.max(0, Math.min(vw - side, Math.round(px - side / 2)));
  const y = Math.max(0, Math.min(vh - side, Math.round(py - side / 2)));
  return { x, y, width: side, height: side, centerX: Math.round(px), centerY: Math.round(py) };
}

// ── self-test (node tools/percy-fovea.mjs --test) ────────────────────────────
import { strictEqual, ok } from 'node:assert';
const TEST = process.argv.includes('--test');
if (TEST) {
  // center → centered crop
  const c = foveaRect(0, 0, 0.5, 1280, 800, 220);
  ok(c, 'center point yields a crop');
  strictEqual(c.x, 1280 / 2 - 220, 'centered x');
  strictEqual(c.y, 800 / 2 - 220, 'centered y');
  strictEqual(c.width, 440, 'crop side = 2*half');
  // top-left NDC (-1, +1) → near origin, clamped to 0
  const tl = foveaRect(-1, 1, 0.5, 1280, 800, 220);
  strictEqual(tl.x, 0, 'left clamp');
  strictEqual(tl.y, 0, 'top clamp');
  // behind camera → null
  strictEqual(foveaRect(0, 0, 1.5, 1280, 800, 220), null, 'behind camera null');
  // off-screen → null
  strictEqual(foveaRect(-2, 0, 0.5, 1280, 800, 220), null, 'off-screen null');
  // side clamp when half > viewport
  const big = foveaRect(0, 0, 0.5, 400, 300, 500);
  strictEqual(big.width, 300, 'crop clamped to viewport min side');
  console.log('foveaRect self-test: 7 assertions passed');
  process.exit(0);
}

// ── the foveated shoot loop ─────────────────────────────────────────────────
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const argv = process.argv.slice(2);
const FILE = argv.includes('--wish');
const SHOT = argv.includes('--shot');
const maxI = argv.indexOf('--max');
const MAX = maxI >= 0 ? Math.max(1, parseInt(argv[maxI + 1], 10) || 3) : 3;
const roundI = argv.indexOf('--round');
const ROUND = roundI >= 0 ? String(argv[roundI + 1] || '').slice(0, 40) : new Date().toISOString().slice(0, 10);
const valArg = i => (maxI >= 0 && i === maxI + 1) || (roundI >= 0 && i === roundI + 1);
const scapes = argv.filter((a, i) => !a.startsWith('--') && !valArg(i));
if (!scapes.length) scapes.push('forge');
const HALF = 220;   // crop half-size in px (440x440 region)

const VKEY = process.env.LLM_VISION_KEY || '';
const VBASE = (process.env.LLM_VISION_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
const VMODEL = process.env.LLM_VISION_MODEL || 'google/gemini-2.0-flash-001';

function auditPrompt(scape, offender) {
  const focus = offender
    ? `Percy has FOVEATED on one specific thing: "${offender.name}" — the worst render-cost object`
      + ` in the scene (${Math.round(offender.pct)}% of all triangles, ${offender.tris} tris).`
      + ` This crop is centred on that object. DIAGNOSE IT specifically — its geometry, texture,`
      + ` material, or placement cost — not the whole scene.`
    : `Percy could not isolate a single offender (PerfScope absent or the object off-screen),`
      + ` so this is a full-frame shot.`;
  return `This is ${focus ? 'a FOVEATED CROP of' : 'a screenshot of'} the "${scape}" surface.`
    + ` As Percy the perception bee, TASTE it as a designer: what is warm, what is cold, what is`
    + ` OFF? Find real, actionable, buildable issues. Output ONLY up to ${MAX} lines, each`
    + ` starting exactly "WISH: " then ONE concise, specific, buildable improvement (<140 chars,`
    + ` name the component/object if you can). No preamble, no numbering, no other prose.`;
}

// Boot the scape, wait for the loop, read PerfScope, and project the worst offender to a
// crop rect. Returns { b64, offender, fullFallback } — b64 is the foveated crop (or full
// frame on fallback).
async function shoot(browser, scape) {
  const url = `${BASE}/${scape}/`;
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1280, height: 800 });
    let navErr = null;
    for (let a = 0; a < 2; a++) {
      try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 }); navErr = null; break; }
      catch (e) { navErr = e; }
    }
    if (navErr) throw navErr;
    await page.evaluate(() => {
      const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
        .find(el => /enter|take a seat|start|forge|cockpit/i.test(el.textContent || ''));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 8000));  // let the loop run (swiftshader is slow)

    // Read the worst offender + project its world position to a screen crop rect.
    const roi = await page.evaluate((half) => {
      try {
        const PS = window.PerfScope && window.PerfScope.get && window.PerfScope.get();
        const scene = window.builderScene || window.scene;
        const camera = window.builderCamera || window.camera;
        const THREE = window.THREE || (window.builderScene && window.builderScene.__three);
        if (!PS || !PS.offenders || !PS.offenders.length || !scene || !camera || !THREE) return null;
        const target = PS.offenders[0];
        let obj = null;
        scene.traverse(o => { if (!obj && o && (o.name === target.name || (o.geometry && o.geometry.type === target.name))) obj = o; });
        if (!obj) return null;
        // world-space bounding-box center (falls back to object position)
        let cx = 0, cy = 0, cz = 0;
        try {
          const box = new THREE.Box3().setFromObject(obj);
          const c = box.getCenter(new THREE.Vector3());
          cx = c.x; cy = c.y; cz = c.z;
        } catch (e) {
          const p = obj.getWorldPosition ? obj.getWorldPosition(new THREE.Vector3()) : obj.position;
          if (p) { cx = p.x; cy = p.y; cz = p.z; }
        }
        camera.updateMatrixWorld();
        camera.updateProjectionMatrix();
        const v = new THREE.Vector3(cx, cy, cz).project(camera);
        const px = (v.x * 0.5 + 0.5) * window.innerWidth;
        const py = (-v.y * 0.5 + 0.5) * window.innerHeight;
        const onScreen = v.z <= 1 && px >= 0 && px <= window.innerWidth && py >= 0 && py <= window.innerHeight;
        if (!onScreen) return { offender: target, offscreen: true };
        const side = Math.min(half * 2, window.innerWidth, window.innerHeight);
        return {
          offender: target,
          clip: {
            x: Math.max(0, Math.min(window.innerWidth - side, Math.round(px - side / 2))),
            y: Math.max(0, Math.min(window.innerHeight - side, Math.round(py - side / 2))),
            width: side, height: side
          }
        };
      } catch (e) { return null; }
    }, HALF);

    if (roi && roi.clip) {
      // FOVEATED: high-res crop centred on the heaviest object
      const buf = await page.screenshot({ type: 'jpeg', quality: 70, clip: roi.clip });
      return { b64: Buffer.from(buf).toString('base64'), offender: roi.offender, fallback: false };
    }
    // fallback: full frame (PerfScope absent / object off-screen / behind camera)
    const buf = await page.screenshot({ type: 'jpeg', quality: 70 });
    return { b64: Buffer.from(buf).toString('base64'), offender: (roi && roi.offender) || null, fallback: true };
  } finally { try { await page.close(); } catch (e) {} }
}

async function visionSovereign(scape, offender, b64) {
  const r = await fetch(`${VBASE}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${VKEY}` },
    body: JSON.stringify({
      model: VMODEL, max_tokens: 700, temperature: 0.5,
      messages: [
        { role: 'system', content: 'You are Percy, the golden World-Tree perception bee. You TASTE surfaces and name what is warm, cold, or off.' },
        { role: 'user', content: [
          { type: 'text', text: auditPrompt(scape, offender) },
          { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b64 } }
        ] }
      ]
    })
  });
  const j = await r.json().catch(() => ({}));
  return String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || (j.error && j.error.message) || j.error || '');
}

async function vision(scape, offender, b64) {
  if (VKEY) { try { return await visionSovereign(scape, offender, b64); } catch (e) { return 'vision error: ' + e.message; } }
  const r = await fetch(`${BASE}/api/kimi/ask`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: auditPrompt(scape, offender).slice(0, 1000), image: b64, imageType: 'jpeg', model: 'kimi-k3', maxTokens: 2000 })
  });
  const j = await r.json().catch(() => ({}));
  return String(j.text || j.error || '');
}

async function fileWish(scape, text) {
  const r = await fetch(`${BASE}/api/wishlist`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      agent: 'percy', text, source: 'percy-fovea', priority: 2,
      tags: ['percy-fovea', 'round:' + ROUND, 'scape:' + scape],
      context: { origin: 'percy-fovea', scape, by: 'percy', why: 'foveated visual audit round ' + ROUND, where: `${BASE}/${scape}/`, route: 'council' }
    })
  });
  return r.ok;
}

async function archive(scape, b64) {
  try {
    const r = await fetch(`${BASE}/api/forge/percy-shot`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dataUrl: 'data:image/jpeg;base64,' + b64, note: 'percy-fovea ' + scape })
    });
    const j = await r.json().catch(() => ({}));
    return j.url || null;
  } catch (e) { return null; }
}

(async () => {
  console.log(`🐝 percy-fovea → ${BASE}  scapes=[${scapes.join(', ')}]  round=${ROUND}  vision=${VKEY ? VMODEL + ' (sovereign)' : 'server/Kimi (kimi-k3)'}  ${FILE ? 'FILING wishes' : 'dry-run'} (max ${MAX}/scape)`);
  const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
  let filed = 0, seen = 0;
  try {
    for (const scape of scapes) {
      let shot;
      try { shot = await shoot(browser, scape); }
      catch (e) { console.log(`  ✗ ${scape}: screenshot failed — ${e.message.split('\n')[0]}`); continue; }
      const mode = shot.fallback ? 'full-frame (fallback)' : `foveated → "${shot.offender.name}" (${Math.round(shot.offender.pct)}%)`;
      const shotUrl = SHOT ? await archive(scape, shot.b64) : null;
      const reply = await vision(scape, shot.offender, shot.b64);
      if (/offline|no LLM|rate limit|hit an error|credit balance|invalid_request|unauthor/i.test(reply)) {
        console.log(`  ⚠ ${scape}: vision unavailable — ${reply.slice(0, 120)}`);
        continue;
      }
      const wishes = reply.split('\n').map(l => l.trim())
        .filter(l => /^WISH:/i.test(l)).map(l => l.replace(/^WISH:\s*/i, '').slice(0, 140)).filter(Boolean).slice(0, MAX);
      console.log(`\n  👁  ${scape} [${mode}]${shotUrl ? '  [shot ' + shotUrl + ']' : ''} — ${wishes.length} wish(es):`);
      if (!wishes.length) { console.log(`     (Percy saw nothing to wish for; raw reply: ${reply.slice(0, 120)})`); continue; }
      for (const w of wishes) {
        seen++;
        if (FILE) { const ok = await fileWish(scape, w); if (ok) filed++; console.log(`     ${ok ? '✦ filed' : '✗ failed'}: ${w}`); }
        else console.log(`     ✦ ${w}`);
      }
    }
  } finally { await browser.close(); }
  console.log(`\n🐝 done — ${seen} wish(es) ${FILE ? `, ${filed} filed to /api/wishlist` : '(dry-run; add --wish to file)'}.`);
})();
