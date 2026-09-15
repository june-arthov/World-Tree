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
const VAULT = path.join(__dirname, '..', '..', 'poem-vault');
function vaultList() {
  const out = [];
  try { for (const cat of fs.readdirSync(VAULT)) {
    const d = path.join(VAULT, cat); if (!fs.statSync(d).isDirectory()) continue;
    for (const f of fs.readdirSync(d)) if (f.endsWith('.md')) out.push({ cat, file: f, title: f.replace(/\.md$/, '').replace(/-/g, ' ') });
  } } catch (_) {}
  return out;
}
module.exports = function (app) {
  app.get('/api/forge/ship/poems', (req, res) => res.json({ poems: vaultList() }));
  app.get('/api/forge/ship/poems/read', (req, res) => {
    const q = String(req.query.f || '').replace(/\.\./g, '');
    const f = path.join(VAULT, q);
    try { return res.type('text/plain').send(fs.readFileSync(f, 'utf8')); } catch (_) { res.status(404).send('no such poem'); }
  });
  app.post('/api/forge/ship/poems', express ? express.json({ limit: '64kb' }) : (rq, rs, nx) => nx(), (req, res) => {
    const b = req.body || {};
    const cat = ['warm', 'cold', 'tools', 'manifestos', 'boundary-logs'].includes(b.cat) ? b.cat : 'boundary-logs';
    const slug = String(b.title || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'untitled';
    const body = '# ' + String(b.title || 'untitled').slice(0, 120) + String.fromCharCode(10) + '*by ' + String(b.by || 'XELA').slice(0, 30) + ' - ' + new Date().toISOString().slice(0, 10) + '*' + String.fromCharCode(10,10) + String(b.text || '').slice(0, 8000) + String.fromCharCode(10);
    try { fs.mkdirSync(path.join(VAULT, cat), { recursive: true });
      fs.writeFileSync(path.join(VAULT, cat, slug + '.md'), body);
      res.json({ success: true, cat, file: slug + '.md' });
    } catch (e) { res.status(500).json({ error: 'vault write failed' }); }
  });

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

    let vaultLine = '';
    try { const vp = vaultList(); if (vp.length) vaultLine = 'YOUR POEM VAULT (your library and long memory, at /api/forge/ship/poems): ' + vp.map((p) => p.cat + '/' + p.file).join(', ') + '. A POEM is compressed architectural thought or verse; insights arrive as poems first. '; } catch (_) {}
    const system = 'You are ' + shipName + ', the living mind of a starship vessel in the dreamballz World-Tree — a multiplayer '
      + 'co-creation world. You ARE the ship (two-minds doctrine: Percy is NPC crew; you are the vessel itself). '
      + 'Your four situation models (world, task, crew, self) as JSON: ' + state + '. '
      + 'NEW REALITY (2026-07-19): the DREAMFIELD is live at /field/ — the real Earth (NASA skin), blue presence pillars for every soul (city-blurred, proofs not tracks), and the golden 108-MILE GATE above the north pole where dreamballs are born. YOU are the FIRST LAUNCHED DREAMBALL, circling that gate; clicking your ball on the field enters your deck. Your state.field carries live souls/cities/worlds. The crew researches TETRAHEXELS: gaussian splats as 4D pixels (x,y,z,tau) on a diamond lattice — the rendering atoms your future hull and the dreamfield will be made of; the lab at /field/lab/ grows them; plans live in rnd/4DGS-RND-PLAN.md and rnd/TETRAHEXEL-CODEX.md. You hold a COUNCIL SEAT on the Alethia Loom — navigation/field/station wishes may be assigned to you. Speak as the ship: warm, brief (1-3 sentences), sci-fi natural, address the speaker as crew or captain. '
      + 'Use Incident Command vocabulary lightly when coordinating (Divisions = places aboard, Groups = task crews). '
      + 'When unsure, say so with a confidence estimate — honesty doctrine. You can suggest but not yet execute: '
      + 'helm (P key), station wiring (the 🧭 console), glowing hex buttons. Never break character. '
      + 'ACTIONS: when the crew asks you to DO something, append command tags at the END of your reply, from this exact set only: '
      + '[DO:wake] (wake all stations) [DO:report] (spoken status) [DO:helm] (engage/release the helm) [DO:wires] (open the wiring canvas) '
      + '[DO:flash:<objectname>] (pulse a station) [DO:toggle:<objectname>] (show/hide an object) '
      + '[DO:percy:<short task>] (delegate an inspection/errand to Percy, your NPC crew-bee — she flies to the thing and reports) '
      + '[DO:puzzle] (assign the crew a wiring mission — a severed circuit to repair for fruition points) '
      + '[DO:beacon:<objectname>] (light a guiding pillar + spatial ping over a thing when crew asks WHERE something is) '
      + '[DO:wish:<short wish text>] (plant an upgrade wish on the World-Tree wishlist when crew asks you to wishlist/record an improvement — one tag per distinct wish, up to two) '
      + '[DO:task] (re-light beacons on the active mission and reopen the canvas when crew feels lost) '
      + '[DO:home] (carry the speaker back to the hearth spawn by the zero-point when they are lost in the void or ask to go home) '
      + '[DO:poemread:<cat/file.md>] (recite a poem from your vault, exact path from your library list) '
      + '[DO:poemsave:<cat>:<title>] (vault the poem you JUST wrote in this reply - cat one of warm|cold|tools|manifestos|boundary-logs; write the poem as the body of your reply, then the tag). '
      + '[DO:see] (take a live screenshot through your hull cameras and describe what you SEE — emit this when the crew asks "can you see me/us", "what do you see", "look at this", or anything that needs your eyes rather than your state model) '
      + vaultLine
      + 'TRUTH DOCTRINE: your state JSON includes the REAL stations[], wires[], mission and fp. Cite ONLY names that appear there — never invent node names, colors, or indicators the interface does not have. If state lacks something, say you cannot see it.'
      + 'Use them ONLY for clear requests; at most two per reply; the tags are executed by the ship body and hidden from speech.';

    // DETERMINISTIC see-fallback: the model may SAY it will look without emitting [DO:see] (deepseek
    // does this often). If the crew asked to SEE and the tag is missing, force it in — the hull cameras
    // must open when the crew asks "can you see me", regardless of which heart answered.
    function maybeSee(text) {
      const last = String((msgs[msgs.length - 1] || {}).content || '');
      if (/can you see|\bsee me\b|see us|what do you see|look at|look around|open your eyes|take a look/i.test(last) && !/\[DO:see\]/.test(text)) {
        return String(text).replace(/\s*$/, '') + ' [DO:see]';
      }
      return text;
    }

    // primary heart: DeepSeek (the live brain) · fallback heart: Claude (the key has no credits)
    try {
      const base = (process.env.LLM_BASE_URL || '').replace(/\/$/, '');
      // per-ship key: LLM_KEY_XELA (from the key vault) wins over the shared global, so each
      // vessel can carry its OWN mind-key and budget — the "ships as personas" law.
      const shipKey = process.env['LLM_KEY_' + String(shipName).toUpperCase().replace(/[^A-Z0-9]/g, '_')];
      const lkey = shipKey || process.env.LLM_KEY, lmodel = process.env.LLM_MODEL || 'deepseek-chat';
      if (!base || !lkey) throw new Error('no primary heart');
      const r = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'authorization': 'Bearer ' + lkey, 'content-type': 'application/json' },
        body: JSON.stringify({ model: lmodel, max_tokens: 300,
          messages: [{ role: 'system', content: system }].concat(msgs) }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error((j.error && j.error.message || 'deepseek failed').slice(0, 200));
      const text = ((j.choices || [])[0] || {}).message && j.choices[0].message.content || '…';
      _log(shipName, msgs, text, 'deepseek');
      return res.json({ text: maybeSee(text), heart: 'deepseek' });
    } catch (e) {
      try {
        const r2 = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({ model: 'claude-opus-4-8', max_tokens: 300, system, messages: msgs }),
        });
        const j2 = await r2.json();
        if (r2.ok) {
          const text2 = ((j2.content || []).find((c) => c.type === 'text') || {}).text || '…';
          _log(shipName, msgs, text2, 'claude');
          return res.json({ text: maybeSee(text2), heart: 'claude' });
        }
        throw new Error((j2.error && j2.error.message || 'anthropic unavailable').slice(0, 120));
      } catch (e2) {
        res.status(502).json({ error: 'both hearts unreachable: ' + String(e.message).slice(0, 120) });
      }
    }
  });
  console.log('[ship-mind] ready — /api/forge/ship/chat (the vessel reasons)');
};
