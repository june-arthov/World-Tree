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
    // VISION (2026-07-22): optional b.image = base64 jpeg/png (no data: prefix, ≤3MB). Moonshot's
    // vision models take OpenAI-style image_url content parts. Fallback eye for Percy's field patrol
    // while the Anthropic lane is out of credits — and a second opinion lane after.
    let userContent = text;
    let model = String(b.model || MODEL);
    if (b.image && String(b.image).length <= 3 * 1024 * 1024) {
      const mt = b.imageType === 'png' ? 'image/png' : 'image/jpeg';
      userContent = [
        { type: 'image_url', image_url: { url: 'data:' + mt + ';base64,' + String(b.image) } },
        { type: 'text', text: text }
      ];
      if (!b.model) model = process.env.KIMI_VISION_MODEL || 'moonshot-v1-8k-vision-preview';   // k-series are text-only
    }
    // GROUNDING (2026-07-22): Kimi is a fresh-context reasoning model — it told us straight it retains
    // nothing between sessions, which is how the parallel-build UI collision happened. Auto-prepend the
    // shared DREAMFIELD-STATE.md pack (served by rnd-log) so every ask wakes up knowing the systems,
    // conventions, and in-flight work. Opt out with {ground:false}; caller's system prompt still wins.
    let sys = String(b.system || SYS);
    if (b.ground !== false) {
      let pack = ''; try { pack = (app.locals.rndStatePack && app.locals.rndStatePack()) || ''; } catch (e) {}
      if (pack) sys += '\n\n=== WORLD-TREE / DREAMFIELD STATE (shared crew ground-truth, read before answering) ===\n' + pack.slice(0, 6000);
    }
    const payload = JSON.stringify({
      model: model,
      messages: [{ role: 'system', content: sys }, { role: 'user', content: userContent }],
      temperature: (b.temperature != null) ? Math.max(0, Math.min(1, +b.temperature)) : 1,   // kimi-k3 (reasoning) requires temp=1

      // Kimi's k2.6/k2.7/k3 are REASONING models — they spend tokens thinking (in reasoning_content)
      // BEFORE emitting the answer, so a low cap → the reply truncates (finish_reason:length) with an
      // EMPTY content. Give reasoning room (up to 8k) so the final answer actually lands.
      max_tokens: Math.min(8000, +b.maxTokens || 1200)
    });
    let u; try { u = new URL(BASE + '/chat/completions'); } catch (e) { return res.json({ ok: false, error: 'bad KIMI_BASE_URL' }); }
    const rq = https.request({ hostname: u.hostname, path: u.pathname + u.search, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + KEY, 'Content-Length': Buffer.byteLength(payload) },
      timeout: 180000 }, (pr) => {   // reasoning models (k2.6/k3) can think for a while — give them room
      let d = ''; pr.on('data', c => d += c); pr.on('end', () => {
        try {
          const j = JSON.parse(d);
          const msg = j.choices && j.choices[0] && j.choices[0].message;
          // reasoning models leave `content` empty and put the answer's thinking in reasoning_content;
          // prefer clean content, fall back to reasoning so Kimi is never mute.
          const txt = (msg && msg.content) || (msg && msg.reasoning_content);
          const fin = j.choices && j.choices[0] && j.choices[0].finish_reason;
          if (txt) return reply({ ok: true, text: txt, reasoned: !(msg && msg.content), truncated: fin === 'length', model: j.model || MODEL, agent: 'kimi' });
          return reply({ ok: false, error: (j.error && j.error.message) || ('no reply (finish=' + fin + ')'), agent: 'kimi' });
        } catch (e) { reply({ ok: false, error: 'parse error', raw: d.slice(0, 160) }); }
      });
    });
    let _done = false; const reply = (o) => { if (_done) return; _done = true; try { res.json(o); } catch (e) {} };
    rq.on('timeout', () => { rq.destroy(); reply({ ok: false, error: 'kimi timeout (>180s reasoning)', agent: 'kimi' }); });
    rq.on('error', e => reply({ ok: false, error: String(e.message || e), agent: 'kimi' }));
    rq.write(payload); rq.end();
  });

  app.get('/api/kimi/status', (req, res) => res.json({ enabled: !!KEY, model: MODEL, base: BASE, agent: 'kimi' }));
  console.log('[kimi] /api/kimi ready — ' + (KEY ? 'ENABLED (' + MODEL + ')' : 'disabled (set KIMI_API_KEY)'));
};
