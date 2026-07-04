// brain.js — the model-agnostic BRAIN for the Council/XIBU/Hermes (hermes-agent ingest: any model, no
// lock-in). POST /api/brain {text, persona} grounds the query in World-Tree Recall, then calls a
// CONFIGURABLE OpenAI-compatible endpoint (env LLM_BASE_URL / LLM_KEY / LLM_MODEL — OpenRouter, a local
// model, Nous Portal, anything). No endpoint set / call fails -> graceful GROUNDED fallback (returns
// the recalled notes, honestly says the brain isn't wired). Sovereign: dodges the Anthropic billing wall.
const http = require('http');
const https = require('https');

module.exports = function (app) {
  const BASE = (process.env.LLM_BASE_URL || '').replace(/\/$/, '');
  const KEY = process.env.LLM_KEY || '';
  const MODEL = process.env.LLM_MODEL || 'gpt-3.5-turbo';
  const SYS = {
    hermes: 'You are Hermes ☤, the messenger-agent nested in Xibudojo (World-Tree OS). Terse, wise, sci-fi-warm. Answer grounded in the provided World-Tree notes; if they do not cover it, say so plainly. Never invent facts about the project.',
    xibu: 'You are Sifu Xibu 🐕, the wise-old-dog master of the dojo — grounded, kind, measure-and-verify. Answer from the provided World-Tree notes; be honest about what is unknown.',
    default: 'You are a guide of the World-Tree OS council. Answer grounded in the provided notes; be honest about what is not known. Never invent project facts.',
  };

  function recall(q) {
    return new Promise(function (resolve) {
      const req = http.request({ host: '127.0.0.1', port: 3000, path: '/api/recall?q=' + encodeURIComponent(q) + '&k=4', timeout: 4000 }, function (r) {
        let b = ''; r.on('data', function (c) { b += c; }); r.on('end', function () { try { resolve(JSON.parse(b).results || []); } catch (e) { resolve([]); } });
      });
      req.on('error', function () { resolve([]); }); req.on('timeout', function () { req.destroy(); resolve([]); }); req.end();
    });
  }
  function callLLM(system, user) {
    return new Promise(function (resolve, reject) {
      if (!BASE || !KEY) { reject(new Error('no-endpoint')); return; }
      let url; try { url = new URL(BASE + '/chat/completions'); } catch (e) { reject(new Error('bad-base-url')); return; }
      const lib = url.protocol === 'https:' ? https : http;
      const payload = JSON.stringify({ model: MODEL, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 500, temperature: 0.7 });
      const req = lib.request({ hostname: url.hostname, port: url.port || (url.protocol === 'https:' ? 443 : 80), path: url.pathname + (url.search || ''), method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY, 'Content-Length': Buffer.byteLength(payload) }, timeout: 30000 }, function (r) {
        let b = ''; r.on('data', function (c) { b += c; }); r.on('end', function () {
          try { const j = JSON.parse(b); const t = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content; if (t) resolve(String(t).trim()); else reject(new Error('bad-response')); } catch (e) { reject(e); }
        });
      });
      req.on('error', reject); req.on('timeout', function () { req.destroy(); reject(new Error('timeout')); }); req.write(payload); req.end();
    });
  }

  app.get('/api/brain/status', function (req, res) {
    let host = '';
    try { host = BASE ? new URL(BASE).host : ''; } catch (e) { host = ''; }
    res.json({ wired: !!(BASE && KEY), model: (BASE && KEY) ? MODEL : null, endpoint: host || null, personas: Object.keys(SYS) });
  });

  app.post('/api/brain', function (req, res) {
    const body = req.body || {};
    const text = String(body.text || '').slice(0, 2000);
    const system = SYS[body.persona] || SYS.default;
    if (!text) return res.status(400).json({ error: 'text required' });
    recall(text).then(function (notes) {
      const ground = notes.length ? ('Relevant World-Tree notes:\n' + notes.map(function (n) { return '- ' + n.title + ': ' + (n.desc || n.snippet || ''); }).join('\n')) : '(no matching notes in memory)';
      callLLM(system + '\n\n' + ground, text)
        .then(function (answer) { res.json({ text: answer, model: MODEL, brain: 'llm', grounded: notes.map(function (n) { return { id: n.id, title: n.title }; }) }); })
        .catch(function (e) {
          res.json({
            brain: 'fallback', reason: e.message, model: null,
            text: notes.length ? 'no model-brain wired yet (set LLM_BASE_URL / LLM_KEY / LLM_MODEL to nest one, sovereign). the tree recalls:' : 'no model-brain wired, and the tree holds no memory of that yet. set LLM_* to nest a Hermes.',
            grounded: notes.map(function (n) { return { id: n.id, title: n.title, desc: n.desc }; }),
          });
        });
    });
  });

  console.log('[brain] /api/brain ready — ' + (BASE && KEY ? ('LLM ' + MODEL + ' @ ' + BASE) : 'no LLM configured (grounded fallback)'));
};
