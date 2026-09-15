#!/usr/bin/env node
// percy-sweep.js — Percy's autonomous dev-testing beat.
//
// Sweeps the forge scene list: headless-captures each scene in turn, runs
// POST /api/percy/inspect (camera → both vision lanes → Percy → wishes planted),
// and persists which scenes it has swept so the beat advances and never re-inspects
// a scene inside its cooldown. This is the "sentinel beats percy per sweep" made
// concrete — a bounded, resumable scout loop, not a runaway.
//
//   node tools/percy-sweep.js            # one sweep (CAP scenes)
//   PERCY_SWEEP_CAP=5 node ...           # sweep up to 5 scenes this pass
//   PERCY_SWEEP=off                      # kill-switch (env, checked by the caller)
//
// Bounds: CAP scenes/sweep (default 3), COOLDOWN before a scene is revisited (default 6h),
// and each inspect is already rate-limited (12/min/IP) + wish-capped (3/call).
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const WebSocket = require('/root/dashboard_v3/node_modules/ws');
const loadguard = require('./loadguard');

const SCENES_FILE = '/var/www/scenes/scenes.json';
const STATE_FILE = '/root/dashboard_v3/data/percy-sweep.json';
const CAP = Math.max(1, +(process.env.PERCY_SWEEP_CAP || 3));
const COOLDOWN = +(process.env.PERCY_SWEEP_COOLDOWN_MS || 6 * 3600e3);
const BASE = process.env.FORGE_BASE || 'http://localhost:3000';
const CDP_PORT = +(process.env.PERCY_SWEEP_CDP_PORT || 9222);

const loadJSON = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } };
const saveJSON = (p, v) => { try { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v, null, 2)); } catch (e) {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function httpGet(url) {
  return new Promise((resolve) => {
    http.get(url, (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => resolve(d)); }).on('error', () => resolve(''));
  });
}
function httpPost(port, pathname, body) {
  return new Promise((resolve) => {
    const data = Buffer.from(JSON.stringify(body));
    const q = http.request({ host: '127.0.0.1', port, path: pathname, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }, timeout: 200000 },
      (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { resolve({ raw: d.slice(0, 200) }); } }); });
    q.on('error', () => resolve(null)); q.write(data); q.end();
  });
}

// minimal CDP over the page target's websocket
async function cdpConnect(port) {
  for (let i = 0; i < 40; i++) {
    const v = await httpGet(`http://127.0.0.1:${port}/json/version`);
    if (v) break;
    await sleep(500);
  }
  const list = JSON.parse(await httpGet(`http://127.0.0.1:${port}/json/list`)) || [];
  const page = list.find((t) => t.type === 'page');
  if (!page) throw new Error('no page target');
  const s = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = {};
  s.on('message', (m) => { const o = JSON.parse(m); if (o.id && pend[o.id]) { pend[o.id](o); delete pend[o.id]; } });
  await new Promise((r) => s.on('open', r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; s.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Page.enable');
  return { send, close: () => { try { s.close(); } catch (e) {} } };
}

// navigate to a forge scene, click the gate, wait for the structure sidecar, screenshot
async function captureScene(cdp, sceneId) {
  await cdp.send('Page.navigate', { url: `${BASE}/forge/?scene=${sceneId}` });
  await sleep(4000);
  // click the enter gate (boots the editor)
  await cdp.send('Runtime.evaluate', { expression: `(()=>{ const g=document.getElementById('gate-enter'); if(g) g.click(); return !!g; })()`, returnByValue: true });
  // wait for the scene graph + structure (up to ~25s)
  let st = null, tries = 0;
  while (!st && tries < 25) {
    await sleep(1000);
    const ev = await cdp.send('Runtime.evaluate', { expression: `!!window.__forgeStructure`, returnByValue: true });
    st = ev && ev.result && ev.result.result && ev.result.result.value;
    tries++;
  }
  await sleep(800);
  const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
  return shot && shot.result && shot.result.data;
}

async function main() {
  if (process.env.PERCY_SWEEP === 'off') { console.log('[percy-sweep] kill-switch (PERCY_SWEEP=off)'); return; }
  if (loadguard.boxTooBusy()) { console.log(`[percy-sweep] load-guard: box busy (${loadguard.loadSummary()}) — skipping beat`); return; }
  const scenes = loadJSON(SCENES_FILE, { scenes: [] }).scenes || [];
  const forge = scenes.filter((s) => /^[0-9a-f]{8}$/.test(String(s.id || '')));
  if (!forge.length) { console.log('[percy-sweep] no forge scenes in manifest'); return; }

  const state = loadJSON(STATE_FILE, { swept: {}, last: 0 });
  const now = Date.now();
  const todo = forge.filter((s) => !(state.swept[s.id] && now - state.swept[s.id] < COOLDOWN)).slice(0, CAP);
  if (!todo.length) { console.log(`[percy-sweep] nothing due (${forge.length} scenes, all within cooldown)`); return; }

  console.log(`[percy-sweep] sweeping ${todo.length}/${forge.length} scenes: ${todo.map((s) => s.id).join(', ')}`);

  const chrome = spawn('nice', ['-n', '10', 'chromium',
    '--headless=new', '--no-sandbox', '--disable-gpu', '--enable-unsafe-swiftshader',
    `--remote-debugging-port=${CDP_PORT}`, "--remote-allow-origins='*'", '--window-size=1200,800', 'about:blank',
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    cdp = await cdpConnect(CDP_PORT);
  } catch (e) {
    chrome.kill();
    throw new Error('chromium CDP failed: ' + e.message);
  }

  const results = [];
  for (const s of todo) {
    const t0 = Date.now();
    let entry = { id: s.id, name: s.name || '', ok: false };
    try {
      const b64 = await captureScene(cdp, s.id);
      if (!b64) { entry.error = 'empty capture'; results.push(entry); continue; }
      const j = await httpPost(3000, '/api/percy/inspect', { image: b64, room: 'forge:' + s.id, renderer: 'software' });
      entry = { id: s.id, name: s.name || '', ok: !!(j && j.ok), wishes: (j && j.wishes || []).map((w) => w.text), said: (j && j.percySaid || '').slice(0, 120), ms: Date.now() - t0 };
    } catch (e) {
      entry.error = e.message;
    }
    state.swept[s.id] = now;
    results.push(entry);
    console.log(`[percy-sweep] ${entry.id} (${entry.name || '?'}) → ok=${entry.ok} wishes=${(entry.wishes || []).length} ${entry.error ? 'ERR ' + entry.error : ''}`);
  }

  state.last = now;
  saveJSON(STATE_FILE, state);
  cdp.close();
  chrome.kill();
  console.log(`[percy-sweep] done — ${results.filter((r) => r.ok).length}/${results.length} inspected`);
}

main().catch((e) => { console.error('[percy-sweep]', e.message); process.exit(1); });
