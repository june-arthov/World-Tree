// ui-edits.js — team-shared store for the ★ R&D edit layer.
//   GET  /api/ui-edits            -> { ok, pages: { "/wishes/": { path: text, ... }, ... } }
//   GET  /api/ui-edits/:page      -> { ok, page, edits: { path: text, ... } }
//   POST /api/ui-edits {page, edits:{path:text}} -> merge (upsert) into that page
// Public + bounded + data-only (same philosophy as /api/wishlist and /api/quests): a shared
// R&D canvas. Edits are capped (<= 600 keys total, <= 400/page) and never hold secrets.
const fs = require('fs');
const path = require('path');

module.exports = function (app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'ui-edits.json');
  const MAX_PER_PAGE = 400;
  const MAX_TOTAL = 600;
  const clip = (s, n) => String(s == null ? '' : s).slice(0, n);

  function load() {
    try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); return (j && typeof j === 'object' && !Array.isArray(j)) ? j : {}; } catch (e) { return {}; }
  }
  function save(d) { try { fs.writeFileSync(FILE, JSON.stringify(d, null, 2)); } catch (e) {} }

  app.get('/api/ui-edits/:page', (req, res) => {
    const page = '/' + clip(req.params.page, 60).replace(/^\/+/, '').replace(/\/+$/, '');
    const d = load();
    res.json({ ok: true, page, edits: d[page] || {} });
  });

  app.get('/api/ui-edits', (req, res) => {
    res.json({ ok: true, pages: load() });
  });

  app.post('/api/ui-edits', (req, res) => {
    const b = req.body || {};
    const page = '/' + clip(b.page, 60).replace(/^\/+/, '').replace(/\/+$/, '');
    const edits = b.edits && typeof b.edits === 'object' ? b.edits : null;
    if (!page || page === '/' || !edits) return res.status(400).json({ error: 'page + edits {path:text} required' });

    const d = load();
    d[page] = d[page] || {};
    let n = 0;
    for (const k in edits) {
      if (n >= 200) break;
      const key = clip(k, 80);
      if (!key) continue;
      d[page][key] = clip(edits[k], 1000);
      n++;
    }
    // bounds — trim oldest keys per page, then shed oldest pages
    if (Object.keys(d[page]).length > MAX_PER_PAGE) {
      d[page] = Object.fromEntries(Object.entries(d[page]).slice(-MAX_PER_PAGE));
    }
    const pages = Object.keys(d);
    let total = pages.reduce((a, p) => a + Object.keys(d[p]).length, 0);
    while (total > MAX_TOTAL && pages.length > 0) {
      const first = pages.shift();
      total -= Object.keys(d[first]).length;
      delete d[first];
    }
    save(d);
    res.json({ ok: true, page, count: Object.keys(d[page]).length });
  });

  console.log('[ui-edits] ready — team-shared star edit store (' + FILE + ')');
};
