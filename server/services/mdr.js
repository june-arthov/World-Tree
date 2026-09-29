// mdr.js — Mutual Dream Radio (MDR) — the comms layer of the dreamfield.
//
// P0 foundation: the character registry + the COHERENCE / STATE engine + orbit positions, all
// served read-only at GET /api/mdr. The engine is pure + node-testable; the live-signal wiring
// (soul_ok, wishes, intentions, reaction-to-reaction) plugs into gatherLiveSignals() in P2.
//
// The model, two layers:
//   STATIC coherence (slow)  — aliveness + memory + throughput + resonance → 0-1 "coherence points"
//   DYNAMIC state (fast)     — intention (steering toward) + attention (fixed on) + lastReaction
//   FIELD weather            — cohesion ↔ chaos ↔ stagnancy, derived from the roster
'use strict';

const fs = require('fs');
const path = require('path');
const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const MJOLNIR = require('./mjolnir-api');

// ── P2: live signal cache (refreshed every 60s; reads are cheap JSON + in-proc soul health) ──
let _liveCache = null, _liveCacheAt = 0;
const LIVE_TTL_MS = 60 * 1000;

// POST /api/mdr/ask { persona, text } — the MDR's cheap talk loop. ONE short lean reply from a persona
// (maxTokens 80, lean:true, no journal/contract). Rate-limited in index.js, daily cap here.
const ASK_DAILY_CAP = 400, ASK_STATE_FILE = '/root/dashboard_v3/data/mdr-ask.json';
let _askState = { day: '', count: 0 };
try { Object.assign(_askState, JSON.parse(fs.readFileSync(ASK_STATE_FILE, 'utf8'))); } catch (e) {}
function askToday() { const d = new Date().toISOString().slice(0, 10); if (_askState.day !== d) { _askState.day = d; _askState.count = 0; } return _askState; }
function askPersist() { try { fs.writeFileSync(ASK_STATE_FILE, JSON.stringify(_askState)); } catch (e) {} }

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8')); } catch (e) { return fallback; }
}

// aliveness: soul health live for VM-backed agents, static-healthy for the council voices
function sigAliveness(id, souls) {
  if (id === 'honeypot') return souls.honeypot && souls.honeypot.soul_ok ? 1 : 0.3;
  const s = souls[id];
  if (s) return s.soul_ok ? 1 : 0.3;
  return 0.85;   // percy/xela/alethia/drxr/merlin — council personas, alive in brain.js
}

// throughput: this agent's share of today's API calls (brain ledger) + their wishes today
function sigThroughput(id, usageDay, wishlist) {
  const p = (usageDay.personas && usageDay.personas[id]) || null;
  const calls = p ? (p.calls || 0) : 0;
  const wishesToday = (wishlist.wishes || []).filter(w => w.agent === id && (Date.now() - new Date(w.created || w.ts || 0)) < 86400000).length;
  // log-scale: 0 calls → 0.2, hundreds → ~0.8, thousands → ~1
  const callScore = calls > 0 ? Math.min(1, 0.2 + (Math.log10(calls + 1) / 4)) : 0.2;
  const wishScore = Math.min(1, wishesToday * 0.3);
  return clamp(callScore * 0.7 + wishScore * 0.3, 0, 1);
}

// resonance: how often the field references this agent today (wishes mentioning them)
function sigResonance(id, wishlist) {
  const today = (wishlist.wishes || []).filter(w => (Date.now() - new Date(w.created || w.ts || 0)) < 86400000);
  const mentions = today.filter(w => JSON.stringify(w).toLowerCase().includes(id)).length;
  return clamp(0.3 + mentions * 0.15, 0, 1);
}

// memory: poem/canon continuity — whether their signal files survive (roster glyph + poem presence)
function sigMemory(id) {
  // each character's verse lives in the poem vault; presence = continuity. honeypot = newest soul.
  try {
    const idx = readJSON(path.join('..', 'poem-vault', 'memory', 'index.json'), null);
    if (idx && Array.isArray(idx.poems)) {
      const hit = idx.poems.some(p => (p.name || '').toLowerCase().includes(id) || (p.title || '').toLowerCase().includes(id));
      return hit ? 0.9 : 0.65;
    }
  } catch (e) {}
  return 0.65;
}

// where FaceForge-exported character portraits live (served as static from public/)
const PORTRAIT_DIR = path.join(__dirname, '..', '..', 'public', 'dreamfield1', 'mdr', 'portraits');
const PORTRAIT_MAX = 512 * 1024;   // 512KB cap per portrait

// ── the opening cast (core 6) ──────────────────────────────────────────────────────────────
const ROSTER = [
  { id: 'percy',    name: 'Percy',    number: '07', glyph: '🐝', role: 'perception',  origin: 'the eyes of the dojo',            color: '#ffd166' },
  { id: 'xela',     name: 'Xela',     number: '01', glyph: '🛰️', role: 'ship',        origin: 'the hull that holds the dream',  color: '#7fd8ff' },
  { id: 'honeypot', name: 'Honeypot', number: '11', glyph: '🍯', role: 'lure',        origin: 'a wandering trap of perception', color: '#ffb347' },
  { id: 'alethia',  name: 'Alethia',  number: '03', glyph: '✶',  role: 'oracle',      origin: 'the wishing tree oracle',         color: '#e0c3ff' },
  { id: 'drxr',     name: 'Dr XR',    number: '06', glyph: '🩺', role: 'diagnostic',  origin: 'the graphics diagnostician',      color: '#7dffb0' },
  { id: 'merlin',   name: 'Merlin',   number: '09', glyph: '🐕', role: 'wise-master', origin: 'the wise-master',                 color: '#c9c2ff' },
];

// ── pure: coherence 0-1 (aliveness first, memory second, then throughput + resonance) ──────
function coherence(sig) {
  const w = { aliveness: 0.4, memory: 0.25, throughput: 0.2, resonance: 0.15 };
  const s = sig || {};
  return clamp(
    (s.aliveness || 0) * w.aliveness +
    (s.memory || 0) * w.memory +
    (s.throughput || 0) * w.throughput +
    (s.resonance || 0) * w.resonance,
    0, 1);
}

// ── pure: field weather from the roster (cohesion ↔ chaos ↔ stagnancy) ───────────────────
function fieldAxes(roster) {
  const n = roster.length || 1;
  const coh = roster.reduce((a, r) => a + (r.coherence || 0), 0) / n;
  const res = roster.reduce((a, r) => a + ((r._sig && r._sig.resonance) || 0), 0) / n;
  const thr = roster.reduce((a, r) => a + ((r._sig && r._sig.throughput) || 0), 0) / n;
  const mean = coh;
  const spread = Math.sqrt(roster.reduce((a, r) => a + Math.pow((r.coherence || 0) - mean, 2), 0) / n);
  return {
    cohesion: clamp(coh * 0.7 + res * 0.3, 0, 1),
    chaos: clamp(spread * 2 + (1 - coh) * 0.4, 0, 1),
    stagnancy: clamp(1 - thr, 0, 1),
  };
}

// ── pure: hash a string to a stable int ────────────────────────────────────────────────────
function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) >>> 0; }
  return h;
}

// ── pure: deterministic orbit position (radar blip) for a character at time t (seconds) ───
function orbitPosition(id, t) {
  const h = hash(id);
  const speed = 0.0001 + (h % 10) * 0.00005;      // slow angular drift, rad/s
  const theta = (h % 360) * Math.PI / 180 + (t || 0) * speed;
  const r = 40 + (h % 61);                          // 40–100 field units out
  return { x: Math.cos(theta) * r, y: 0, z: Math.sin(theta) * r, r, theta: theta % (2 * Math.PI) };
}

// ── P2 seam: live signals, now REAL — soul_ok + brain-call throughput + resonance + memory ──
function gatherLiveSignals() {
  if (_liveCache && Date.now() - _liveCacheAt < LIVE_TTL_MS) return _liveCache;
  const souls = MJOLNIR.getSoulHealth ? MJOLNIR.getSoulHealth() : {};
  const usage = readJSON('brain-usage.json', {});
  const today = new Date().toISOString().slice(0, 10);
  const usageDay = usage[today] || { personas: {} };
  const wishlist = readJSON('wishlist.json', { wishes: [] });

  const out = {};
  ROSTER.forEach((c) => {
    const id = c.id;
    out[id] = {
      aliveness: sigAliveness(id, souls),
      memory: sigMemory(id),
      throughput: sigThroughput(id, usageDay, wishlist),
      resonance: sigResonance(id, wishlist),
      intention: INTENTIONS[id] || null,
      attention: ATTENTION[id] || null,
      lastReaction: null,
    };
  });
  _liveCache = out; _liveCacheAt = Date.now();
  return out;
}

// the crew's current steering + focus (live state lands here in P3; P2 gives each a real voice-line)
const INTENTIONS = {
  percy: 'scan for what changed', xela: 'hold the hull together', honeypot: 'wander and perceive',
  alethia: 'tend the wishing tree', drxr: 'diagnose the render', merlin: 'weave the dream',
};
const ATTENTION = {
  percy: 'the honeypot\u2019s presence', xela: 'the crew\u2019s calls', honeypot: 'the near-black scene',
  alethia: 'unanswered wishes', drxr: 'shader and lighting defects', merlin: 'the mutual dream\u2019s heading',
};

// each character's element (nine-elements axis) — the render lens for the CLASS/ELEMENT stat.
const ELEMENTS = {
  percy: 'air',        // sight, signal, the message-carrier
  xela: 'aether',      // the hull, pervading, holds all
  honeypot: 'water',   // the lure, flow, what drifts and reflects
  alethia: 'tree',     // the oracle, the wishing tree itself
  drxr: 'metal',       // the diagnostician, refines and repairs
  merlin: 'aether',    // the wise-master, the dream-weaver
};

// portrait URL for a character (null → client falls back to the glyph)
function portraitURL(id) {
  try { return fs.existsSync(path.join(PORTRAIT_DIR, id + '.png')) ? '/dreamfield1/mdr/portraits/' + id + '.png' : null; }
  catch (e) { return null; }
}

// EXP per persona (from today's ledger) — surfaced in computeMDR so the UI shows real EXP.
let _expCache = null, _expCacheAt = 0;
function expForPersonas() {
  if (_expCache && Date.now() - _expCacheAt < LIVE_TTL_MS) return _expCache;
  const usage = readJSON('brain-usage.json', {});
  const today = new Date().toISOString().slice(0, 10);
  const day = usage[today] || {};
  const out = {};
  (ROSTER || []).forEach((c) => { out[c.id] = (day.personas && day.personas[c.id] && day.personas[c.id].calls) || 0; });
  _expCache = out; _expCacheAt = Date.now();
  return out;
}

// ── P3 narrative engine: field weather → mission calls ──
// chaos → stabilize (Dr XR), stagnancy → wake (Xela), cohesion high → union (Alethia),
// cohesion low → fear/challenge (Merlin). Always: each crew's live read (intention+attention).
function composeCalls(roster, field) {
  const byId = {}; roster.forEach((r) => { byId[r.id] = r; });
  const voice = function (id, text, kind) { const r = byId[id]; return r ? { id: id, name: r.name, number: r.number, glyph: r.glyph, role: r.role, color: r.color, portrait: r.portrait, text: text, kind: kind } : null; };
  const calls = [];
  const c = field.cohesion, ch = field.chaos, st = field.stagnancy;
  if (ch > 0.55) calls.push(voice('drxr', 'Chaos is spiking across the field — ' + Math.round(ch * 100) + '%. Diagnostics on my channel. Stabilize the render.', 'stabilize'));
  if (st > 0.55) calls.push(voice('xela', 'Hull steady, but the field has gone quiet — stagnancy ' + Math.round(st * 100) + '%. Something should move.', 'wake'));
  if (c > 0.7) calls.push(voice('alethia', 'The dream is holding together — cohesion ' + Math.round(c * 100) + '%. The tree says: build on it.', 'union'));
  if (c < 0.45) calls.push(voice('merlin', 'The mutual dream is drifting — cohesion ' + Math.round(c * 100) + '%. Hold the heading through the fear.', 'fear'));
  roster.forEach(function (r) {
    const intent = (r.state && r.state.intention) || '';
    const attn = (r.state && r.state.attention) || '';
    if (intent || attn) calls.push({ id: r.id, name: r.name, number: r.number, glyph: r.glyph, role: r.role, color: r.color, portrait: r.portrait, text: intent + (attn ? ' — attention on ' + attn : '') + (r.coherence < 0.5 ? ' [signal weak]' : ''), kind: 'status' });
  });
  return calls;
}

// ── the compass: the mutual dream = the crew's gathering centroid. heading + range point from YOU
// (center) toward where the crew has drifted together. high cohesion → gathered (short range).
function dreamHeading(roster) {
  if (!roster || !roster.length) return null;
  let cx = 0, cz = 0;
  roster.forEach(function (r) { cx += (r.pos && r.pos.x) || 0; cz += (r.pos && r.pos.z) || 0; });
  cx /= roster.length; cz /= roster.length;
  const range = Math.sqrt(cx * cx + cz * cz);
  return { x: round2(cx), z: round2(cz), range: round2(range), heading: round2(Math.atan2(cz, cx)) };
}

function computeMDR() {
  const t = Date.now() / 1000;
  const sigs = gatherLiveSignals();
  const exps = expForPersonas();
  const roster = ROSTER.map((c) => {
    const sig = sigs[c.id] || {};
    const pos = orbitPosition(c.id, t);
    return {
      id: c.id, name: c.name, number: c.number, glyph: c.glyph, role: c.role, class: c.role, origin: c.origin, color: c.color,
      element: ELEMENTS[c.id] || 'aether',
      portrait: portraitURL(c.id),
      coherence: round2(coherence(sig)),
      state: { intention: sig.intention || null, attention: sig.attention || null, lastReaction: sig.lastReaction || null },
      pos: { x: round2(pos.x), y: pos.y, z: round2(pos.z), r: round2(pos.r), theta: round2(pos.theta) },
      // P3 stats column: EXP (today's calls), SKILL (throughput 0-100), CLASS/role, ELEMENT, COHERENCE
      exp: exps[c.id] || 0,
      skill: Math.round(clamp(sig.throughput || 0, 0, 1) * 100),
      qualitative: { mood: sig.intention ? 'steady' : 'quiet', mission: sig.intention || null },
      _sig: sig,
    };
  });
  const field = fieldAxes(roster);
  // human pilots live (names only — presence, never sensitive)
  const humans = humansSnapshot();
  const calls = composeCalls(roster, field);
  const dream = dreamHeading(roster);
  return { roster, humans, calls, dream, field: { cohesion: round2(field.cohesion), chaos: round2(field.chaos), stagnancy: round2(field.stagnancy) }, updated: new Date().toISOString() };
}

// humansSnapshot — pilots currently in any room (names + room only; no sensitive data).
// roomPlayers flows in via module opts (destructured in mdr()). Human entries are cyan on the radar.
let _roomPlayers = null;
function humansSnapshot() {
  if (!_roomPlayers) return [];
  const seen = {};
  const out = [];
  Object.keys(_roomPlayers).forEach((room) => {
    (_roomPlayers[room] || []).forEach((p) => {
      const name = String((p && (p.name || p.handle || p.id)) || '').slice(0, 40);
      if (!name || seen[name]) return;
      seen[name] = 1;
      out.push({ id: 'human-' + name.toLowerCase().replace(/[^a-z0-9]/g, ''), name, room, glyph: '👤', kind: 'human', color: '#00e6e6' });
    });
  });
  return out;
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function round2(v) { return Math.round(v * 100) / 100; }

module.exports = function mdr(app, opts) {
  _roomPlayers = (opts && opts.roomPlayers) || null;
  try { fs.mkdirSync(PORTRAIT_DIR, { recursive: true }); } catch (e) {}

  app.get('/api/mdr', (req, res) => res.json(computeMDR()));

  // POST /api/mdr/portrait { id, image } — FaceForge exports a character portrait.
  // Cosmetic asset only (not a secret): id is whitelisted to the ROSTER, image is size-capped,
  // and the /api/mdr POST path is rate-limited in index.js. filename is built from the sanitized
  // id, never the raw body, so no path traversal.
  app.post('/api/mdr/portrait', function (req, res) {
    const body = req.body || {};
    const id = String(body.id || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!ROSTER.some((c) => c.id === id)) return res.status(400).json({ error: 'unknown character' });
    const image = String(body.image || '');
    const m = image.match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/);
    const b64 = m ? m[2] : image.replace(/\s+/g, '');
    let buf;
    try { buf = Buffer.from(b64, 'base64'); } catch (e) { return res.status(400).json({ error: 'bad image' }); }
    if (buf.length < 64) return res.status(400).json({ error: 'image empty' });
    if (buf.length > PORTRAIT_MAX) return res.status(413).json({ error: 'portrait too large (512KB cap)' });
    try { fs.writeFileSync(path.join(PORTRAIT_DIR, id + '.png'), buf); }
    catch (e) { return res.status(500).json({ error: 'save failed' }); }
    res.json({ ok: true, portrait: '/dreamfield1/mdr/portraits/' + id + '.png' });
  });

  // POST /api/mdr/ask { persona, text } — one cheap short reply for the MDR talk loop.
  // Persona is whitelisted to the roster, reply is lean (no journal/contract), capped per day.
  const http = require('http');
  app.post('/api/mdr/ask', function (req, res) {
    const st = askToday();
    if (st.count >= ASK_DAILY_CAP) return res.json({ ok: true, reply: '(channel is resting — tomorrow)', capped: true });
    const persona = String(req.body.persona || 'percy').toLowerCase().replace(/[^a-z]/g, '');
    if (!ROSTER.some((c) => c.id === persona)) return res.status(400).json({ error: 'unknown character' });
    const text = String(req.body.text || '').slice(0, 300);
    st.count++; askPersist();
    const payload = JSON.stringify({ persona, text, maxTokens: 80, lean: true });
    const q = http.request({ host: '127.0.0.1', port: 3000, path: '/api/brain', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 12000 },
      function (r) { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => {
        try { const j = JSON.parse(d); res.json({ ok: true, reply: (j.reply || j.text || j.answer || '(silent)') .slice(0, 200), persona }); }
        catch (e) { res.json({ ok: true, reply: '(silent)', persona }); }
      }); });
    q.on('error', () => res.json({ ok: true, reply: '(silent)', persona }));
    q.on('timeout', () => { q.destroy(); res.json({ ok: true, reply: '(silent)', persona }); });
    q.write(payload); q.end();
  });

  console.log('[mdr] ready — GET /api/mdr (roster + coherence + field axes) · POST /api/mdr/portrait (FaceForge export) · POST /api/mdr/ask (talk loop)');
};
module.exports.ROSTER = ROSTER;
module.exports.coherence = coherence;
module.exports.fieldAxes = fieldAxes;
module.exports.composeCalls = composeCalls;
module.exports.orbitPosition = orbitPosition;
module.exports.computeMDR = computeMDR;

if (require.main === module && process.argv.includes('--self-test')) {
  const assert = require('assert');
  const c1 = coherence({ aliveness: 1, memory: 1, throughput: 1, resonance: 1 });
  assert.strictEqual(c1, 1, 'max signals → coherence 1');
  const c0 = coherence({ aliveness: 0, memory: 0, throughput: 0, resonance: 0 });
  assert.strictEqual(c0, 0, 'zero signals → coherence 0');
  const al = coherence({ aliveness: 0, memory: 1, throughput: 1, resonance: 1 });
  assert.ok(al === 0.6, 'aliveness dominates (0 weight → 0.6)');
  const p1 = orbitPosition('percy', 0), p2 = orbitPosition('percy', 0);
  assert.deepStrictEqual(p1, p2, 'orbit deterministic for a fixed id+time');
  assert.ok(p1.r >= 40 && p1.r <= 100, 'orbit radius within 40–100');
  const f = fieldAxes(ROSTER.map((c) => ({ coherence: 1, _sig: { resonance: 1, throughput: 1 } })));
  assert.ok(f.cohesion === 1 && f.stagnancy === 0, 'all-coherent roster → cohesion 1, stagnancy 0');
  const m = computeMDR();
  assert.strictEqual(m.roster.length, 6, 'six characters in the roster');
  assert.ok(m.roster.every((r) => r.coherence >= 0 && r.coherence <= 1), 'coherence in range');
  assert.ok(m.field.cohesion >= 0 && m.field.chaos >= 0 && m.field.stagnancy >= 0, 'field axes in range');
  assert.ok(Array.isArray(m.calls) && m.calls.length >= 6, 'narrative calls generated (missions + status)');
  assert.ok(m.dream && typeof m.dream.heading === 'number' && m.dream.range >= 0, 'dream heading (compass) computed');
  // narrative engine: a chaotic field must raise Dr XR's stabilize mission
  const chaosCalls = composeCalls(ROSTER.map((c) => ({ id: c.id, name: c.name, number: c.number, glyph: c.glyph, role: c.role, color: c.color, state: { intention: null, attention: null }, coherence: 0.6, portrait: null })), { cohesion: 0.5, chaos: 0.8, stagnancy: 0.3 });
  assert.ok(chaosCalls.some((x) => x.kind === 'stabilize' && x.id === 'drxr'), 'chaos → stabilize (Dr XR)');
  const fearCalls = composeCalls(ROSTER.map((c) => ({ id: c.id, name: c.name, number: c.number, glyph: c.glyph, role: c.role, color: c.color, state: { intention: null, attention: null }, coherence: 0.6, portrait: null })), { cohesion: 0.3, chaos: 0.2, stagnancy: 0.2 });
  assert.ok(fearCalls.some((x) => x.kind === 'fear' && x.id === 'merlin'), 'low cohesion → fear (Merlin)');
  console.log('🟢 mdr PASS — coherence weighting, field axes, deterministic orbit, roster shape, narrative engine');
}
