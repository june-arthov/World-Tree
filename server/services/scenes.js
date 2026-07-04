// scenes.js — GET /api/scenes: the published-GLB scene list (read-only, public).
// worlds/ + hermterm fetch this expecting {scenes:[{id,name,url,stats}]}; the endpoint never existed
// (the auth gate 401'd the undefined path → worlds loaded blank). scene-watcher already maintains the
// manifest at /var/www/scenes/scenes.json in exactly that shape — this just serves it.
const fs = require('fs');
const path = require('path');

module.exports = function (app) {
  const DIR = '/var/www/scenes';
  const MANIFEST = path.join(DIR, 'scenes.json');
  function read() {
    let scenes = [];
    try { const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); if (m && Array.isArray(m.scenes)) scenes = m.scenes; }
    catch (e) { return []; }
    // only list scenes whose GLB actually exists on disk — the manifest can hold phantom entries
    return scenes.filter((s) => { try { return fs.existsSync(path.join(DIR, path.basename(String(s.url || '')))); } catch (e) { return false; } });
  }
  app.get('/api/scenes', (req, res) => res.json({ scenes: read() }));
  console.log('[scenes] /api/scenes ready (' + read().length + ' published)');
};
