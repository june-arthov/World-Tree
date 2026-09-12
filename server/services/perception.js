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

  app.get('/api/perception', (req, res) => {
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

    res.json({
      ts: new Date().toISOString(),
      scapes: { total: scapes.length, reporting: reported.length, blind: blind },
      concerns: concerns,
      folders: { stalled: stalledFolders.length, stalledFolders: stalledFolders },
      failures: { recent: failures.length, failures: failures },
      note: 'Percy sees: scapes that never report health, scapes that are blank/heavy/offline, folders that stalled, and what keeps failing.',
    });
  });

  console.log('[perception] /api/perception + /api/scapecheck/report ready');
};
