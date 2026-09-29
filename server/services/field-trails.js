// field-trails.js — asynchronous ghost flight-paths (Kimi's blind-spot: the commons feels
// inhabited even when you're alone). When a dreamer flies XELA, their path is stored; everyone
// who loads the field sees the faint ribbons + discovery marks of those who flew before.
//   POST /api/dreamfield/trail {who, kind, points:[[x,y,z]...], mark}  → record a trail
//   GET  /api/dreamfield/trail?limit=N                                 → recent trails
module.exports = function (app) {
  const fs = require('fs'); const path = require('path');
  const DIR = path.join(__dirname, '..', '..', 'public', 'live', 'trails');
  const FILE = path.join(DIR, '_recent.json');
  const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return []; } };
  const save = (a) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(a.slice(-200))); };
  const json = require('express') ? require('express').json({ limit: '256kb' }) : (q, s, n) => n();

  app.post('/api/dreamfield/trail', json, (req, res) => {
    const b = req.body || {};
    const pts = Array.isArray(b.points) ? b.points.slice(0, 400).filter(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)) : [];
    if (pts.length < 2) return res.json({ ok: false, error: 'need >=2 points' });
    const trail = {
      who: String(b.who || 'a dreamer').slice(0, 24),
      kind: String(b.kind || 'flight').slice(0, 16),
      ts: Date.now(), points: pts,
      mark: b.mark ? String(b.mark).slice(0, 80) : null
    };
    const all = load(); all.push(trail); save(all);
    res.json({ ok: true, count: all.length });
  });

  app.get('/api/dreamfield/trail', (req, res) => {
    const lim = Math.min(120, parseInt(req.query.limit, 10) || 60);
    res.json({ ok: true, trails: load().slice(-lim) });
  });

  console.log('[field-trails] /api/dreamfield/trail ready — async ghost flight-paths (the commons feels inhabited)');
};
