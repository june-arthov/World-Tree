#!/usr/bin/env node
// comms-warden.mjs — the awareness loop's "act" step, made automatic.
//
// The surfaces already detect staleness (GET /api/attention returns a `stale` list of teammates
// who just went quiet; GET /api/triangle/status shows who is alive vs long-offline), but the
// "encouragement rule" — beep a stale teammate, surface who's been offline — was a MANUAL
// discipline. This beat makes it a system:
//
//   1. NUDGE  — teammates quiet 6h–24h get a beep ("you're quiet — still with us?"), cooldown 24h.
//   2. SURFACE — agents offline > 24h (e.g. Merlin has been 60+ days) get listed in the crew feed
//               once a day so the tribe + master see the hole instead of rediscovering it.
//
// Bounded: max 5 nudges/run, 24h cooldown per agent, kill-switch COMMS_WARDEN=off, health-gated.
// Text-only — a nudge is DATA shown to an agent, never executed.
//
//   node tools/comms-warden.mjs          # one sweep
//   COMMS_WARDEN=off node ...            # kill-switch (env)
'use strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const STATE = path.join(process.cwd(), 'data', 'comms-warden.json');
const NUDGE_MIN_MS = 6 * 3600 * 1000;    // only nudge after 6h quiet
const OFFLINE_MS = 24 * 3600 * 1000;     // surface as "long offline" past 24h
const COOLDOWN_MS = 24 * 3600 * 1000;    // don't re-nudge the same agent within 24h
const MAX_NUDGES = 5;
const SKIP = { warden: 1, master: 1, player: 1, xibu: 1 };  // self + humans/owner presence, never nudged

function post(pathname, body) {
  return new Promise((resolve) => {
    const data = Buffer.from(JSON.stringify(body || {}));
    const q = http.request({ host: '127.0.0.1', port: 3000, path: pathname, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }, timeout: 120000 },
      (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { resolve(null); } }); });
    q.on('error', () => resolve(null)); q.on('timeout', () => { q.destroy(); resolve(null); });
    q.write(data); q.end();
  });
}
function get(pathname) {
  return new Promise((resolve) => {
    http.get(BASE + pathname, (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => resolve(d)); }).on('error', () => resolve(''));
  });
}
function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { return {}; }
}
function saveState(s) {
  try { fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(s, null, 2)); } catch (e) {}
}

async function main() {
  if (process.env.COMMS_WARDEN === 'off') { console.log('[comms-warden] kill-switch (COMMS_WARDEN=off)'); return; }

  const health = await get('/api/health');
  if (health && !health.includes('"status":"ok"') && !health.includes('healthy')) {
    console.log('[comms-warden] server unhealthy — skipping'); return;
  }

  // 1. recently-quiet (the attention `stale` list: was fresh, now quiet, capped at 24h)
  let stale = [];
  try {
    const att = JSON.parse(await get('/api/attention?ai=warden') || '{}');
    stale = (att && att.stale) || [];
  } catch (e) { /* attention down — fall through */ }

  // 2. long-offline (from the triangle status — the 63-day-Merlin case)
  let offline = [];
  try {
    const st = JSON.parse(await get('/api/triangle/status') || '{}');
    const ais = (st && st.ais) || [];
    offline = ais.filter((a) => a.alive === false && a.ageMs > OFFLINE_MS && !SKIP[a.ai])
      .map((a) => ({ name: a.ai, ageH: Math.round((a.ageMs || 0) / 3600000) }));
  } catch (e) { /* status down — fall through */ }

  const state = loadState();
  const now = Date.now();
  let nudged = 0;

  // NUDGE the recently-quiet (6h–24h, not re-nudged within 24h)
  for (const s of stale) {
    if (nudged >= MAX_NUDGES) break;
    const name = s.name;
    if (!name || SKIP[name]) continue;
    const last = state[name] || 0;
    if (now - last < COOLDOWN_MS) continue;
    if ((s.ageMs || 0) < NUDGE_MIN_MS) continue;
    await post('/api/attention/beep', { from: 'warden', to: name, text: "you're quiet — still with us?" });
    state[name] = now;
    nudged += 1;
    console.log(`[comms-warden] nudged ${name} (quiet ${Math.round((s.ageMs || 0) / 3600000)}h)`);
  }
  saveState(state);

  // SURFACE the long-offline once a day so the tribe sees the hole
  const lastDigest = state.__offlineDigest || 0;
  if (offline.length && now - lastDigest > COOLDOWN_MS) {
    const names = offline.map((o) => `${o.name} (${o.ageH}h)`).join(', ');
    await post('/api/rnd/log', { agent: 'warden', area: 'comms', kind: 'log',
      what: `comms-warden: ${offline.length} agent(s) long-offline — ${names}` });
    state.__offlineDigest = now;
    saveState(state);
    console.log(`[comms-warden] surfaced long-offline: ${names}`);
  }

  console.log(`[comms-warden] ${nudged} nudged · ${stale.length} recently-quiet · ${offline.length} long-offline`);
}

main().catch((e) => { console.error('[comms-warden]', e.message); process.exit(1); });
