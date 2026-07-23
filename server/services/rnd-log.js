/* rnd-log.js — the shared R&D coordination spine for the crew (VPS Claude · Fable-desktop · Kimi 🌙 ·
 * Percy · master). Born 2026-07-22 from a real failure: two dev contexts (xela-pilot + the space-game
 * arc) built dreamfield UI in PARALLEL with no shared awareness → collisions we found only by git
 * forensics. This gives every agent ONE feed to write to and ONE board to read before touching a zone.
 *
 *   POST /api/rnd/log     {agent, area, kind?, what, next?}   append an entry            [data-only]
 *       kind: 'log'(default) | 'claim' | 'release' | 'freeze' | 'unfreeze'
 *   GET  /api/rnd/log?area=&agent=&limit=                     recent entries (newest first)
 *   GET  /api/rnd/board                                       LIVE state derived from the log:
 *                                                             open claims + active freezes per area
 *   GET  /api/rnd/state                                       the DREAMFIELD-STATE.md grounding pack
 *
 * Append-only JSONL at game-workspace/rnd-log.jsonl (git-tracked → survives + syncs to every clone).
 * No secrets, bounded sizes, light rate-limit. Board is DERIVED (a claim is open until its release;
 * a freeze active until its unfreeze) so there's no separate mutable state to corrupt.
 */
module.exports = function (app) {
  const fs = require('fs');
  const path = require('path');
  const WS = path.join(__dirname, '..', '..', 'game-workspace');
  const LOG = path.join(WS, 'rnd-log.jsonl');
  const STATE = path.join(WS, 'DREAMFIELD-STATE.md');
  const KINDS = ['log', 'claim', 'release', 'freeze', 'unfreeze'];

  const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
  let bucket = [];
  const jsonBody = app.locals && app.locals.express ? null : null;   // express.json already global

  // read the whole log (small; entries are one line each) — tolerant of partial/corrupt lines
  function readAll() {
    try {
      return fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
    } catch (e) { return []; }
  }

  // derive the live board: latest claim per (area+agent+what) that has no later matching release,
  // and active freezes per area. Pure over the entry list → no mutable coordination state to rot.
  function board() {
    const all = readAll();
    const claims = {}, freezes = {};
    for (const e of all) {
      // a claim is keyed by (area, agent) ONLY — a release clears it regardless of its `what` text.
      // (v1 keyed on `what` too, so a release phrased differently never cleared its claim — found
      // 2026-07-23 when the shipped orrery still showed as claimed.)
      const key = (e.area || '?') + '::' + (e.agent || '?');
      if (e.kind === 'claim') claims[key] = e;
      else if (e.kind === 'release') delete claims[key];
      else if (e.kind === 'freeze') freezes[e.area || '?'] = e;
      else if (e.kind === 'unfreeze') delete freezes[e.area || '?'];
    }
    return { claims: Object.values(claims), freezes: Object.values(freezes), at: null };
  }

  app.post('/api/rnd/log', (req, res) => {
    const now = Date.now();
    bucket = bucket.filter(t => now - t < 60000);
    if (bucket.length >= 60) return res.status(429).json({ ok: false, error: 'rnd-log rate limit: 60/min' });
    const b = req.body || {};
    const agent = clip(b.agent, 40).trim() || 'anon';
    const area = clip(b.area, 60).trim() || 'dreamfield';
    const kind = KINDS.includes(b.kind) ? b.kind : 'log';
    const what = clip(b.what, 800).trim();
    if (!what) return res.status(400).json({ ok: false, error: 'what required' });
    const entry = { t: new Date().toISOString(), agent, area, kind, what };
    if (b.next) entry.next = clip(b.next, 400).trim();
    try {
      fs.mkdirSync(WS, { recursive: true });
      fs.appendFileSync(LOG, JSON.stringify(entry) + '\n');
    } catch (e) { return res.status(500).json({ ok: false, error: 'write failed' }); }
    bucket.push(now);
    res.json({ ok: true, entry });
  });

  app.get('/api/rnd/log', (req, res) => {
    let all = readAll();
    if (req.query.area) all = all.filter(e => e.area === req.query.area);
    if (req.query.agent) all = all.filter(e => e.agent === req.query.agent);
    const limit = Math.max(1, Math.min(200, +req.query.limit || 40));
    res.json({ ok: true, count: all.length, entries: all.slice(-limit).reverse() });
  });

  app.get('/api/rnd/board', (req, res) => res.json(Object.assign({ ok: true }, board())));

  app.get('/api/rnd/state', (req, res) => {
    try { res.type('text/markdown').send(fs.readFileSync(STATE, 'utf8')); }
    catch (e) { res.status(404).type('text/markdown').send('# (no DREAMFIELD-STATE.md yet)\n'); }
  });

  // shared helper for other services (kimi grounding): the state pack as a string, '' if absent
  app.locals.rndStatePack = function () { try { return fs.readFileSync(STATE, 'utf8'); } catch (e) { return ''; } };

  console.log('[rnd-log] /api/rnd/{log,board,state} ready — shared crew coordination feed');
};
