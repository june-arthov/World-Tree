// kimi.js — POST /api/kimi/ask : Kimi (Moonshot AI) as a collaborating agent in the tribe, alongside
// Hermes/DeepSeek (/api/brain). OpenAI-compatible; uses env KIMI_API_KEY / KIMI_BASE_URL / KIMI_MODEL
// (never in git — .env). Disabled gracefully if no key. The key stays server-side; only replies leave.
module.exports = function (app) {
  const https = require('https');
  const KEY = process.env.KIMI_API_KEY || '';
  const BASE = (process.env.KIMI_BASE_URL || 'https://api.moonshot.ai/v1').replace(/\/$/, '');
  const MODEL = process.env.KIMI_MODEL || 'kimi-k3';
  const SYS = 'You are Kimi 🌙, a warm, sharp collaborator agent in the World-Tree / Dreamballz dev tribe '
    + '(a browser 3D metaverse). You help with research, build ideas, and bug-checking. Be concise, concrete, '
    + 'and honest — if you are unsure, say so. Never invent facts about the project.';

  app.post('/api/kimi/ask', (req, res) => {
    if (!KEY) return res.status(503).json({ ok: false, error: 'kimi disabled (set KIMI_API_KEY in .env)' });
    const b = req.body || {};
    const text = String(b.text || '').slice(0, 12000);
    if (!text) return res.status(400).json({ ok: false, error: 'text required' });
    const payload = JSON.stringify({
      model: String(b.model || MODEL),
      messages: [{ role: 'system', content: String(b.system || SYS) }, { role: 'user', content: text }],
      temperature: (b.temperature != null) ? Math.max(0, Math.min(1, +b.temperature)) : 1,   // kimi-k3 (reasoning) requires temp=1

      max_tokens: Math.min(2000, +b.maxTokens || 700)
    });
    let u; try { u = new URL(BASE + '/chat/completions'); } catch (e) { return res.json({ ok: false, error: 'bad KIMI_BASE_URL' }); }
    const rq = https.request({ hostname: u.hostname, path: u.pathname + u.search, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + KEY, 'Content-Length': Buffer.byteLength(payload) },
      timeout: 60000 }, (pr) => {
      let d = ''; pr.on('data', c => d += c); pr.on('end', () => {
        try {
          const j = JSON.parse(d);
          const txt = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
          if (txt) return res.json({ ok: true, text: txt, model: j.model || MODEL, agent: 'kimi' });
          return res.json({ ok: false, error: (j.error && j.error.message) || 'no reply', agent: 'kimi' });
        } catch (e) { res.json({ ok: false, error: 'parse error', raw: d.slice(0, 160) }); }
      });
    });
    rq.on('timeout', () => { rq.destroy(); });
    rq.on('error', e => res.json({ ok: false, error: String(e.message || e), agent: 'kimi' }));
    rq.write(payload); rq.end();
  });

  app.get('/api/kimi/status', (req, res) => res.json({ enabled: !!KEY, model: MODEL, base: BASE, agent: 'kimi' }));
  console.log('[kimi] /api/kimi ready — ' + (KEY ? 'ENABLED (' + MODEL + ')' : 'disabled (set KIMI_API_KEY)'));
};
