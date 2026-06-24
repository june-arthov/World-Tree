// Hyper-sigil store — the initial interface backend for creating a hypersigil
// (DREAM.ball Phase II: a project's outward-facing emblem) + its naming/classification
// media set. Auth-excluded (mounted under /api/public/sigil) so the creator works
// without login, matching the devterm uploader pattern.
//
// ⚠ INTEGRATION SEAM — this is a LOCAL store (game-workspace/sigils/<slug>.json).
// When access to git@github.com:aetherpunk108/hypersigil-store-backend.git lands
// (Duke's key-master backend), swap the read/write bodies of saveSigil/loadSigil/
// listSigils for that API's client. The HTTP surface + JSON shape stay the same so
// the front-end (public/sigil/) needs zero changes. See HYPERSIGIL-RND.md.
const fs = require('fs');
const path = require('path');

module.exports = function (app, WORKSPACE_DIR) {
  const SIGILS_DIR = path.join(WORKSPACE_DIR, 'sigils');
  if (!fs.existsSync(SIGILS_DIR)) fs.mkdirSync(SIGILS_DIR, { recursive: true });

  const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  const clip = (s, n) => String(s == null ? '' : s).slice(0, n);

  // ── store adapter (swap these three for the hypersigil-store-backend client) ──
  function saveSigil(slug, doc) { fs.writeFileSync(path.join(SIGILS_DIR, slug + '.json'), JSON.stringify(doc, null, 2)); }
  function loadSigil(slug) { return JSON.parse(fs.readFileSync(path.join(SIGILS_DIR, slug + '.json'), 'utf8')); }
  function listSigils() { return fs.readdirSync(SIGILS_DIR).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')); }
  // ──────────────────────────────────────────────────────────────────────────────

  // Create / update a hypersigil + its classified media set.
  app.post('/api/public/sigil', (req, res) => {
    try {
      const b = req.body || {};
      const slug = slugify(b.slug || b.name);
      if (!slug) return res.status(400).json({ error: 'name/slug required' });
      const media = Array.isArray(b.media) ? b.media.slice(0, 64).map(m => ({
        url: clip(m.url, 512),
        name: clip(m.name, 160),
        classification: clip(m.classification, 64),   // the naming-class (realm / type)
        tags: (Array.isArray(m.tags) ? m.tags : []).slice(0, 24).map(t => clip(t, 40)),
      })) : [];
      const existing = listSigils().includes(slug) ? loadSigil(slug) : {};
      const doc = {
        slug,
        name: clip(b.name, 160) || slug,
        glyph: clip(b.glyph, 8),                       // emoji/short symbol
        mythos: clip(b.mythos, 4000),                  // the project's story it holds
        instructions: clip(b.instructions, 4000),      // operating instructions it carries
        classScheme: clip(b.classScheme, 64) || 'realms',
        media,
        createdAt: existing.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      saveSigil(slug, doc);
      res.json({ success: true, slug, url: '/sigil/?s=' + slug, sigil: doc });
    } catch (e) { res.status(500).json({ error: 'save failed: ' + e.message }); }
  });

  // List all hypersigils.
  app.get('/api/public/sigil', (req, res) => {
    try { res.json({ sigils: listSigils() }); } catch (e) { res.json({ sigils: [] }); }
  });

  // Fetch one hypersigil.
  app.get('/api/public/sigil/:slug', (req, res) => {
    try { res.json(loadSigil(slugify(req.params.slug))); }
    catch (e) { res.status(404).json({ error: 'not found' }); }
  });
};
