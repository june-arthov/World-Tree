'use strict';
// 🜛 agent-forge.js — SUMMON new AI collaborators into the dojo. Name a persona + role, give it an
// OpenAI-compatible provider (base_url + model) and an API key, and it joins the team: it can be
// asked, it appears on the /weave/ board, and (once tagged) the wishing-tree's Loom routes work to it.
// The hermes-harness pattern, made a one-form act. Keys are stored SERVER-SIDE ONLY in a gitignored
// mode-600 secrets file — NEVER returned, NEVER logged, NEVER in git.
//
//   POST /api/agents/summon   {name, glyph?, role, baseUrl, model, key, temperature?}  → roster entry (NO key)
//   GET  /api/agents/roster                                                             → personas (NO keys)
//   POST /api/agents/:name/ask {text, system?, maxTokens?}                              → the persona replies
//   DELETE /api/agents/:name                                                            → banish (removes config + key)

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

module.exports = function (app, DATA_DIR) {
  const CONF = path.join(DATA_DIR, 'agent-personas.json');          // git-safe: NO keys here
  const SECRETS = path.join(__dirname, '..', '..', '.secrets', 'agent-keys.json');   // gitignored, 600

  function loadConf() { try { return JSON.parse(fs.readFileSync(CONF, 'utf8')); } catch (e) { return {}; } }
  function saveConf(o) { try { fs.writeFileSync(CONF, JSON.stringify(o, null, 2)); } catch (e) {} }
  function loadKeys() { try { return JSON.parse(fs.readFileSync(SECRETS, 'utf8')); } catch (e) { return {}; } }
  function saveKeys(o) { try { fs.mkdirSync(path.dirname(SECRETS), { recursive: true, mode: 0o700 }); fs.writeFileSync(SECRETS, JSON.stringify(o), { mode: 0o600 }); } catch (e) {} }

  const S = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const nameOK = (s) => typeof s === 'string' && /^[a-z0-9][a-z0-9_-]{1,23}$/.test(s);

  // call a persona's OpenAI-compatible chat endpoint with its stored key
  function callPersona(p, key, messages, maxTokens) {
    return new Promise((res) => {
      let u; try { u = new URL((p.baseUrl.replace(/\/$/, '')) + '/chat/completions'); } catch (e) { return res({ error: 'bad baseUrl' }); }
      const msg = { model: p.model, messages, max_tokens: maxTokens || 400 };
      if (p.temperature != null) msg.temperature = p.temperature;
      const body = JSON.stringify(msg);
      const lib = u.protocol === 'http:' ? http : https;
      const r = lib.request({ hostname: u.hostname, port: u.port || (u.protocol === 'http:' ? 80 : 443), path: u.pathname, method: 'POST', headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }, timeout: 55000 },
        (x) => { let d = ''; x.on('data', c => d += c); x.on('end', () => { try { const j = JSON.parse(d); const m = j.choices && j.choices[0] && j.choices[0].message; res(m ? { text: (m.content || m.reasoning_content || '').trim() } : { error: (j.error && j.error.message) || 'no reply' }); } catch (e) { res({ error: 'bad response' }); } }); });
      r.on('timeout', () => { r.destroy(); res({ error: 'timeout' }); });
      r.on('error', (e) => res({ error: e.message }));
      r.write(body); r.end();
    });
  }

  // auto-recall (THE MEMORY SKILL, given to every summoned agent): pull this agent's own memories + the
  // shared canon (the mythos + forge/dreamfield scope) most relevant to the question, so the persona answers
  // grounded — without lifting a finger. Best-effort, short timeout, silent on failure.
  function recall(name, query) {
    return new Promise((res) => {
      const q = encodeURIComponent(String(query || '').slice(0, 500));
      const rq = http.get({ host: 'localhost', port: 3000, path: '/api/memory/recall?who=' + encodeURIComponent(name) + '&q=' + q + '&k=3' },
        (x) => { let d = ''; x.on('data', c => d += c); x.on('end', () => { try { const j = JSON.parse(d); res((j.results || []).map(r => '- ' + r.text).join('\n')); } catch (e) { res(''); } }); });
      rq.on('error', () => res('')); rq.setTimeout(4000, () => { rq.destroy(); res(''); });
    });
  }

  // public view — never the key
  function pub(name, p) { return { name, glyph: p.glyph || '🤖', role: p.role || '', model: p.model, baseUrl: p.baseUrl, temperature: p.temperature, tags: p.tags || [name], summonedAt: p.summonedAt, by: p.by || null }; }

  app.get('/api/agents/roster', (req, res) => {
    const c = loadConf();
    res.json({ success: true, agents: Object.keys(c).map(n => pub(n, c[n])) });
  });

  app.post('/api/agents/summon', (req, res) => {
    const b = req.body || {};
    const name = S(b.name, 24).toLowerCase();
    if (!nameOK(name)) return res.status(400).json({ error: 'name must be a-z0-9_- (2-24 chars)' });
    if (!S(b.baseUrl, 200) || !S(b.model, 60) || !S(b.key, 400)) return res.status(400).json({ error: 'baseUrl, model, key required' });
    const c = loadConf(), k = loadKeys();
    c[name] = {
      glyph: S(b.glyph, 8) || '🤖', role: S(b.role, 200), baseUrl: S(b.baseUrl, 200), model: S(b.model, 60),
      temperature: (b.temperature != null ? Number(b.temperature) : undefined),
      tags: Array.isArray(b.tags) ? b.tags.slice(0, 8).map(t => S(t, 24)) : [name],
      summonedAt: new Date().toISOString(), by: S(b.by, 40) || 'owner',
    };
    k[name] = S(b.key, 400);           // the key: server-side secrets ONLY
    saveConf(c); saveKeys(k);
    try { require('./tree-trunk').record({ who: c[name].by, what: { kind: 'agent-summoned', ref: name, note: name + ' (' + c[name].model + ') — ' + c[name].role.slice(0, 60) } }, 'agent-forge'); } catch (e) {}
    res.json({ success: true, agent: pub(name, c[name]) });   // never echoes the key
  });

  app.post('/api/agents/:name/ask', async (req, res) => {
    const name = S(req.params.name, 24).toLowerCase();
    const c = loadConf(), k = loadKeys();
    if (!c[name] || !k[name]) return res.status(404).json({ error: 'no such agent' });
    const userText = S((req.body || {}).text, 8000) || 'hello';
    const messages = [];
    // the memory SKILL: ground the persona in the mythos + its own memories (caller can opt out with memory:false)
    if ((req.body || {}).memory !== false) {
      const ctx = await recall(name, userText);
      if (ctx) messages.push({ role: 'system', content: 'World-Tree dojo — relevant memory & canon you carry (recall before you build):\n' + ctx });
    }
    if (S((req.body || {}).system, 4000)) messages.push({ role: 'system', content: S(req.body.system, 4000) });
    messages.push({ role: 'user', content: userText });
    const out = await callPersona(c[name], k[name], messages, Math.min(1200, Number((req.body || {}).maxTokens) || 400));
    if (out.error) return res.status(502).json({ error: out.error });
    res.json({ success: true, agent: name, model: c[name].model, text: out.text });
  });

  app.delete('/api/agents/:name', (req, res) => {
    const name = S(req.params.name, 24).toLowerCase();
    const c = loadConf(), k = loadKeys();
    if (!c[name]) return res.status(404).json({ error: 'no such agent' });
    delete c[name]; delete k[name]; saveConf(c); saveKeys(k);
    res.json({ success: true, banished: name });
  });

  console.log('[agent-forge] 🜛 summon collaborators — POST /api/agents/summon|/:name/ask · GET /api/agents/roster (keys server-side only)');
};
