// ═══ FORGE GALLERY — scene metadata, duplicate, folders (DreamBall board) ═══
// Additive service for the Blenderz Gallery upgrades. Delete + thumbnail already
// live in forge-ingest.js; this adds:
//   POST /api/forge/scene/:id/meta       — {name?,description?,loading_words?,folder?,color?,cover?(dataURL)}
//   POST /api/forge/scene/:id/duplicate  — copy dir + record under a fresh id
//   GET  /api/forge/folders              — list folders
//   POST /api/forge/folders              — {action:'create'|'rename'|'delete'|'color', id?, name?, color?}
// Folders live in scenes.json as `folders:[{id,name,color}]`; a scene's folder is
// `scene.folder` (folder id or null). All writes go through the same scenes.json
// the gallery + forge-ingest read, so everything stays consistent.

const fs = require('fs');
const path = require('path');

const SCENES_DIR = '/var/www/scenes';
const INDEX_FILE = path.join(SCENES_DIR, 'scenes.json');
const THUMB_DIR = path.join(SCENES_DIR, 'thumbnails');

function loadIndex() {
  try { if (fs.existsSync(INDEX_FILE)) return JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8')); } catch (_) {}
  return { scenes: [] };
}
function saveIndex(idx) { idx.updated = new Date().toISOString(); fs.writeFileSync(INDEX_FILE, JSON.stringify(idx, null, 2)); }
function safeId(id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : null; }
function clean(s, n) { return String(s == null ? '' : s).slice(0, n); }

module.exports = function (app) {
  // ── update scene metadata (rename / description / loading words / folder / cover) ──
  app.post('/api/forge/scene/:id/meta', (req, res) => {
    const id = safeId(req.params.id); if (!id) return res.status(400).json({ error: 'bad id' });
    const idx = loadIndex();
    const s = idx.scenes.find((x) => x.id === id);
    if (!s) return res.status(404).json({ error: 'scene not found' });
    const b = req.body || {};
    if (b.name != null) s.name = clean(b.name, 100);
    if (b.description != null) s.description = clean(b.description, 2000);
    if (b.loading_words != null) s.loading_words = clean(b.loading_words, 240);
    if (b.color != null) s.color = clean(b.color, 24);
    if ('folder' in b) s.folder = b.folder ? clean(b.folder, 40) : null;
    if (b.fx && typeof b.fx === 'object') s.fx = b.fx;  // saved camera-FX look
    // optional inline cover art (dataURL) -> thumbnail
    if (typeof b.cover === 'string' && b.cover.startsWith('data:image/')) {
      try {
        if (!fs.existsSync(THUMB_DIR)) fs.mkdirSync(THUMB_DIR, { recursive: true });
        const m = b.cover.match(/^data:image\/(\w+);base64,(.+)$/);
        if (m) {
          const ext = m[1] === 'png' ? 'png' : 'jpg';
          const buf = Buffer.from(m[2], 'base64');
          if (buf.length <= 8 * 1024 * 1024) {
            const file = path.join(THUMB_DIR, id + '.' + ext);
            fs.writeFileSync(file, buf);
            s.thumbnail = '/scenes/thumbnails/' + id + '.' + ext + '?t=' + Date.now();
          }
        }
      } catch (_) {}
    }
    s.updated = new Date().toISOString();
    saveIndex(idx);
    res.json({ success: true, scene: s });
  });

  // ── duplicate a scene (files + record) ──
  app.post('/api/forge/scene/:id/duplicate', (req, res) => {
    const id = safeId(req.params.id); if (!id) return res.status(400).json({ error: 'bad id' });
    const idx = loadIndex();
    const src = idx.scenes.find((x) => x.id === id);
    if (!src) return res.status(404).json({ error: 'scene not found' });
    // fresh short id (avoid Date.now/Math.random collisions with a counter suffix)
    const newId = (id.slice(0, 6) + '-' + (idx.scenes.length + 1).toString(36) + '-copy').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
    try {
      const srcDir = path.join(SCENES_DIR, id), dstDir = path.join(SCENES_DIR, newId);
      if (fs.existsSync(srcDir)) fs.cpSync(srcDir, dstDir, { recursive: true });
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = newId;
      copy.name = (src.name || 'scene') + ' (copy)';
      copy.uploaded = new Date().toISOString();
      copy.updated = copy.uploaded;
      copy.dreamball_id = null; copy.dreamball_composition = null;  // a copy is a new sovereign object → mint fresh
      copy.glb_url = '/scenes/' + newId + '/scene.glb';
      copy.forge_url = '/forge/?scene=' + newId;
      copy.container_url = src.container_url ? '/scenes/' + newId + '/scene.forge' : null;
      copy.thumbnail = null;
      idx.scenes.push(copy);
      saveIndex(idx);
      res.json({ success: true, id: newId, scene: copy });
    } catch (e) {
      res.status(500).json({ error: 'duplicate failed: ' + e.message });
    }
  });

  // ── folders ──
  app.get('/api/forge/folders', (req, res) => {
    const idx = loadIndex();
    res.json({ folders: idx.folders || [] });
  });
  app.post('/api/forge/folders', (req, res) => {
    const idx = loadIndex();
    idx.folders = idx.folders || [];
    const b = req.body || {};
    const action = b.action || 'create';
    if (action === 'create') {
      const fid = 'f' + (idx.folders.length + 1) + '-' + clean(b.name, 20).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const folder = { id: fid.slice(0, 40), name: clean(b.name, 40) || 'Folder', color: clean(b.color, 24) || '#7170ff', created: new Date().toISOString() };
      idx.folders.push(folder); saveIndex(idx);
      return res.json({ success: true, folder });
    }
    const f = idx.folders.find((x) => x.id === b.id);
    if (!f) return res.status(404).json({ error: 'folder not found' });
    if (action === 'rename') f.name = clean(b.name, 40) || f.name;
    else if (action === 'color') f.color = clean(b.color, 24) || f.color;
    else if (action === 'delete') {
      idx.folders = idx.folders.filter((x) => x.id !== b.id);
      (idx.scenes || []).forEach((s) => { if (s.folder === b.id) s.folder = null; }); // orphan scenes back to root
    }
    saveIndex(idx);
    res.json({ success: true, folders: idx.folders });
  });

  console.log('[forge-gallery] ready — scene meta/duplicate + folders (Blenderz gallery board)');
};
