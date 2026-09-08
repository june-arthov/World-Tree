#!/usr/bin/env node
// golden-thread.js — the wish mirror: myscape.fun wishes -> dreamballz wishlist.
//
// One-way v1 of the federation ("one queue in two soils"). Pending wishes raised on the
// myscape tree are mirrored onto the cousin tree tagged [federated, bridge], so both trees
// see the same open branch. Idempotent — dedup by normalized text, so re-runs never double
// a leaf. Run manually or on a timer; the reverse direction (dreamballz -> myscape) is the
// natural next graft.
'use strict';
const https = require('https');
const http = require('http');

const MYSCAPE = 'https://myscape.fun/api/wishes';
const DASH = 'http://127.0.0.1:3000';

function get(url) {
  return new Promise((resolve) => {
    const mod = url.startsWith('https') ? https : http;
    const req = mod.get(url, { timeout: 15000 }, (res) => {
      let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
    });
    req.on('error', () => resolve(null)); req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

function post(path, body) {
  return new Promise((resolve) => {
    const data = Buffer.from(JSON.stringify(body));
    const req = http.request({ host: '127.0.0.1', port: 3000, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }, timeout: 15000 }, (res) => {
      let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
    });
    req.on('error', () => resolve(null)); req.on('timeout', () => { req.destroy(); resolve(null); });
    req.write(data); req.end();
  });
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

(async function main() {
  const m = await get(MYSCAPE);
  if (!m || !Array.isArray(m.wishes)) { console.error('golden-thread: myscape unreachable or unexpected shape'); process.exit(1); }
  const db = await get(DASH + '/api/wishlist');
  const dbWishes = Array.isArray(db) ? db : (db && db.wishes) || [];
  const existing = new Set(dbWishes.map((w) => norm(w.text || w.title)));

  const pending = m.wishes.filter((w) => w.status === 'pending');
  let mirrored = 0, skipped = 0, failed = 0;
  for (const w of pending) {
    const key = norm(w.text);
    if (existing.has(key)) { skipped++; console.log('· already mirrored: ' + w.text.slice(0, 58)); continue; }
    const r = await post('/api/wishlist', {
      agent: 'golden-thread',
      text: w.text,
      title: w.title || w.text,
      source: 'myscape.fun',
      priority: w.priority || 3,
      tags: ['federated', 'bridge', w.realm || 'bridge'],
      context: { origin: 'myscape.fun', via: 'golden-thread', why: 'federation — one queue in two soils' }
    });
    if (r && (r.success || r.wish)) { mirrored++; console.log('✦ mirrored: ' + w.text.slice(0, 58)); }
    else { failed++; console.log('✗ failed: ' + w.text.slice(0, 58)); }
    existing.add(key);
  }

  console.log('\ngolden-thread — ' + mirrored + ' mirrored, ' + skipped + ' already present, ' + failed + ' failed');
})();
