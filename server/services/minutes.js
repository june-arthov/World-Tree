// minutes.js — Scape Minutes (meetily ingest): store session minutes + turn action-items into wishes.
// POST /api/minutes  {scape,attendees,messages}  → builds structured minutes (via scapeminutes lib),
//   stores them, and spawns one WISH per action-item (source:"minutes:<scape>"). The loop:
//   meeting → minutes → wishes → (BOOP curates) → built → a walkable world.
// GET /api/minutes → recent minutes.  Pure node, no LLM (a live AI can refine later).
const fs = require('fs');
const path = require('path');
const http = require('http');
const SM = require('../../public/farmforge/lib/scapeminutes.js'); // node export: buildMinutes(...)

module.exports = function (app) {
  const DIR = path.join('/root/dashboard_v3/data', 'minutes');
  try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) {}

  function spawnWish(text, owner, scape) {
    try {
      const data = JSON.stringify({ text: text, agent: owner || 'the meeting', source: 'minutes:' + (scape || '') });
      const req = http.request({ host: '127.0.0.1', port: 3000, path: '/api/wishlist', method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }, timeout: 4000 }, () => {});
      req.on('error', () => {}); req.on('timeout', () => req.destroy()); req.write(data); req.end();
    } catch (e) {}
  }

  app.post('/api/minutes', (req, res) => {
    let m = req.body || {};
    if (!m.summary && (m.messages || m.attendees)) { try { m = SM.buildMinutes(m); } catch (e) { m = null; } }
    if (!m || !m.summary) return res.status(400).json({ error: 'need a minutes object or a session {scape,attendees,messages}' });
    m.at = m.at || new Date().toISOString();
    m.id = 'min-' + Date.now().toString(36);
    try { fs.writeFileSync(path.join(DIR, m.id + '.json'), JSON.stringify(m, null, 2)); } catch (e) {}
    (m.actionItems || []).forEach((ai) => spawnWish(ai.text, ai.owner, m.scape));
    res.json({ ok: true, id: m.id, minutes: m, wishesSpawned: (m.actionItems || []).length });
  });

  app.get('/api/minutes', (req, res) => {
    let items = [];
    try { items = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().slice(-30)
      .map((f) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { return null; } }).filter(Boolean); } catch (e) {}
    res.json({ minutes: items });
  });

  console.log('[minutes] /api/minutes ready');
};
