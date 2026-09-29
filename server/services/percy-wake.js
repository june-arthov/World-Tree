// percy-wake.js — Percy 🐝 wakes when someone enters a 3D scene he tends (plan: presence-triggered,
// never polled). ws/handler.js calls onRoomJoin on every join-room; if the room is a world-tree
// scape and the rails allow it, Percy TASTES the live state (players + scenestate) through
// /api/brain persona:percy (so the token ledger counts him, and LLM_KEY_PERCY attributes him)
// and says ONE short line in room chat. If his taste ends with "WISH: ..." the wish is planted on
// the wishing tree with origin circuitry (plan 46 loop) — hard-capped per day.
//
// RAILS (the whole point — provably bounded):
//   - event-driven only (join-room), NO timers/polls
//   - per-room cooldown (10 min) + daily wake cap (50) + daily wish cap (1), persisted across restarts
//   - keyless brain -> fallback reply -> Percy stays SILENT (no chat spam, no cost)
//   - PERCY_WAKE=off in .env = kill-switch;  GET /api/percy/wake = live status (public read)
const fs = require('fs');
const path = require('path');
const http = require('http');

const COOLDOWN_MS = 10 * 60 * 1000;
const DAILY_WAKES = 50;
const DAILY_WISHES = 1;
const STATE_FILE = path.join('/root/dashboard_v3/data', 'percy-wake.json');

module.exports = function (app, deps) {
  const broadcastToRoom = deps.broadcastToRoom;
  const roomPlayers = deps.roomPlayers || {};

  let state = { day: '', wakes: 0, wishes: 0 };
  try { state = Object.assign(state, JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))); } catch (e) { /* fresh */ }
  const lastWake = {};   // room -> ts (in-memory; a restart just allows one early hello)

  function today() { return new Date().toISOString().slice(0, 10); }
  function roll() { const d = today(); if (state.day !== d) { state.day = d; state.wakes = 0; state.wishes = 0; } }
  function persist() { try { fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true }); fs.writeFileSync(STATE_FILE, JSON.stringify(state)); } catch (e) { /* non-fatal */ } }

  function jget(p, timeout) {
    return new Promise(function (resolve) {
      const req = http.request({ host: '127.0.0.1', port: 3000, path: p, timeout: timeout || 4000 }, function (r) {
        let b = ''; r.on('data', function (c) { b += c; }); r.on('end', function () { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
      });
      req.on('error', function () { resolve(null); }); req.on('timeout', function () { req.destroy(); resolve(null); }); req.end();
    });
  }
  function jpost(p, body, timeout) {
    return new Promise(function (resolve) {
      const payload = JSON.stringify(body);
      const req = http.request({ host: '127.0.0.1', port: 3000, path: p, method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: timeout || 60000 }, function (r) {
        let b = ''; r.on('data', function (c) { b += c; }); r.on('end', function () { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
      });
      req.on('error', function () { resolve(null); }); req.on('timeout', function () { req.destroy(); resolve(null); }); req.write(payload); req.end();
    });
  }

  function wake(slug, player) {
    Promise.all([jget('/api/scenestate/' + encodeURIComponent(slug))]).then(function (a) {
      const ss = a[0] || {};
      const here = (roomPlayers[slug] || []).map(function (p) { return p.name; }).filter(Boolean);
      const objs = ss.counts ? ((ss.counts.kinded || 0) + (ss.counts.live || 0)) : null;
      const prompt = 'You just WOKE because ' + (player.name || 'a dreamer') + ' stepped into the scape room "' + slug + '".' +
        ' Present now: ' + (here.join(', ') || 'just them') + ' (' + here.length + '). Scene state: ' +
        (objs != null ? objs + ' objects' : 'unknown') + (ss.kinds && ss.kinds.length ? ' [' + ss.kinds.join(', ') + ']' : '') + '. Hour (UTC): ' + new Date().getUTCHours() + '.' +
        ' Greet them with ONE short warm taste of this moment (max 160 chars, no preamble).' +
        ' ONLY if something in the state genuinely feels off, add a final separate line "WISH: <one-line wish>". Otherwise no WISH line.';
      jpost('/api/brain', { persona: 'percy', text: prompt, maxTokens: 120, lean: true }).then(function (r) {
        if (!r || r.brain !== 'llm' || !r.text) return;   // keyless/fallback/error -> stay silent, cost nothing
        const m = String(r.text).match(/^WISH:\s*(.+)$/m);
        const line = String(r.text).replace(/^WISH:.*$/m, '').trim().slice(0, 300);
        if (line) broadcastToRoom(slug, { type: 'room-chat', playerId: 'percy', playerName: 'Percy 🐝', text: line, timestamp: new Date().toISOString() });
        if (m && m[1] && state.wishes < DAILY_WISHES) {
          state.wishes++; persist();
          jpost('/api/wishlist', { agent: 'percy', text: m[1].trim().slice(0, 300), source: 'percy-wake',
            context: { origin: 'percy-wake', scape: slug, by: 'percy', why: 'taste on wake' } });
        }
      });
    });
  }

  function onRoomJoin(slug, player) {
    try {
      if ((process.env.PERCY_WAKE || 'on') === 'off') return;
      if (!String(slug || '').startsWith('world-tree')) return;
      roll();
      const now = Date.now();
      if (state.wakes >= DAILY_WAKES) return;
      if (lastWake[slug] && (now - lastWake[slug]) < COOLDOWN_MS) return;
      lastWake[slug] = now; state.wakes++; persist();            // count BEFORE the async work — a join burst can't stampede
      setTimeout(function () { wake(slug, player || {}); }, 2500);   // let the joiner's scene boot so they see the hello
    } catch (e) { /* never let Percy break a join */ }
  }

  // live status — "is the wake loop behaving?" (public read; counts only)
  app.get('/api/percy/wake', function (req, res) {
    roll();
    const cds = {}; const now = Date.now();
    Object.keys(lastWake).forEach(function (k) { const left = COOLDOWN_MS - (now - lastWake[k]); if (left > 0) cds[k] = Math.round(left / 1000); });
    res.json({ enabled: (process.env.PERCY_WAKE || 'on') !== 'off', day: state.day, wakes: state.wakes, wakeCap: DAILY_WAKES,
      wishes: state.wishes, wishCap: DAILY_WISHES, cooldownSec: COOLDOWN_MS / 1000, coolingRooms: cds });
  });

  console.log('[percy-wake] presence-triggered Percy ready — ' + ((process.env.PERCY_WAKE || 'on') !== 'off' ? 'ON' : 'OFF (PERCY_WAKE=off)') + ', cap ' + DAILY_WAKES + '/day');
  return { onRoomJoin: onRoomJoin };
};
