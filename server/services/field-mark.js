// field-mark.js — PIN-TO-COMMONS (Kimi's discovery layer: the DISCOVERED naming moment).
// A dreamer names a place and pins it; everyone sees the named beacon. Discovery becomes shared.
//   POST /api/dreamfield/mark {who, pos, label}  → pin a named place
//   GET  /api/dreamfield/mark?limit=N            → recent pins
module.exports = function (app) {
  const fs = require('fs'); const path = require('path');
  const DIR = path.join(__dirname, '..', '..', 'public', 'live', 'marks');
  const FILE = path.join(DIR, '_marks.json');
  const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return []; } };
  const save = (a) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(a.slice(-150))); };
  const json = require('express') ? require('express').json({ limit: '32kb' }) : (q, s, n) => n();

  app.post('/api/dreamfield/mark', json, (req, res) => {
    const b = req.body || {};
    const pos = (Array.isArray(b.pos) && b.pos.length === 3 && b.pos.every(Number.isFinite)) ? b.pos : null;
    const label = String(b.label || '').slice(0, 48);
    if (!pos || !label) return res.json({ ok: false, error: 'pos + label required' });
    const mark = { id: 'm' + Date.now().toString(36), who: String(b.who || 'a dreamer').slice(0, 24), pos, label, ts: Date.now() };
    const all = load(); all.push(mark); save(all);
    res.json({ ok: true, id: mark.id, count: all.length });
  });

  app.get('/api/dreamfield/mark', (req, res) => {
    const lim = Math.min(150, parseInt(req.query.limit, 10) || 100);
    res.json({ ok: true, marks: load().slice(-lim) });
  });

  console.log('[field-mark] /api/dreamfield/mark ready — pin-to-commons (Kimi: the DISCOVERED naming moment)');
};
