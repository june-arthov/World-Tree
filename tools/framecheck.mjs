#!/usr/bin/env node
/* tools/framecheck.mjs — SV3 (rnd/SUPERVISION-CV-INGEST.md): the "4D" frame-animation check.
 * 4D = 3D + TIME. eyecheck proves a scape RENDERS one frame; framecheck proves it MOVES:
 * it samples the scape's live canvas N times over a window, pixel-diffs consecutive frames
 * (downsampled in-page — supervision's frame-loop concept on our own ground truth, zero ML),
 * and verdicts: LIVE (motion), FROZEN (renders but nothing moves), STALLS (motion with
 * dropped/stuck frames), BLANK (black canvas — often a headless-GL artifact, flagged not
 * failed), NO-CANVAS (DOM page). Catches "the idle animation froze / the scene stutters"
 * class headless — before a user ever sees it.
 *
 * Usage:
 *   node tools/framecheck.mjs [scape...]        # default: forge farmforge egg
 *   node tools/framecheck.mjs forge --frames 10 --interval 500
 *   BASE=http://127.0.0.1:3000 node tools/framecheck.mjs
 * Writes .framecheck/results.json (same pattern as eyecheck) for Percy/agents to read.
 */
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync } from 'fs';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';
import { fileWish } from '../server/lib/quality-bridge.js';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const argv = process.argv.slice(2);
function opt(name, def) { const i = argv.indexOf('--' + name); return i >= 0 ? parseInt(argv[i + 1], 10) || def : def; }
const FRAMES = Math.max(3, opt('frames', 8));
const INTERVAL = Math.max(120, opt('interval', 650));
const optIdx = new Set(); ['frames', 'interval'].forEach(n => { const i = argv.indexOf('--' + n); if (i >= 0) { optIdx.add(i); optIdx.add(i + 1); } });
const WISH_MODE = argv.includes('--wish');
const scapes = argv.filter((a, i) => !a.startsWith('--') && !optIdx.has(i));
if (!scapes.length) scapes.push('forge', 'farmforge', 'egg');

async function check(browser, scape) {
  const url = `${BASE}/${scape}/`;
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip', '1'); } catch (e) {} });   // proofcraft: gated pages suspend boot in headless — skip the intro gate for every scape (harmless where no gate exists)
    let navErr = null;
    for (let a = 0; a < 2; a++) {
      try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 }); navErr = null; break; }
      catch (e) { navErr = e; }
    }
    if (navErr) return { scape, verdict: 'NAV-FAIL', note: navErr.message.split('\n')[0].slice(0, 90) };
    // boot the scene like eyecheck does
    await page.evaluate(() => {
      const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
        .find(el => /enter|take a seat|start|forge|cockpit/i.test(el.textContent || ''));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 7000)); // let the loop spin up (swiftshader is slow)

    // in-page sampler: biggest canvas → 64×64 downsample inside rAF (fresh WebGL buffer),
    // mean |Δ| between consecutive samples = motion magnitude. Pure ground truth, no ML.
    const s = await page.evaluate(async (N, intervalMs) => {
      const canvases = Array.from(document.querySelectorAll('canvas'));
      if (!canvases.length) return { error: 'no-canvas' };
      const c = canvases.sort((a, b) => (b.width * b.height) - (a.width * a.height))[0];
      const W = 64, H = 64;
      const off = document.createElement('canvas'); off.width = W; off.height = H;
      const ctx = off.getContext('2d', { willReadFrequently: true });
      function sampleOnce() {
        return new Promise(res => requestAnimationFrame(() => {
          try { ctx.drawImage(c, 0, 0, W, H); res(Array.from(ctx.getImageData(0, 0, W, H).data.filter((_, i) => i % 16 === 0))); }
          catch (e) { res(null); }
        }));
      }
      const frames = [];
      for (let i = 0; i < N; i++) { frames.push(await sampleOnce()); await new Promise(r => setTimeout(r, intervalMs)); }
      const diffs = [];
      for (let i = 1; i < frames.length; i++) {
        const a = frames[i - 1], b = frames[i];
        if (!a || !b) { diffs.push(null); continue; }
        let sum = 0; for (let j = 0; j < a.length; j++) sum += Math.abs(a[j] - b[j]);
        diffs.push(+(sum / a.length).toFixed(2));
      }
      const last = frames[frames.length - 1];
      let mean = null; if (last) { let sum = 0; for (const v of last) sum += v; mean = +(sum / last.length).toFixed(1); }
      return { diffs, mean, cw: c.width, ch: c.height };
    }, FRAMES, INTERVAL);

    if (s.error === 'no-canvas') return { scape, verdict: 'NO-CANVAS', note: 'DOM page — nothing to animate-check' };
    const valid = s.diffs.filter(d => d !== null);
    if (!valid.length) return { scape, verdict: 'UNREADABLE', note: 'canvas read failed every sample (tainted/GL refuse)' };
    if (s.mean !== null && s.mean < 2) return { scape, verdict: 'BLANK', note: 'canvas is black (mean ' + s.mean + ') — may be a headless-GL artifact, eyeball it live', diffs: s.diffs };
    const zeros = valid.filter(d => d === 0).length;
    const avg = +(valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2);
    let verdict, note;
    if (zeros === valid.length) { verdict = 'FROZEN'; note = 'renders but NOTHING moved across ' + valid.length + ' intervals (' + (valid.length * INTERVAL) + 'ms)'; }
    else if (zeros > 0) { verdict = 'STALLS'; note = zeros + '/' + valid.length + ' intervals had zero motion (stutter/pauses) · avg motion ' + avg; }
    else { verdict = 'LIVE'; note = 'motion every interval · avg ' + avg + ' (' + s.cw + '×' + s.ch + ')'; }
    return { scape, verdict, note, diffs: s.diffs, mean: s.mean };
  } catch (e) {
    return { scape, verdict: 'ERROR', note: e.message.split('\n')[0].slice(0, 90) };
  } finally { try { await page.close(); } catch (e) {} }
}

(async () => {
  console.log(`🎞  framecheck (4D) → ${BASE}  [${scapes.join(', ')}]  ${FRAMES} frames @ ${INTERVAL}ms`);
  const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS, protocolTimeout: 420000 });   // heavy lived-in scenes (forge room: 260+ objects incl. FBX/GLB media) make swiftshader canvas readbacks exceed the 180s default
  const results = [];
  try {
    for (const scape of scapes) {
      const r = await check(browser, scape);
      results.push(r);
      const icon = { LIVE: '✅', FROZEN: '🧊', STALLS: '🫨', BLANK: '⬛', 'NO-CANVAS': '📄', 'NAV-FAIL': '✗', UNREADABLE: '❓', ERROR: '✗' }[r.verdict] || '·';
      console.log(`  ${icon} ${r.scape.padEnd(14)} ${r.verdict.padEnd(10)} ${r.note}${r.diffs ? '  Δ[' + r.diffs.join(' ') + ']' : ''}`);
    }
  } finally { await browser.close(); }
  try { mkdirSync('.framecheck', { recursive: true }); writeFileSync('.framecheck/results.json', JSON.stringify({ time: new Date().toISOString(), base: BASE, frames: FRAMES, intervalMs: INTERVAL, results }, null, 2)); } catch (e) {}
  const bad = results.filter(r => r.verdict === 'FROZEN' || r.verdict === 'STALLS');

  if (WISH_MODE) {
    for (const r of bad) {
      const w = await fileWish({
        agent: 'framecheck',
        title: `Framecheck ${r.verdict}: ${r.scape}`,
        text: `Scape ${r.scape} is ${r.verdict}: ${r.note}${r.diffs ? ' Δ[' + r.diffs.join(' ') + ']' : ''}`,
        source: 'framecheck',
        priority: 4,
        tags: ['framecheck', 'verify', `scape:${r.scape}`, 'foundation'],
        context: {
          origin: 'framecheck --wish',
          module: 'tools/framecheck.mjs',
          scape: r.scape,
          ui: '/devterm/',
          why: `scape ${r.scape} is ${r.verdict}`,
          where: `.framecheck/results.json`,
          by: 'framecheck',
          route: 'council'
        }
      });
      console.log(`     🌱 filed wish ${w.wish?.id || w.id} for ${r.scape}`);
    }
  }

  console.log(`\n🎞  done — ${results.filter(r => r.verdict === 'LIVE').length} live · ${bad.length} frozen/stalling · results → .framecheck/results.json`);
  if (bad.length) process.exitCode = 1;
})();
