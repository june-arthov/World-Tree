#!/usr/bin/env node
/* forgecheck.mjs — the forge render pass (plan forge-workshop F1.3 'thumbnail via puppeteer' +
 * the fidelity-loop seed from FORGE-COUNSEL). For EVERY scene in the gallery index:
 *   1. load /forge/?scene=<id> headless (Chrome-for-Testing, tools/browser.mjs)
 *   2. wait for the scene to forge (loading veil gone), settle, screenshot
 *   3. write the REAL rendered thumbnail -> /var/www/scenes/thumbnails/<id>.png
 *      (the gallery cards spring to life — placeholders die)
 *   4. copy -> /var/www/scenes/fidelity/<id>-web.png — the WEB half of the fidelity diff pair
 *      (Merlin's Blender capture_viewport renders are the other half; diff = measurable gap)
 *   5. verdict PASS/FAIL per scene -> fidelity/forgecheck.json (Percy-readable render health)
 * Sequential on purpose (2 cores, software GL). Dev-only, on-demand:
 *   node tools/forgecheck.mjs [sceneId ...]      (no args = every indexed scene)
 */
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const THUMBS = '/var/www/scenes/thumbnails';
const FIDELITY = '/var/www/scenes/fidelity';
[THUMBS, FIDELITY].forEach(d => { try { mkdirSync(d, { recursive: true }); } catch (e) {} });

const idx = await fetch(BASE + '/api/forge/scenes').then(r => r.json());
const wanted = process.argv.slice(2);
const scenes = idx.scenes.filter(s => !wanted.length || wanted.includes(s.id));
if (!scenes.length) { console.log('no scenes to check'); process.exit(0); }
console.log('forgecheck: rendering ' + scenes.length + ' scene(s)…');

const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, protocolTimeout: 90000, args: HEADLESS_ARGS });
const results = [];
for (const s of scenes) {
  const r = { id: s.id, name: s.name, verdict: 'FAIL', ms: 0, errors: [] };
  const t0 = Date.now();
  let page = null;
  try {
    page = await browser.newPage();
    await page.setViewport({ width: 640, height: 480 });
    page.on('pageerror', e => r.errors.push(String(e.message).slice(0, 120)));
    await page.goto(BASE + '/forge/?scene=' + encodeURIComponent(s.id), { waitUntil: 'domcontentloaded', timeout: 30000 });
    // wait for the forge veil to lift (scene loaded), up to 60s — big GLBs on software GL are slow
    await page.waitForFunction(() => {
      const l = document.getElementById('loading');
      return l && (l.style.display === 'none' || /Failed/.test(l.textContent));
    }, { timeout: 60000, polling: 500 });
    const failed = await page.evaluate(() => /Failed/.test(document.getElementById('loading').textContent || ''));
    if (failed) { r.errors.push('scene load failed'); }
    else {
      await new Promise(res => setTimeout(res, 4000));   // let a few frames render + tone-map settle
      // hide the chrome so the thumbnail is pure scene
      await page.evaluate(() => ['topbar', 'info', 'toolbar', 'wish-btn'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; }));
      const shot = await page.screenshot({ type: 'png' });
      writeFileSync(THUMBS + '/' + s.id + '.png', shot);
      copyFileSync(THUMBS + '/' + s.id + '.png', FIDELITY + '/' + s.id + '-web.png');
      r.verdict = r.errors.length ? 'WARN' : 'PASS';
    }
  } catch (e) { r.errors.push('load: ' + String(e.message || e).slice(0, 120)); }
  finally { if (page) { try { await page.close(); } catch (e) {} } }
  r.ms = Date.now() - t0;
  results.push(r);
  console.log((r.verdict === 'PASS' ? '✅' : r.verdict === 'WARN' ? '🟡' : '❌') + ' ' + r.id + ' (' + (r.ms / 1000).toFixed(1) + 's)' + (r.errors.length ? ' — ' + r.errors[0] : ''));
}
await browser.close();
writeFileSync(FIDELITY + '/forgecheck.json', JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
const bad = results.filter(r => r.verdict === 'FAIL').length;
console.log(bad ? '🔴 ' + bad + ' scene(s) FAILED to render' : '🟢 all scenes render — real thumbnails written to ' + THUMBS);
process.exit(bad ? 1 : 0);
