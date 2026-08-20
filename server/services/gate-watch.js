// gate-watch.js — Door 5.1 of rnd/GUARDIAN-CONSTELLATION-PLAN.md: the one missing bridge between
// the Triangle bus (the council's own channel) and GATE (the station constellation, MERLIN's
// service, gate-server.js on :3193 — NOT touched by this file, stays entirely their lane).
//
// A council member watching /api/registry by hand doesn't notice a new station joining. This
// polls the SAME public, read-only endpoint GATE already serves (no new listener on GATE's side,
// no coordination needed with its owner) and posts ONE line to the Triangle bus the first time a
// station id is ever seen — so the council learns about a new ship without polling for it.
//
// Deliberately one-directional (GATE -> Triangle only) and deliberately silent on every other
// GATE event (heartbeats, chat, key/tunnel registration) — the plan's own Door 5 argues against
// a firehose bridge; this is the one line that earns its place.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const POLL_MS = 45000;   // slower than GATE's own 20s heartbeat — this is "did anything NEW join", not liveness
const GATE_PORT = 3193;
const KNOWN_FILE = path.join(__dirname, '..', '..', 'data', 'gate-watch-known.json');

function fetchLocalJSON(port, urlPath) {
  return new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, timeout: 4000 }, (r) => {
      let b = ''; r.on('data', (c) => { b += c; }); r.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
    });
    req.on('error', () => resolve(null)); req.on('timeout', () => { req.destroy(); resolve(null); }); req.end();
  });
}
function postLocalJSON(port, urlPath, body) {
  return new Promise((resolve) => {
    const payload = JSON.stringify(body);
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method: 'POST', timeout: 4000,
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } }, (r) => {
      let b = ''; r.on('data', (c) => { b += c; }); r.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
    });
    req.on('error', () => resolve(null)); req.on('timeout', () => { req.destroy(); resolve(null); }); req.write(payload); req.end();
  });
}
function loadKnown() { try { return new Set(JSON.parse(fs.readFileSync(KNOWN_FILE, 'utf8'))); } catch (e) { return null; /* null = "never checked" — first poll seeds silently, no backfill spam */ } }
function saveKnown(set) { try { fs.mkdirSync(path.dirname(KNOWN_FILE), { recursive: true }); fs.writeFileSync(KNOWN_FILE, JSON.stringify([...set])); } catch (e) { /* non-fatal */ } }

module.exports = function mount() {
  let known = loadKnown();   // null on first run in this process — seed without announcing anything already there
  async function tick() {
    const registry = await fetchLocalJSON(GATE_PORT, '/api/registry');
    if (!Array.isArray(registry)) return;   // GATE unreachable — say nothing, try again next tick
    const seen = new Set(registry.map((s) => s.id));
    if (known === null) { known = seen; saveKnown(known); return; }   // first real poll: seed silently
    const fresh = registry.filter((s) => !known.has(s.id));
    for (const s of fresh) {
      known.add(s.id);
      await postLocalJSON(3000, '/api/triangle/say', {
        from: 'gate-watch', to: 'all',
        text: '🛰 a new ship joined the constellation: ' + (s.name || s.id) + (s.url ? ' — ' + s.url : ''),
      });
    }
    if (fresh.length) saveKnown(known);
  }
  const timer = setInterval(() => { tick().catch(() => {}); }, POLL_MS);
  tick().catch(() => {});   // don't wait a full interval to seed on boot
  return { stop: () => clearInterval(timer) };
};

// self-test: node server/services/gate-watch.js (pure logic only — no real network)
if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(typeof module.exports, 'function', 'exports a mount function');
  console.log('gate-watch self-test: 1/1 OK');
}
