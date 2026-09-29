// field-presence.js — LIVE CREW (Phase C: the commons is alive NOW, not just historical).
// Ghost-trails show who flew before; presence shows who is here THIS moment. Ephemeral, in-memory,
// TTL 30s — no tracking stored, pure now. rnd/XELA-RALPH-PLAN.md
//   POST /api/dreamfield/presence {who, pos, state}  → heartbeat (I am here)
//   GET  /api/dreamfield/presence?me=<who>           → the others here now
module.exports = function (app) {
  const json = require('express') ? require('express').json({ limit: '16kb' }) : (q, s, n) => n();
  const seen = new Map(); const TTL = 30000;

  app.post('/api/dreamfield/presence', json, (req, res) => {
    const b = req.body || {};
    const who = String(b.who || 'a dreamer').slice(0, 24);
    const pos = (Array.isArray(b.pos) && b.pos.length === 3 && b.pos.every(Number.isFinite)) ? b.pos : [0, 0, 0];
    const state = String(b.state || 'field').slice(0, 16);
    seen.set(who, { who, pos, state, ts: Date.now() });
    res.json({ ok: true });
  });

  app.get('/api/dreamfield/presence', (req, res) => {
    const now = Date.now(), me = String(req.query.me || '');
    const here = [];
    for (const [k, v] of seen) { if (now - v.ts > TTL) { seen.delete(k); continue; } if (k !== me) here.push(v); }
    res.json({ ok: true, here, count: here.length });
  });

  console.log('[field-presence] /api/dreamfield/presence ready — live crew (the commons is alive NOW)');
};
