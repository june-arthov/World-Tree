#!/usr/bin/env node
'use strict';
// ✍ scribe.js — THE TRIAD's second Sentinel job (poem /poems/triad/). The idle DeepSeek brain turns
// the trunk's raw build-deeds into a human-readable digest of what the team shipped — so master and
// the crew see the work without reading leaves. Read-only + writes ONE changelog artifact + a leaf.
//
// Run: node scribe.js        → refresh the digest (writes public/changelog/index.html)
//      node scribe.js --post → also post the digest line to the Council inbox
// Cron it weekly/daily so the story stays current.

const https = require('https');
const fs = require('fs');
const path = require('path');
const BASE = 'https://dreamballz.com';
const OUT = '/root/dashboard_v3/public/changelog/index.html';

function get(p) { return new Promise((r) => { https.get(BASE + p, (x) => { let d = ''; x.on('data', c => d += c); x.on('end', () => r(d)); }).on('error', () => r('')); }); }
function post(p, o) { return new Promise((r) => { const b = JSON.stringify(o); const u = new URL(BASE + p); const q = https.request({ hostname: u.hostname, path: u.pathname + (u.search || ''), method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } }, (x) => { let d = ''; x.on('data', c => d += c); x.on('end', () => r(d)); }); q.on('error', () => r('')); q.write(b); q.end(); }); }

// the kinds worth telling a human about (the SHIPPED work, not the ambient chatter)
const TELL = /built|laid|sealed|placed|minted|granted|invention|amber|crystall|hung|published|anchored|moment|team-formed|canon/;

(async function scribe() {
  const leaves = await get('/api/tree/leaves?limit=120').then(x => { try { return JSON.parse(x).leaves || []; } catch (e) { return []; } });
  const rings = await get('/api/tree/rings').then(x => { try { return JSON.parse(x); } catch (e) { return {}; } });
  const told = leaves.filter(l => TELL.test((l.what && l.what.kind) || '')).slice(0, 40);

  // group by day for the human story
  const byDay = {};
  told.forEach(l => { const d = (l.when || '').slice(0, 10); (byDay[d] = byDay[d] || []).push(l); });

  // the cheap sovereign brain writes the narrative — DeepSeek's Scribe voice
  const raw = told.slice(0, 28).map(l => (l.who || '?') + ':' + (l.what.kind) + (l.what.note ? ' — ' + l.what.note.slice(0, 60) : '')).join(' | ');
  const prompt = 'You are the Scribe of the World-Tree dojo. Below are recent build-deeds (who:kind — note). Write a warm, concise "recent work" digest for the dev team: 4-7 short bullet lines grouping related work into themes (e.g. the ship, the sky, the render engine, the team). Plain sentences, no hype, name what shipped. Deeds: ' + raw;
  let digest = '';
  try { const br = await post('/api/brain', { text: prompt, persona: 'alethia', maxTokens: 420 }); digest = (JSON.parse(br).text || '').trim(); } catch (e) {}
  if (!digest) digest = told.slice(0, 10).map(l => '• ' + (l.who || '?') + ' — ' + l.what.kind + (l.what.note ? ': ' + l.what.note.slice(0, 70) : '')).join('\n');

  const esc = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const days = Object.keys(byDay).sort().reverse().slice(0, 8).map(d => {
    const rows = byDay[d].map(l => '<div class="leaf"><span class="who">' + esc((l.who || '?').slice(0, 16)) + '</span> <span class="kind">' + esc(l.what.kind) + '</span>' + (l.what.note ? ' <span class="note">' + esc(l.what.note.slice(0, 110)) + '</span>' : '') + '</div>').join('');
    return '<h3>' + esc(d) + '</h3>' + rows;
  }).join('');
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>📜 Changelog — what the dojo built</title><style>'
    + ':root{--bg:#080a10;--card:#0f131d;--line:#1e2636;--txt:#dbe4f0;--dim:#7688a0;--gold:#ffd86a;--green:#7ee787}'
    + '*{box-sizing:border-box;margin:0}body{background:var(--bg);color:var(--txt);font:15px/1.6 system-ui,sans-serif}'
    + '.wrap{max-width:760px;margin:0 auto;padding:34px 18px 80px}h1{font-size:24px;color:#eaf3ff}'
    + '.sub{color:var(--dim);font-size:12.5px;margin-bottom:18px}'
    + '.digest{background:var(--card);border:1px solid var(--line);border-left:3px solid var(--green);border-radius:12px;padding:16px 18px;margin-bottom:24px;white-space:pre-wrap;color:#e8f0e8}'
    + '.digest b{color:var(--green)}h3{font:600 12px ui-monospace,monospace;color:var(--gold);letter-spacing:1px;margin:20px 0 8px}'
    + '.leaf{background:var(--card);border:1px solid var(--line);border-radius:9px;padding:8px 12px;margin:5px 0;font-size:13px}'
    + '.leaf .who{color:var(--green);font-weight:600}.leaf .kind{color:var(--gold)}.leaf .note{color:var(--dim)}'
    + 'a{color:var(--green);text-decoration:none}footer{margin-top:30px;color:#3a4a63;font:11px ui-monospace,monospace}'
    + '</style></head><body><div class="wrap"><h1>📜 The Changelog</h1>'
    + '<div class="sub">what the dojo built — written by the Scribe (the tireless DeepSeek hand) from the tree\'s own memory · updated ' + stamp + ' UTC · <a href="/foundry/">the Foundry</a> · <a href="/rings/">the raw rings</a></div>'
    + '<div class="digest"><b>— the Scribe\'s read —</b>\n\n' + esc(digest) + '</div>'
    + days
    + '<footer>generated from the trunk (' + (rings.window || '?') + ' leaves) by /api/brain · deepseek-chat · THE TRIAD</footer>'
    + '</div></body></html>';

  try { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, html); } catch (e) { console.error('write failed', e.message); }
  await post('/api/tree/leaf', { who: 'scribe', what: { kind: 'digest-written', note: 'changelog refreshed — ' + told.length + ' deeds told' }, where: { scape: 'dojo' } });
  if (process.argv.includes('--post')) await post('/api/merlin/chat', { from: 'scribe', room: 'sovrians-box', text: '📜 SCRIBE — changelog refreshed at /changelog/ (' + told.length + ' recent deeds). ' + digest.split('\n').filter(Boolean)[0] });
  console.log('scribe: wrote', OUT, '·', told.length, 'deeds ·', Object.keys(byDay).length, 'days');
  console.log('--- digest ---\n' + digest.slice(0, 500));
})();
