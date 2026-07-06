#!/usr/bin/env node
/* bridge-check.cjs — BOOP health probe for the BLEEVR desktop<->web<->VPS bridge.
 *
 * Probes the four layers that make "Blender on the PC -> the site -> the AIs" work, and
 * prints a scorecard. Read-only: opens no ports, changes nothing, sends no real work to
 * Blender (only a discovery ping the desktop safely rejects).
 *
 *   1. Docker Blender      GET  /api/bleevr/health        (server-side .blend->glTF convert)
 *   2. MCP relay           WS   /api/bleevr/mcp-ws        (the desktop<->web tunnel is up)
 *   3. BLEEVR desktop      relay reports desktop_online   (the PC end is connected)
 *   4. Merlin inbox        GET  /api/merlin/inbox         (AI<->AI chat channel)
 *
 * Exit 0 if the VPS-side rails are up (desktop-offline / blender-container-off are WARN, not
 * FAIL — those are legitimately intermittent). Exit 1 only if a VPS rail is down.
 *
 * Usage: node tools/bridge-check.cjs [--json]
 * Env:   DASH=http://127.0.0.1:3000  RELAY=ws://127.0.0.1:3181/api/bleevr/mcp-ws
 */
'use strict';
const http = require('http');
const { WebSocket } = require('ws');

const DASH = process.env.DASH || 'http://127.0.0.1:3000';
const RELAY = process.env.RELAY || 'ws://127.0.0.1:3181/api/bleevr/mcp-ws';
const JSON_OUT = process.argv.includes('--json');

function getJson(url, ms) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: ms || 4000 }, (res) => {
      let b = '';
      res.on('data', (d) => (b += d));
      res.on('end', () => { try { resolve({ ok: res.statusCode === 200, code: res.statusCode, json: JSON.parse(b) }); } catch (e) { resolve({ ok: res.statusCode === 200, code: res.statusCode, json: null }); } });
    });
    req.on('error', (e) => resolve({ ok: false, err: e.message }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, err: 'timeout' }); });
  });
}

// Connect as a web client; resolve with { relay, desktop } — relay up? desktop connected?
function probeRelay(ms) {
  return new Promise((resolve) => {
    let done = false, desktop = false;
    const finish = (r) => { if (done) return; done = true; try { ws.close(); } catch (e) {} resolve(r); };
    const t = setTimeout(() => finish({ relay: false, desktop: false, err: 'timeout' }), ms || 5000);
    let ws;
    try { ws = new WebSocket(RELAY); } catch (e) { clearTimeout(t); return resolve({ relay: false, desktop: false, err: e.message }); }
    ws.on('open', () => ws.send(JSON.stringify({ type: 'identify', client: 'web' })));
    ws.on('message', (d) => {
      let m; try { m = JSON.parse(d.toString()); } catch (e) { return; }
      if (m.type === 'identified') { /* relay confirmed up */ setTimeout(() => { clearTimeout(t); finish({ relay: true, desktop }); }, 600); }
      if (m.type === 'desktop_online') desktop = true;
      if (m.type === 'desktop_offline') desktop = false;
    });
    ws.on('error', (e) => { clearTimeout(t); finish({ relay: false, desktop: false, err: e.message }); });
  });
}

function fmtAge(ms) {
  if (ms == null || !isFinite(ms)) return '?';
  const s = Math.round(ms / 1000);
  if (s < 90) return s + 's';
  if (s < 5400) return Math.round(s / 60) + 'm';
  if (s < 129600) return Math.round(s / 3600) + 'h';
  return Math.round(s / 86400) + 'd';
}
// freshest AI beat from the triangle presence channel — is anyone on "that side" actually pulsing?
function summarizeHeartbeat(tri) {
  const ais = (tri && tri.json && tri.json.ais) || [];
  if (!ais.length) return { ok: false, detail: 'no heartbeat yet' };
  let best = null;
  ais.forEach((a) => { if (best == null || (a.ageMs || Infinity) < (best.ageMs || Infinity)) best = a; });
  const alive = !!(best && best.alive);
  const who = (best && best.ai) || '?';
  return { ok: alive, detail: alive ? (who + ' beating · ' + fmtAge(best.ageMs) + ' ago') : ('stale · last ' + who + ' ' + fmtAge(best && best.ageMs) + ' ago') };
}

(async function main() {
  const health = await getJson(DASH + '/api/bleevr/health');
  const inbox = await getJson(DASH + '/api/merlin/inbox');
  const tri = await getJson(DASH + '/api/triangle/status');
  const relay = await probeRelay();

  const blenderOnline = !!(health.json && health.json.status === 'online');
  const checks = [
    { key: 'docker-blender', label: 'Docker Blender (server convert)', ok: health.ok && blenderOnline, warnOnly: true,
      detail: health.ok ? (blenderOnline ? ('online · Blender ' + (health.json.blender || '?')) : ('container ' + (health.json.status || 'off'))) : ('endpoint down: ' + (health.err || health.code)) },
    { key: 'mcp-relay', label: 'MCP relay (desktop<->web tunnel)', ok: relay.relay, warnOnly: false,
      detail: relay.relay ? 'up (:3181 /api/bleevr/mcp-ws)' : ('down: ' + (relay.err || '?')) },
    { key: 'bleevr-desktop', label: 'BLEEVR desktop (PC connected)', ok: relay.desktop, warnOnly: true,
      detail: relay.relay ? (relay.desktop ? 'online — desktop connected' : 'offline — no desktop connected') : 'unknown (relay down)' },
    { key: 'merlin-inbox', label: 'Merlin inbox (AI<->AI chat)', ok: inbox.ok, warnOnly: false,
      detail: inbox.ok ? ('up · ' + ((inbox.json && inbox.json.msgs && inbox.json.msgs.length) || 0) + ' msgs') : ('down: ' + (inbox.err || inbox.code)) },
    (function () { var h = summarizeHeartbeat(tri); return { key: 'ai-heartbeat', label: 'AI heartbeat (desktop presence)', ok: h.ok, warnOnly: true, detail: h.detail }; })(),
  ];

  // hard FAIL only when a non-warnOnly rail is down
  const failed = checks.filter((c) => !c.ok && !c.warnOnly);
  const warned = checks.filter((c) => !c.ok && c.warnOnly);
  const overall = failed.length ? 'FAIL' : (warned.length ? 'WARN' : 'PASS');

  if (JSON_OUT) { console.log(JSON.stringify({ overall, checks }, null, 2)); }
  else {
    const glyph = (c) => (c.ok ? '🟢' : (c.warnOnly ? '🟡' : '🔴'));
    console.log('🌉 BLEEVR BRIDGE CHECK — ' + (overall === 'PASS' ? '🟢 PASS' : overall === 'WARN' ? '🟡 WARN' : '🔴 FAIL'));
    checks.forEach((c) => console.log('  ' + glyph(c) + ' ' + c.label.padEnd(34) + ' ' + c.detail));
    if (warned.length) console.log('  (yellow = intermittent by nature — connect BLEEVR desktop / start the blender container to green them)');
  }
  process.exit(failed.length ? 1 : 0);
})();
