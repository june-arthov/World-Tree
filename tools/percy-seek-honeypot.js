#!/usr/bin/env node
// percy-seek-honeypot.js — an AVA bot SEEKS OUT the honeypot and CHECKS it with the camera.
//
// Headless-boots the dreamfield, points the field camera AT the honeypot 11 (the "seek"), then
// runs the shared eye (/api/percy/inspect) AS the requesting persona — Percy by default, any
// AVA mind via AVA_PERSONA (drxr / alethia / xela / …). One sight → pixel-truth + semantic +
// the persona's brain → wishes planted + sight ledgered. This is the cross-agent check: one NPC
// inspecting another with the same camera the builders use.
//
//   node tools/percy-seek-honeypot.js            # Percy checks the honeypot
//   AVA_PERSONA=drxr node tools/percy-seek-honeypot.js    # Dr XR diagnoses it
//   AVA_SEEK=off node ...                        # kill-switch
'use strict';
const http = require('http');
const { spawn } = require('child_process');
const WebSocket = require('/root/dashboard_v3/node_modules/ws');
const loadguard = require('./loadguard');

const BASE = process.env.FORGE_BASE || 'http://localhost:3000';
const CDP_PORT = +(process.env.AVA_SEEK_CDP_PORT || 9224);
const PERSONA = (process.env.AVA_PERSONA || 'percy').slice(0, 24);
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

// the SEEK — point the field camera at the honeypot 11 (near + looking at its hull). Defensive:
// returns {ok, why} naming the missing piece so a degraded seek still falls back to a field view.
const SEEK_JS = `(()=>{
  try {
    var T = window.THREE;
    var hp = null;
    try { hp = window.__honeypot11 && window.__honeypot11.getShip && window.__honeypot11.getShip(); } catch(e){}
    if (!T) return { ok:false, why:'no window.THREE' };
    if (!hp) return { ok:false, why:'no honeypot ship' };
    if (!window.__dfCam) return { ok:false, why:'no __dfCam' };
    var p = new T.Vector3(); hp.getWorldPosition(p);
    var out = p.clone().normalize();
    window.__dfCam.position.copy(p).add(out.multiplyScalar(8)).add(new T.Vector3(0,6,0));
    if (window.__dfTarget) { try { window.__dfTarget.copy(p); } catch(e) {} }
    window.__dfCam.lookAt(p);
    try { if (window.__fieldCam && window.__fieldCam.setMode) window.__fieldCam.setMode(0); } catch(e){}
    return { ok:true, at:[p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1)] };
  } catch(e) { return { ok:false, why:'threw: ' + (e && e.message) }; }
})()`;

async function evalJS(cdp, expr) {
  const ev = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true });
  return ev && ev.result && ev.result.result && ev.result.result.value;
}

async function main() {
  if (process.env.AVA_SEEK === 'off') { console.log('[ava-seek] kill-switch (AVA_SEEK=off)'); return; }
  if (loadguard.boxTooBusy()) { console.log(`[ava-seek] load-guard: box busy (${loadguard.loadSummary()}) — skipping beat`); return; }

  const chrome = spawn('nice', ['-n', '10', 'chromium',
    '--headless=new', '--no-sandbox', '--disable-gpu', '--enable-unsafe-swiftshader',
    `--remote-debugging-port=${CDP_PORT}`, "--remote-allow-origins='*'", '--window-size=1280,800', 'about:blank',
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    cdp = await cdpConnect(CDP_PORT);
    await cdp.send('Page.navigate', { url: `${BASE}/dreamfield1/` });

    // wait for the field to boot (the honeypot hull streams in behind it) — up to ~50s
    let ready = false, tries = 0;
    while (!ready && tries < 50) {
      await sleep(1000);
      ready = await evalJS(cdp, '!!(window.__dfScene || window.__earthRoot)');
      tries++;
    }
    if (!ready) { console.log('[ava-seek] field did not load in time'); return; }
    await sleep(2500);   // give the honeypot hull + textures a beat to stream in before the sight

    const seek = await evalJS(cdp, SEEK_JS);
    if (seek && seek.ok) {
      console.log(`[ava-seek] ${PERSONA} sought the honeypot at (${seek.at.join(', ')})`);
      await sleep(800);   // let the camera settle before the shot
    } else {
      // degrade: the camera seek is a nice-to-have — the honeypot is still in the field view
      console.log('[ava-seek] seek degraded (' + (seek && seek.why) + ') — capturing the field view instead');
    }

    const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    const b64 = shot && shot.result && shot.result.data;
    if (!b64) { console.log('[ava-seek] empty capture'); return; }

    const j = await httpPost(3000, '/api/percy/inspect', { image: b64, room: 'dreamfield:honeypot', persona: PERSONA, note: PERSONA + ' checking the honeypot 11 (sought + seen)', renderer: 'software' });
    if (j && j.ok) {
      const w = (j.wishes || []).map((x) => x.text);
      console.log(`[ava-seek] ${PERSONA} checked the honeypot → ${w.length} wish(es)${w.length ? ': ' + w.join(' · ') : ' (clean)'}`);
    } else {
      console.log('[ava-seek] inspect failed: ' + (j && j.error ? j.error : 'no response'));
    }
  } finally {
    if (cdp) cdp.close();
    chrome.kill();
  }
}

main().catch((e) => { console.error('[ava-seek]', e.message); process.exit(1); });
