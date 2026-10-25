'use strict';
/* perception.js — Percy's eyes (STATE-OF-THE-SYSTEM §9, world-api K4). The read-model that
 * lets the brain "see" the system: scape health (scapecheck), folder stalls (foldergraph), and
 * what keeps failing (rnd-log). Additive and read-only on GET; the single write path is a
 * throttled POST that scapes call to report their own health.
 *
 *   POST /api/scapecheck/report  {scape, fps, drawCalls, blank, peers, wsOpen}
 *   GET  /api/perception          -> the "Percy sees" aggregate read
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

// pure: turn the aggregate read into a bounded "what should Percy propose" prompt (or null when
// there is nothing to taste). Node-testable — no I/O. Lives top-level so the self-test below and
// a unit test can call it without mounting the service.
function composeProposePrompt(agg) {
  agg = agg || {};
  const blind = (agg.scapes && agg.scapes.blind) || [];
  const concerns = agg.concerns || [];
  const stalled = (agg.folders && agg.folders.stalledFolders) || [];
  const failures = (agg.failures && agg.failures.failures) || [];
  if (!blind.length && !concerns.length && !stalled.length && !failures.length) return null;   // nothing to taste
  const bits = [];
  if (concerns.length) bits.push('Unhealthy scapes: ' + concerns.slice(0, 6).map(function (c) { return c.scape + '(' + c.issue + ')'; }).join(', '));
  if (blind.length) bits.push('Scapes that never report health (' + blind.length + '): ' + blind.slice(0, 8).join(', '));
  if (stalled.length) bits.push('Stalled folders (' + stalled.length + '): ' + stalled.slice(0, 5).map(function (f) { return f.label || f.id; }).join(', '));
  if (failures.length) bits.push('Recent failures: ' + failures.slice(0, 5).map(function (f) { return (f.agent || '?') + ': ' + f.what; }).join(' | '));
  return 'You are Percy 🐝 (perception), tasting the SYSTEM health aggregate. ' + bits.join(' · ') +
    ' Name the ONE highest-value bounded fix — concrete, small, single-file, and WIRE not build (prefer "call the existing X" over "invent Y"). ' +
    'Reply with exactly one line starting "WISH: " and nothing else. If nothing is genuinely actionable, reply "WISH: none".';
}

module.exports = function (app, DATA_DIR) {
  const SCAPE_DIR = path.join(__dirname, '..', '..', 'public');
  const CHECK_FILE = path.join(DATA_DIR, 'scapecheck.json');
  const FOLDERGRAPH = path.join(DATA_DIR, 'foldergraph', 'graph.json');
  const RNDLOG = path.join(__dirname, '..', '..', 'game-workspace', 'rnd-log.jsonl');
  const STALL_MS = 7 * 24 * 3600 * 1000; // a folder untouched for a week is "stalled"

  function readJSON(p, d) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } }
  function loadChecks() { return readJSON(CHECK_FILE, { scapes: {} }); }
  function saveChecks(c) { try { fs.mkdirSync(path.dirname(CHECK_FILE), { recursive: true }); fs.writeFileSync(CHECK_FILE, JSON.stringify(c, null, 1)); } catch (e) {} }

  const rate = {}; // per-ip write throttle

  app.post('/api/scapecheck/report', (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    rate[ip] = (rate[ip] || []).filter((t) => now - t < 60e3);
    if (rate[ip].length >= 60) return res.status(429).json({ error: 'slow down' });
    rate[ip].push(now);

    const b = req.body || {};
    const scape = String(b.scape || '').slice(0, 80);
    if (!scape) return res.status(400).json({ error: 'scape required' });
    const sample = {
      fps: Math.round(Number(b.fps) || 0),
      drawCalls: Math.round(Number(b.drawCalls) || 0),
      blank: !!b.blank,
      peers: Math.max(0, Math.round(Number(b.peers) || 0)),
      wsOpen: !!b.wsOpen,
      ts: new Date().toISOString(),
    };
    const c = loadChecks();
    const rec = c.scapes[scape] || { latest: null, samples: [] };
    rec.latest = sample;
    rec.samples.push(sample);
    if (rec.samples.length > 60) rec.samples = rec.samples.slice(-60);
    c.scapes[scape] = rec;
    if (Object.keys(c.scapes).length > 400) {
      const oldest = Object.keys(c.scapes).sort((a, b) => (c.scapes[a].latest.ts < c.scapes[b].latest.ts ? -1 : 1))[0];
      delete c.scapes[oldest];
    }
    saveChecks(c);
    res.json({ success: true, scape: scape, sample: sample });
  });

  // the aggregate read — shared by GET /api/perception and the Percy-proposes sweep (so the two
  // never drift; one source of truth for "what Percy sees").
  function buildAggregate() {
    const checks = loadChecks().scapes || {};
    let scapes = [];
    try { scapes = fs.readdirSync(SCAPE_DIR).filter((d) => fs.existsSync(path.join(SCAPE_DIR, d, 'index.html'))); } catch (e) {}
    const reported = Object.keys(checks);
    const blind = scapes.filter((s) => reported.indexOf(s) === -1);

    const concerns = [];
    for (const scape of Object.keys(checks)) {
      const l = checks[scape].latest;
      if (!l) continue;
      if (l.blank) concerns.push({ scape: scape, issue: 'blank', note: 'renders 0 triangles — blank or placeholder' });
      else if (l.fps > 0 && l.fps < 24) concerns.push({ scape: scape, issue: 'heavy', note: 'low fps: ' + l.fps + ' · ' + l.drawCalls + ' draw calls' });
      if (!l.wsOpen) concerns.push({ scape: scape, issue: 'offline', note: 'ws down · peers ' + l.peers });
    }
    concerns.sort((a, b) => (a.issue === 'blank' ? -1 : 1) - (b.issue === 'blank' ? -1 : 1));

    let stalledFolders = [];
    try {
      const g = readJSON(FOLDERGRAPH, {});
      const list = Object.values(g.nodes || g || {});
      stalledFolders = list
        .filter((n) => n && typeof n === 'object')
        .map((n) => ({ id: n.id || n.name || '?', label: n.label || n.name || n.id || '?', since: n.updated_at || n.updatedAt || n.ts || n.created_at || n.createdAt || null }))
        .filter((n) => n.since && Date.now() - new Date(n.since).getTime() > STALL_MS)
        .slice(0, 20);
    } catch (e) {}

    let failures = [];
    try {
      const lines = fs.readFileSync(RNDLOG, 'utf8').trim().split('\n').filter(Boolean).slice(-200);
      const seen = [];
      for (const line of lines) {
        let e; try { e = JSON.parse(line); } catch (err) { continue; }
        const what = String(e.what || '').toLowerCase();
        if (/fail|error|broken|stuck|blocked|timeout|401|500/.test(what) || /error|fail/.test(String(e.kind || ''))) {
          seen.push({ agent: e.agent || '?', area: e.area || '?', what: String(e.what || '').slice(0, 140) });
        }
      }
      failures = seen.slice(-15);
    } catch (e) {}

    return {
      ts: new Date().toISOString(),
      scapes: { total: scapes.length, reporting: reported.length, blind: blind },
      concerns: concerns,
      folders: { stalled: stalledFolders.length, stalledFolders: stalledFolders },
      failures: { recent: failures.length, failures: failures },
      note: 'Percy sees: scapes that never report health, scapes that are blank/heavy/offline, folders that stalled, and what keeps failing.',
    };
  }

  app.get('/api/perception', (req, res) => {
    res.json(buildAggregate());
  });

  // ── Percy proposes (STATE-OF-THE-SYSTEM §9 wire) ──────────────────────────────
  // Taste the aggregate, ask the brain (persona:percy) for ONE bounded fix, plant it as a wish.
  // Rails (same as percy-wake): keyless-silent (brain down -> no-op, no spam) · deduped by concern
  // signature · hard-capped at 1 wish/day · kill-switch PERCY_PROPOSE=off · hourly, unref'd.
  const PROPOSE_STATE = path.join(DATA_DIR, 'percy-propose.json');
  let propose = { day: '', wishes: 0, seen: [] };
  try { propose = Object.assign(propose, JSON.parse(fs.readFileSync(PROPOSE_STATE, 'utf8'))); } catch (e) {}
  function pToday() { return new Date().toISOString().slice(0, 10); }
  function pRoll() { const d = pToday(); if (propose.day !== d) { propose.day = d; propose.wishes = 0; propose.seen = []; } }
  function pPersist() { try { fs.mkdirSync(path.dirname(PROPOSE_STATE), { recursive: true }); fs.writeFileSync(PROPOSE_STATE, JSON.stringify(propose)); } catch (e) {} }
  function sig(a) {
    return JSON.stringify({
      c: (a.concerns || []).slice(0, 8).map(function (x) { return x.scape + ':' + x.issue; }),
      b: ((a.scapes && a.scapes.blind) || []).slice(0, 8),
    });
  }

  function proposeSweep(force) {
    try {
      if ((process.env.PERCY_PROPOSE || 'on') === 'off') return;
      pRoll();
      if (propose.wishes >= 1) return;                    // one wish/day cap
      const agg = buildAggregate();
      const prompt = composeProposePrompt(agg);
      if (!prompt) return;                                 // nothing to taste
      const s = sig(agg);
      if (!force && propose.seen.indexOf(s) >= 0) return;  // already proposed this shape
      propose.seen.push(s); if (propose.seen.length > 40) propose.seen = propose.seen.slice(-40); pPersist();
      const payload = JSON.stringify({ persona: 'percy', text: prompt, maxTokens: 140, lean: true });
      const req = http.request({ host: '127.0.0.1', port: 3000, path: '/api/brain', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 30000 }, function (r) {
        let b = ''; r.on('data', function (c) { b += c; }); r.on('end', function () {
          try {
            const j = JSON.parse(b);
            if (!j || j.brain !== 'llm' || !j.text) return;   // keyless/fallback/error -> stay silent
            const m = String(j.text).match(/^WISH:\s*(.+)$/m);
            const wish = m && m[1] && m[1].trim();
            if (wish && !/^none$/i.test(wish) && propose.wishes < 1) {
              propose.wishes++; pPersist();
              const wb = JSON.stringify({ agent: 'percy', text: wish.slice(0, 300), source: 'percy-propose', context: { origin: 'percy-propose', kind: 'perception', why: 'aggregate health taste' } });
              const wr = http.request({ host: '127.0.0.1', port: 3000, path: '/api/wishlist', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(wb) }, timeout: 8000 }, function () {});
              wr.on('error', function () {}); wr.end(wb);
            }
          } catch (e) {}
        });
      });
      req.on('error', function () {}); req.on('timeout', function () { req.destroy(); }); req.end(payload);
    } catch (e) { /* Percy must never break the request */ }
  }

  app.post('/api/percy/propose', function (req, res) { proposeSweep(true); res.json({ ok: true }); });   // manual trigger
  app.get('/api/percy/propose', function (req, res) { pRoll(); res.json({ enabled: (process.env.PERCY_PROPOSE || 'on') !== 'off', day: propose.day, wishes: propose.wishes, wishCap: 1, seen: propose.seen.length }); });

  const PROPOSE_MS = 60 * 60 * 1000;   // hourly
  const pt = setInterval(function () { proposeSweep(false); }, PROPOSE_MS); if (pt.unref) pt.unref();

  console.log('[perception] /api/perception + /api/scapecheck/report + Percy-proposes (hourly, ' + ((process.env.PERCY_PROPOSE || 'on') !== 'off' ? 'ON' : 'OFF') + ') ready');
};

module.exports.composeProposePrompt = composeProposePrompt;

// self-test: node server/services/perception.js
if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(composeProposePrompt({}), null, 'empty aggregate → nothing to taste');
  assert.strictEqual(composeProposePrompt({ scapes: { blind: [] }, concerns: [], folders: {}, failures: {} }), null, 'all-empty → null');
  const p = composeProposePrompt({ scapes: { blind: ['forge'] }, concerns: [{ scape: 'dojo', issue: 'heavy' }], folders: { stalledFolders: [] }, failures: { failures: [] } });
  assert.ok(p && p.indexOf('forge') >= 0 && p.indexOf('dojo(heavy)') >= 0 && p.indexOf('WISH: ') >= 0, 'concern + blind → prompt names them + asks for WISH line');
  console.log('perception self-test: 3/3 OK');
}
