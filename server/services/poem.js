// poem.js — the memory-poem READ surface. 🏺
//   GET /api/poem           -> { count, updated, poems:[...] }   (newest-first per index.json)
//   GET /api/poem/status    -> { count, updated, vault, persona }
//   GET /api/poem/:name     -> one poem (verse + meta), 404 if absent
// Read-only. Crystallization is the CLI (poem-connectome/crystallize.js / `poem crystallize`);
// the poems live in poem-vault/memory/ and are indexed at poem-vault/memory/index.json.
// Poetry is the spec — verse keeps a memory true and hard to misuse.
const fs = require('fs');
const path = require('path');

module.exports = function (app) {
  const VAULT = path.resolve(__dirname, '..', '..', 'poem-vault', 'memory');
  const INDEX = path.join(VAULT, 'index.json');

  function load() {
    try {
      const d = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
      return { count: (d.count != null ? d.count : (d.poems || []).length), updated: d.updated || null, poems: d.poems || [] };
    } catch (e) {
      return { count: 0, updated: null, poems: [] };
    }
  }

  app.get('/api/poem/status', (req, res) => {
    const d = load();
    res.json({ ok: true, count: d.count, updated: d.updated, vault: VAULT, persona: 'celia' });
  });

  app.get('/api/poem', (req, res) => {
    const d = load();
    res.json({ ok: true, count: d.count, updated: d.updated, poems: d.poems });
  });

  app.get('/api/poem/:name', (req, res) => {
    const name = String(req.params.name || '').replace(/[^a-z0-9-]/g, '');
    // reserved: the poem-dreamball sub-routes and this service's own status handle those paths
    if (!name || name === 'status' || name === 'seal' || name.indexOf('dreamball') === 0) {
      return res.status(404).json({ error: 'no such poem' });
    }
    const d = load();
    const poem = d.poems.find(p => p.name === name);
    if (!poem) return res.status(404).json({ error: 'no poem named "' + name + '"' });
    res.json({ ok: true, poem });
  });

  console.log('[poem] /api/poem ready — read-only verse over poem-vault/memory (' + load().count + ' poems)');
};
