// field-shippose.js — SHARED SHIP LOCATION (Phase D · Mark greenlit).
// Fly XELA somewhere and she STAYS there — for everyone, across reloads. One shared pose;
// "recall" sends her home to the vantage. rnd/XELA-RALPH-PLAN.md
//   POST /api/dreamfield/ship-pose {pos:[x,y,z], quat:[x,y,z,w], by}  → she rests here now
//   POST /api/dreamfield/ship-pose {home:true, by}                    → recall her to the vantage
//   GET  /api/dreamfield/ship-pose                                    → the current pose (or null = home)
module.exports = function (app) {
  const fs = require('fs'); const path = require('path');
  const DIR = path.join(__dirname, '..', '..', 'public', 'live');
  const FILE = path.join(DIR, 'ship-pose.json');
  const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return null; } };
  const save = (o) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(o)); };
  const json = require('express') ? require('express').json({ limit: '16kb' }) : (q, s, n) => n();
  const num3 = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
  const num4 = (a) => Array.isArray(a) && a.length === 4 && a.every(Number.isFinite);

  app.post('/api/dreamfield/ship-pose', json, (req, res) => {
    const b = req.body || {};
    if (b.home) { try { fs.unlinkSync(FILE); } catch (e) {} return res.json({ ok: true, home: true }); }
    if (!num3(b.pos)) return res.json({ ok: false, error: 'pos[3] required' });
    const pose = { pos: b.pos.map(Number), quat: num4(b.quat) ? b.quat.map(Number) : [0, 0, 0, 1], by: String(b.by || 'a pilot').slice(0, 24), ts: Date.now() };
    save(pose); res.json({ ok: true, pose });
  });

  app.get('/api/dreamfield/ship-pose', (req, res) => { res.json({ ok: true, pose: load() }); });

  console.log('[field-shippose] /api/dreamfield/ship-pose ready — shared ship location (fly her, she stays)');
};
