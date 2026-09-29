// ship-fork.js — non-destructive DreamBall forks for the Drydock (rnd/DRYDOCK-CONCEPT.md).
// Editing a ship FORKS a new content-addressed edit-manifest (base glb + moved-part deltas); the
// original DreamBall persists untouched (big-toe's volatile-branch idea, SolidWorks' version history).
// A fork is small — just the transforms — so re-sealing is cheap; the base fruit is never mutated.
//   POST /api/dreamfield/ship-fork {base, edits:[{name,pos:[x,y,z]}], by}  → seal a fork
//   GET  /api/dreamfield/ship-fork?base=<id>                               → the latest fork's edits
module.exports = function (app) {
  const fs = require('fs'); const path = require('path');
  const DIR = path.join(__dirname, '..', '..', 'public', 'live', 'forks');
  const clean = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);

  app.post('/api/dreamfield/ship-fork', require('express') ? require('express').json({ limit: '256kb' }) : (q, s, n) => n(), (req, res) => {
    const b = req.body || {};
    const base = clean(b.base); if (!base) return res.status(400).json({ ok: false, error: 'base required' });
    if (!Array.isArray(b.edits)) return res.status(400).json({ ok: false, error: 'edits[] required' });
    const edits = b.edits.slice(0, 400).map(e => ({
      name: String(e.name || '').slice(0, 80),
      pos: Array.isArray(e.pos) ? e.pos.slice(0, 3).map(Number) : null
    })).filter(e => e.name && e.pos && e.pos.every(Number.isFinite));
    const by = String(b.by || 'pointer').slice(0, 24);
    const id = 'fork' + Date.now().toString(36);
    try {
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(path.join(DIR, id + '.json'), JSON.stringify({ id, base, by, ts: Date.now(), edits }));
      // index the latest fork per base
      const idxP = path.join(DIR, '_latest.json'); let idx = {};
      try { idx = JSON.parse(fs.readFileSync(idxP, 'utf8')); } catch (e) {}
      idx[base] = id; fs.writeFileSync(idxP, JSON.stringify(idx));
    } catch (e) { return res.status(500).json({ ok: false, error: 'fork-vault write failed' }); }
    res.json({ ok: true, id, base, count: edits.length, url: '/dreamfield/?ship=' + base + '&fork=' + id });
  });

  app.get('/api/dreamfield/ship-fork', (req, res) => {
    const base = clean(req.query.base); if (!base) return res.json({ ok: true, edits: [] });
    try {
      const idx = JSON.parse(fs.readFileSync(path.join(DIR, '_latest.json'), 'utf8'));
      const id = idx[base]; if (!id) return res.json({ ok: true, edits: [] });
      const fork = JSON.parse(fs.readFileSync(path.join(DIR, clean(id) + '.json'), 'utf8'));
      res.json({ ok: true, id: fork.id, by: fork.by, ts: fork.ts, edits: fork.edits });
    } catch (e) { res.json({ ok: true, edits: [] }); }
  });

  console.log('[ship-fork] /api/dreamfield/ship-fork ready — non-destructive DreamBall forks (the Drydock seal-loop)');
};
