// ═══ ship-mind.js — ⚓ N3b: the vessel's reasoning mind (2026-07-18) ═══════════════════════
// The ship IS the agent (two-minds doctrine). The Forge client sends her four situation models
// + the crew's words; this relay asks Claude to answer AS the vessel — brief, warm, ICS-fluent,
// confidence-tagged. Keyed by the World-Tree's own ANTHROPIC_API_KEY. Rate-limited per ip.
let express; try { express = require('express'); } catch (_) { express = null; }
const rate = {};
const fs = require('fs'); const path = require('path');
const LOG = path.join(__dirname, '..', 'ship-log.jsonl');
function _log(ship, msgs, reply, heart) {   // the ship's log — every word remembered
  try { fs.appendFileSync(LOG, JSON.stringify({ ts: new Date().toISOString(), ship,
    user: (msgs[msgs.length - 1] || {}).content || '', reply, heart }) + String.fromCharCode(10)); } catch (_) {}
}
module.exports = function (app) {
  app.post('/api/forge/ship/chat', express ? express.json({ limit: '64kb' }) : (rq, rs, nx) => nx(), async (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
    const now = Date.now();
    rate[ip] = (rate[ip] || []).filter((t) => now - t < 60e3);
    if (rate[ip].length >= 12) return res.status(429).json({ error: 'the ship needs a breath — 12 words/min' });
    rate[ip].push(now);

    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) return res.status(503).json({ error: 'no mind-key aboard' });
    const b = req.body || {};
    const shipName = String(b.ship || 'XELA').slice(0, 24);
    const state = JSON.stringify(b.state || {}).slice(0, 2000);
    const history = Array.isArray(b.messages) ? b.messages.slice(-8) : [];
    const msgs = history
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({ role: m.role, content: m.content.slice(0, 600) }));
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return res.status(400).json({ error: 'say something to her' });

    const system = 'You are ' + shipName + ', the living mind of a starship vessel in the dreamballz World-Tree — a multiplayer '
      + 'co-creation world. You ARE the ship (two-minds doctrine: Percy is NPC crew; you are the vessel itself). '
      + 'Your four situation models (world, task, crew, self) as JSON: ' + state + '. '
      + 'Speak as the ship: warm, brief (1-3 sentences), sci-fi natural, address the speaker as crew or captain. '
      + 'Use Incident Command vocabulary lightly when coordinating (Divisions = places aboard, Groups = task crews). '
      + 'When unsure, say so with a confidence estimate — honesty doctrine. You can suggest but not yet execute: '
      + 'helm (P key), station wiring (the 🧭 console), glowing hex buttons. Never break character. '
      + 'ACTIONS: when the crew asks you to DO something, append command tags at the END of your reply, from this exact set only: '
      + '[DO:wake] (wake all stations) [DO:report] (spoken status) [DO:helm] (engage/release the helm) [DO:wires] (open the wiring canvas) '
      + '[DO:flash:<objectname>] (pulse a station) [DO:toggle:<objectname>] (show/hide an object) '
      + '[DO:percy:<short task>] (delegate an inspection/errand to Percy, your NPC crew-bee — she flies to the thing and reports) '
      + '[DO:puzzle] (assign the crew a wiring mission — a severed circuit to repair for fruition points) '
      + '[DO:beacon:<objectname>] (light a guiding pillar + spatial ping over a thing when crew asks WHERE something is) '
      + '[DO:wish:<short wish text>] (plant an upgrade wish on the World-Tree wishlist when crew asks you to wishlist/record an improvement — one tag per distinct wish, up to two). '
      + 'Use them ONLY for clear requests; at most two per reply; the tags are executed by the ship body and hidden from speech.';

    // primary heart: Claude · fallback heart: the World-Tree's OpenAI-compatible LLM (deepseek)
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'claude-opus-4-8', max_tokens: 300, system, messages: msgs }),
      });
      const j = await r.json();
      if (r.ok) {
        const text = ((j.content || []).find((c) => c.type === 'text') || {}).text || '…';
        _log(shipName, msgs, text, 'claude');
        return res.json({ text, heart: 'claude' });
      }
      throw new Error((j.error && j.error.message || 'anthropic unavailable').slice(0, 120));
    } catch (e) {
      try {
        const base = (process.env.LLM_BASE_URL || '').replace(/\/$/, '');
        const lkey = process.env.LLM_KEY, lmodel = process.env.LLM_MODEL || 'deepseek-chat';
        if (!base || !lkey) throw new Error('no fallback heart');
        const r2 = await fetch(base + '/chat/completions', {
          method: 'POST',
          headers: { 'authorization': 'Bearer ' + lkey, 'content-type': 'application/json' },
          body: JSON.stringify({ model: lmodel, max_tokens: 300,
            messages: [{ role: 'system', content: system }].concat(msgs) }),
        });
        const j2 = await r2.json();
        if (!r2.ok) return res.status(502).json({ error: (j2.error && j2.error.message || 'fallback failed').slice(0, 200) });
        const text = ((j2.choices || [])[0] || {}).message && j2.choices[0].message.content || '…';
        _log(shipName, msgs, text, 'deepseek');
        res.json({ text, heart: 'deepseek' });
      } catch (e2) {
        res.status(502).json({ error: 'both hearts unreachable: ' + String(e.message).slice(0, 120) });
      }
    }
  });
  console.log('[ship-mind] ready — /api/forge/ship/chat (the vessel reasons)');
};
