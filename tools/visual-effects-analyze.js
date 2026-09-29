#!/usr/bin/env node
// visual-effects-analyze.js — the LEARN + UPGRADE step of the perception loop.
//
// The AVA bots (honeypot 🍯 wanders, Percy 🐝 seeks) keep planting wishes from their sights. This
// analyzer reads the accumulated SPATIAL LEDGER (/api/percy/space) + the WISHLIST and learns what
// KEEPS showing up: a defect wished repeatedly across sights is not a one-off — it is a systemic
// weakness. It then escalates each recurring defect into an UPGRADE wish (higher priority, tagged
// upgrade), so the tree routes a real improvement, not another band-aid. That is the loop learning.
//
//   node tools/visual-effects-analyze.js          # one analysis pass (plants upgrades, prints summary)
//   VA_RECUR_MIN=2 node ...                       # a defect counts recurring after N sights (default 2)
//   VA_DRY=1 node ...                             # dry-run: report only, plant nothing
//
// Pure + node-testable: `node tools/visual-effects-analyze.js --self-test`
'use strict';
const http = require('http');

const BASE = process.env.FORGE_BASE || 'http://127.0.0.1:3000';
const RECUR_MIN = Math.max(2, +(process.env.VA_RECUR_MIN || 2));
const DRY = process.env.VA_DRY === '1';

function httpGet(pathname) {
  return new Promise((resolve) => {
    http.get(BASE + pathname, { timeout: 10000 }, (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { resolve(null); } }); })
      .on('error', () => resolve(null)).on('timeout', function () { this.destroy(); resolve(null); });
  });
}
function httpPost(pathname, body) {
  return new Promise((resolve) => {
    const data = Buffer.from(JSON.stringify(body));
    const q = http.request({ host: '127.0.0.1', port: 3000, path: pathname, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }, timeout: 15000 },
      (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { resolve(null); } }); });
    q.on('error', () => resolve(null)); q.write(data); q.end();
  });
}

// pure: normalise a wish text to a comparison signature (lowercase, alphanumerics + spaces only)
function signature(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

// pure: group wishes by signature → [{ sig, count, sample }] for signatures seen >= recurMin times
function recurring(texts, recurMin) {
  recurMin = recurMin || 2;
  const m = {};
  texts.forEach(function (t) {
    const s = signature(t);
    if (!s) return;
    m[s] = m[s] || { count: 0, sample: t };
    m[s].count++;
  });
  return Object.keys(m).map(function (s) { return { sig: s, count: m[s].count, sample: m[s].sample }; })
    .filter(function (r) { return r.count >= recurMin; })
    .sort(function (a, b) { return b.count - a.count; });
}

async function main() {
  if (process.argv.includes('--self-test')) return;

  const space = await httpGet('/api/percy/space');
  const sights = (space && space.sights) || [];
  const wl = await httpGet('/api/wishlist');
  const wishes = (wl && wl.wishes) || [];

  // the perception bots' wishes (honeypot + percy are the wandering/checking eyes)
  const percWishes = wishes.filter((w) => /^(honeypot|percy|drxr|alethia|xela)$/.test(String(w.agent || '')));
  const texts = percWishes.map((w) => w.text).filter(Boolean);

  const recur = recurring(texts, RECUR_MIN);
  console.log(`[va] ledger ${sights.length} sight(s) · ${percWishes.length} perception wish(es) · ${recur.length} recurring defect(s)`);

  // the open wishes (not yet granted) — a recurring defect that already has an open upgrade wish is skipped
  const openUpgrades = new Set(wishes.filter((w) => w.tags && (w.tags || []).indexOf('upgrade') >= 0 && w.status !== 'granted' && w.status !== 'done')
    .map((w) => signature(w.text)));

  let planted = 0;
  for (const r of recur) {
    if (openUpgrades.has(r.sig)) { console.log(`  ↻ upgrade already open: ${r.sample.slice(0, 70)}`); continue; }
    const text = r.sample.slice(0, 300);
    const title = 'UPGRADE: ' + text.slice(0, 70);
    if (DRY) { console.log(`  [dry] would plant upgrade (${r.count}x): ${text.slice(0, 70)}`); continue; }
    const j = await httpPost('/api/wishlist', { agent: 'honeypot', source: 'visual-analysis', title, text, tags: ['upgrade', 'recurring', 'perception'], priority: 8, context: { origin: 'visual-analysis', why: 'recurring defect across ' + r.count + ' sights' } });
    const ok = !!(j && (j.success || (j.wish && j.wish.id)));
    if (ok) planted++;
    console.log(`  ${ok ? '🆙' : '✗'} upgraded (${r.count}x): ${text.slice(0, 70)}`);
  }
  console.log(`[va] done — ${planted} upgrade wish(es) planted${DRY ? ' (dry-run)' : ''}`);
}

if (require.main === module) {
  main().catch((e) => { console.error('[va]', e.message); process.exit(1); });
}

// pure self-test
if (process.argv.includes('--self-test')) {
  const assert = require('assert');
  assert.strictEqual(signature('Floating geometry!  in the sky??'), 'floating geometry in the sky', 'normalises to a comparison signature');
  const r = recurring(['Floating geometry', 'floating geometry', 'black scene', 'floating GEOMETRY!'], 2);
  assert.strictEqual(r.length, 1, 'only the floating-geometry defect recurs (3x)');
  assert.strictEqual(r[0].count, 3, 'counts all three wordings of the same defect');
  assert.strictEqual(recurring(['a', 'b', 'c'], 2).length, 0, 'no repeats → no recurring');
  console.log('🟢 visual-effects-analyze PASS — signature normalisation + recurring-defect detection');
}
