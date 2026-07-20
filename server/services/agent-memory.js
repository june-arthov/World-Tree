'use strict';
// 🧠 agent-memory.js — semantic recall for the tribe.
//
// Every agent (Fable, Opus, Sentinel, Kimi, Percy, human…) can REMEMBER what it did or learned,
// and later RECALL the most relevant past memories by meaning — not just keyword match. This is the
// idea worth stealing from ruflo's vector store, built the sovereign way: pure JavaScript, zero deps,
// zero external calls, all server-side. It uses TF-IDF cosine similarity — a lexical approximation of
// semantic search. Not neural embeddings, but real "what have we seen like this before?" recall, and
// it can be upgraded to true embeddings later behind the same endpoints.
//
//   POST   /api/memory/remember  {who, text, tags?, ref?}          → {id}
//   GET    /api/memory/recall?who=&q=&k=5&scope=own|all            → {results:[{text,score,who,tags,ref,ts}]}
//   GET    /api/memory/all?who=&limit=50                           → recent memories (no vectors)
//   DELETE /api/memory/:id  {who}                                  → forget one (owner-scoped)
//
// Storage: data/agent-memory.json (bounded). No secrets ever stored here.

const fs = require('fs');
const path = require('path');

module.exports = function (app, DATA_DIR) {
  const STORE = path.join(DATA_DIR, 'agent-memory.json');
  const MAX_MEMORIES = 5000;         // ring-buffer cap — oldest fall away when full
  const MAX_TEXT = 4000;             // per-memory text ceiling

  // tiny English stopword set — words too common to carry meaning
  const STOP = new Set(('a an and are as at be but by for if in into is it no not of on or such that the ' +
    'their then there these they this to was will with i you we he she they me my your our it its').split(' '));

  // lowercase → alnum tokens, drop stopwords and 1-char noise
  function tokenize(s) {
    return String(s || '').toLowerCase().split(/[^a-z0-9]+/)
      .filter(t => t.length > 1 && !STOP.has(t));
  }

  // term-frequency map {term: count}
  function tf(tokens) {
    const m = Object.create(null);
    for (const t of tokens) m[t] = (m[t] || 0) + 1;
    return m;
  }

  function load() { try { return JSON.parse(fs.readFileSync(STORE, 'utf8')); } catch (e) { return []; } }
  function save(arr) {
    try {
      const tmp = STORE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(arr));
      fs.renameSync(tmp, STORE);                    // atomic swap — never a half-written store
    } catch (e) {}
  }

  const S = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  let seq = 0;                                       // in-process counter for unique-ish ids (no Date.now in some envs)

  // cosine similarity between two tf maps, weighted by idf (computed over the candidate corpus)
  function cosineTFIDF(qtf, dtf, idf) {
    let dot = 0, qn = 0, dn = 0;
    for (const t in qtf) { const w = qtf[t] * (idf[t] || 0); qn += w * w; if (dtf[t]) dot += w * (dtf[t] * (idf[t] || 0)); }
    for (const t in dtf) { const w = dtf[t] * (idf[t] || 0); dn += w * w; }
    if (qn === 0 || dn === 0) return 0;
    return dot / (Math.sqrt(qn) * Math.sqrt(dn));
  }

  // ---- REMEMBER --------------------------------------------------------------
  app.post('/api/memory/remember', (req, res) => {
    const b = req.body || {};
    const who = S(b.who, 40).toLowerCase() || 'anon';
    const text = S(b.text, MAX_TEXT);
    if (!text.trim()) return res.status(400).json({ error: 'text required' });
    const tags = Array.isArray(b.tags) ? b.tags.slice(0, 8).map(t => S(t, 24)) : [];
    const arr = load();
    const id = 'mem-' + (arr.length ? (parseInt(arr[arr.length - 1].id.slice(4), 36) + 1).toString(36) : (++seq).toString(36));
    const rec = { id, who, text, tags, ref: S(b.ref, 200), ts: new Date().toISOString(), tf: tf(tokenize(text + ' ' + tags.join(' '))) };
    arr.push(rec);
    while (arr.length > MAX_MEMORIES) arr.shift();   // forget the oldest
    save(arr);
    res.json({ success: true, id });
  });

  // ---- RECALL ----------------------------------------------------------------
  app.get('/api/memory/recall', (req, res) => {
    const who = S(req.query.who, 40).toLowerCase();
    const q = S(req.query.q, MAX_TEXT);
    const k = Math.max(1, Math.min(20, parseInt(req.query.k, 10) || 5));
    const scope = req.query.scope === 'all' ? 'all' : 'own';
    if (!q.trim()) return res.status(400).json({ error: 'q required' });
    const all = load();
    // THE SHARED SKILL: every agent always recalls against the CANON (the project mythos + forge/dreamfield
    // scope, stored under who='canon') folded into its own memories. So the whole tribe thinks from the same
    // roots. scope='all' = the entire tribe's memory; scope='own' = this agent's memories + the shared canon.
    let pool;
    if (scope === 'all') pool = all;
    else if (who) pool = all.filter(m => m.who === who || m.who === 'canon');
    else pool = all.filter(m => m.who === 'canon');
    if (!pool.length) return res.json({ success: true, results: [] });

    // idf over the candidate pool: rare terms weigh more
    const df = Object.create(null);
    for (const m of pool) for (const t in m.tf) df[t] = (df[t] || 0) + 1;
    const N = pool.length, idf = Object.create(null);
    for (const t in df) idf[t] = Math.log(1 + N / df[t]);

    const qtf = tf(tokenize(q));
    const scored = pool.map(m => ({ m, score: cosineTFIDF(qtf, m.tf, idf) }))
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, k)
      .map(x => ({ id: x.m.id, who: x.m.who, text: x.m.text, tags: x.m.tags, ref: x.m.ref, ts: x.m.ts, score: +x.score.toFixed(4) }));
    res.json({ success: true, count: scored.length, results: scored });
  });

  // ---- LIST ------------------------------------------------------------------
  app.get('/api/memory/all', (req, res) => {
    const who = S(req.query.who, 40).toLowerCase();
    const limit = Math.max(1, Math.min(200, parseInt(req.query.limit, 10) || 50));
    let arr = load();
    if (who) arr = arr.filter(m => m.who === who);
    const out = arr.slice(-limit).reverse().map(m => ({ id: m.id, who: m.who, text: m.text, tags: m.tags, ref: m.ref, ts: m.ts }));
    res.json({ success: true, count: out.length, total: arr.length, memories: out });
  });

  // ---- CANON (the shared skill: the mythos every agent carries) --------------
  app.get('/api/memory/canon', (req, res) => {
    const arr = load().filter(m => m.who === 'canon')
      .map(m => ({ id: m.id, text: m.text, tags: m.tags, ts: m.ts }));
    res.json({ success: true, count: arr.length, canon: arr });
  });

  // ---- FORGET ----------------------------------------------------------------
  app.delete('/api/memory/:id', (req, res) => {
    const id = S(req.params.id, 40);
    const who = S((req.body || {}).who, 40).toLowerCase();
    const arr = load();
    const i = arr.findIndex(m => m.id === id);
    if (i < 0) return res.status(404).json({ error: 'no such memory' });
    if (who && arr[i].who !== who) return res.status(403).json({ error: 'not your memory' });
    const gone = arr.splice(i, 1)[0];
    save(arr);
    res.json({ success: true, forgot: gone.id });
  });

  console.log('[agent-memory] 🧠 semantic recall — POST /api/memory/remember · GET /api/memory/recall|all (TF-IDF cosine, sovereign, no deps)');
};
