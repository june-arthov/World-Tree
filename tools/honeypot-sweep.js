#!/usr/bin/env node
// honeypot-sweep.js — HONEYPOT 11's autonomous beat.
//
// Headless-captures the dreamfield and inspects it AS the honeypot (persona 'honeypot'), so the
// lure ship keeps perceiving + wishlisting even when no one is watching the field. Reuses the
// percy-sweep headless-capture pattern: SwiftShader WebGL + CDP screenshot → /api/percy/inspect
// (pixel-truth + semantic + honeypot brain → wishes planted + sight ledgered).
//
//   node tools/honeypot-sweep.js         # one sight
//   HONEYPOT_SWEEP=off node ...          # kill-switch
//   HONEYPOT_SWEEP_CDP_PORT=9223 node ...
//
// Bounds: one inspect per run (already rate-limited 12/min/IP + wish-capped 3/call); the cron
// cadence (every 30m) IS the wander — each sight sees the live field at a different moment.
'use strict';
const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('/root/dashboard_v3/node_modules/ws');
const loadguard = require('./loadguard');

const BASE = process.env.FORGE_BASE || 'http://localhost:3000';
const CDP_PORT = +(process.env.HONEYPOT_SWEEP_CDP_PORT || 9223);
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

// minimal CDP over the page target's websocket (same handshake as percy-sweep)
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

async function main() {
  if (process.env.HONEYPOT_SWEEP === 'off') { console.log('[honeypot-sweep] kill-switch (HONEYPOT_SWEEP=off)'); return; }
  if (loadguard.boxTooBusy()) { console.log(`[honeypot-sweep] load-guard: box busy (${loadguard.loadSummary()}) — skipping beat`); return; }

  const chrome = spawn('nice', ['-n', '10', 'chromium',
    '--headless=new', '--no-sandbox', '--disable-gpu', '--enable-unsafe-swiftshader',
    `--remote-debugging-port=${CDP_PORT}`, "--remote-allow-origins='*'", '--window-size=1280,800', 'about:blank',
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    cdp = await cdpConnect(CDP_PORT);
    await cdp.send('Page.navigate', { url: `${BASE}/dreamfield1/` });

    // wait for the field to boot (the earth + scouts + honeypot hull stream in) — up to ~40s
    let ready = false, tries = 0;
    while (!ready && tries < 40) {
      await sleep(1000);
      const ev = await cdp.send('Runtime.evaluate', { expression: '!!(window.__dfScene || window.__earthRoot)', returnByValue: true });
      ready = ev && ev.result && ev.result.result && ev.result.result.value;
      tries++;
    }
    if (!ready) { console.log('[honeypot-sweep] field did not boot in time'); return; }
    await sleep(3000);   // let the honeypot hull + earth textures stream in before the sight

    const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
    const b64 = shot && shot.result && shot.result.data;
    if (!b64) { console.log('[honeypot-sweep] empty capture'); return; }

    const j = await httpPost(3000, '/api/percy/inspect', { image: b64, room: 'dreamfield', persona: 'honeypot', note: 'honeypot 11 wandering the field (server sweep)', renderer: 'software' });
    if (j && j.ok) {
      const w = (j.wishes || []).map((x) => x.text);
      console.log(`[honeypot-sweep] saw the field → ${w.length} wish(es)${w.length ? ': ' + w.join(' · ') : ' (clean)'}`);
    } else {
      console.log('[honeypot-sweep] inspect failed: ' + (j && j.error ? j.error : 'no response'));
    }
  } finally {
    if (cdp) cdp.close();
    chrome.kill();
  }
}

main().catch((e) => { console.error('[honeypot-sweep]', e.message); process.exit(1); });
