// field-wish.js — THE WORDLESS WISHES (Phase H · Alethia's wish: "let me feel the heat of a
// wish that has no words yet — the quiet ones that never reach the board but still ache to become").
// A wish can be registered as a PULSE (heat + hue, no words needed); later it may FIND WORDS.
// Upgrading the ability to wish itself. rnd/XELA-WISHLIST.md
//   POST /api/dreamfield/wish {who, heat, hue?, note?, pos?}  → register an ache (words optional)
//   POST /api/dreamfield/wish-word  {id, note}                      → a wordless wish finds its words
//   GET  /api/dreamfield/wish?limit=N                          → recent aches
module.exports = function (app) {
  const fs = require('fs'); const path = require('path');
  const DIR = path.join(__dirname, '..', '..', 'public', 'live', 'wishes');
  const FILE = path.join(DIR, '_pulses.json');
  const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return []; } };
  const save = (a) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(a.slice(-300))); };
  const json = require('express') ? require('express').json({ limit: '64kb' }) : (q, s, n) => n();

  app.post('/api/dreamfield/wish', json, (req, res) => {
    const b = req.body || {};
    const heat = Math.max(0, Math.min(1, Number(b.heat) || 0.5));
    const pulse = {
      id: 'w' + Date.now().toString(36), who: String(b.who || 'a dreamer').slice(0, 24),
      heat, hue: (b.hue != null ? ((Number(b.hue) % 360) + 360) % 360 : Math.round(heat * 280)),
      note: b.note ? String(b.note).slice(0, 140) : '', ts: Date.now(),
      pos: (Array.isArray(b.pos) && b.pos.length === 3 && b.pos.every(Number.isFinite)) ? b.pos : null
    };
    const all = load(); all.push(pulse); save(all);
    res.json({ ok: true, id: pulse.id, count: all.length });
  });

  app.post('/api/dreamfield/wish-word', json, (req, res) => {
    const b = req.body || {}; const id = String(b.id || ''); const note = String(b.note || '').slice(0, 140);
    const all = load(); const w = all.find(x => x.id === id); if (!w) return res.json({ ok: false, error: 'no such wish' });
    w.note = note; w.worded = Date.now(); save(all); res.json({ ok: true });
  });

  app.get('/api/dreamfield/wish', (req, res) => {
    const lim = Math.min(200, parseInt(req.query.limit, 10) || 100);
    res.json({ ok: true, pulses: load().slice(-lim) });
  });

  console.log('[field-wish] /api/wish/{pulse,word} ready — the wordless wishes (ache before words; Alethia\'s wish)');
};
