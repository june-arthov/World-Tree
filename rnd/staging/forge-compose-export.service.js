// forge-compose-export.service.js — STAGED (do not `require` until master promotes)
//
// The server half of x10 #5 (Dreamball Composer) + #10 (Round-Trip Export).
// Client side is shipped (public/dreamfield1/field-compose.js) and POSTs to these
// two endpoints. This file is self-contained and additive: it mirrors the existing
// server/services/dreamball.js helpers (same DATA_DIR/dreamballs/ index format) so a
// field-composed dreamball flows through the SAME grant → to-forge → complete locks.
//
// PROMOTE (two steps, then `safe-restart.sh`):
//   1. copy this file to  server/services/forge-compose-export.js
//   2. in server/index.js, next to the other service requires, add:
//        require('./services/forge-compose-export')(app, DATA_DIR);
//
// Endpoints:
//   POST /api/dreamball/from-field      {name?, assets:[{name,pos[3],quat[4],scale[3],sizeM?}]}
//   POST /api/forge/export-composition  {scene_name?, assets:[...]}   → forge manifest file
//
// Contract + rationale: rnd/FORGE-COMPOSE-EXPORT-PROPOSAL.md

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

module.exports = function (app, DATA_DIR) {
  const DREAMBALL_DIR = path.join(DATA_DIR, 'dreamballs');
  const DREAMBALL_INDEX = path.join(DREAMBALL_DIR, 'index.json');
  const FORGE_MANIFEST_DIR = '/var/www/scenes';   // same dir to-forge writes its manifest

  if (!fs.existsSync(DREAMBALL_DIR)) fs.mkdirSync(DREAMBALL_DIR, { recursive: true });

  function safeId(id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : null; }
  function loadIndex() { try { return JSON.parse(fs.readFileSync(DREAMBALL_INDEX, 'utf8')); } catch (e) { return { dreamballs: [], updated: null }; } }
  function saveIndex(idx) { idx.updated = new Date().toISOString(); fs.writeFileSync(DREAMBALL_INDEX, JSON.stringify(idx, null, 2)); }

  // shared validator — one contract for both endpoints, exactly as the client sends it
  function validateAssets(assets) {
    if (!Array.isArray(assets) || !assets.length || assets.length > 50) return { error: 'assets must be a non-empty array of ≤ 50 objects' };
    for (let i = 0; i < assets.length; i++) {
      const a = assets[i];
      const num = v => typeof v === 'number' && isFinite(v);
      if (!a || typeof a.name !== 'string') return { error: `asset ${i}: name required` };
      if (!Array.isArray(a.pos) || a.pos.length !== 3 || !a.pos.every(num)) return { error: `asset ${i}: pos must be [x,y,z]` };
      if (!Array.isArray(a.quat) || a.quat.length !== 4 || !a.quat.every(num)) return { error: `asset ${i}: quat must be [x,y,z,w]` };
      if (!Array.isArray(a.scale) || a.scale.length !== 3 || !a.scale.every(num)) return { error: `asset ${i}: scale must be [x,y,z]` };
    }
    return { ok: true };
  }

  // ── #5 mint from field ──────────────────────────────────────────────────────
  app.post('/api/dreamball/from-field', (req, res) => {
    const b = req.body || {};
    const v = validateAssets(b.assets);
    if (v.error) return res.status(400).json({ error: v.error });

    const dreamball = {
      id: 'dreamball-' + crypto.randomBytes(4).toString('hex'),
      wish_id: null,                                   // composed in the field, not from a wish
      name: (typeof b.name === 'string' && b.name.trim()) || 'field composition',
      author: 'dreamer',
      intent: 'composed in the field from ' + b.assets.length + ' placed asset(s)',
      heat: 0,
      status: 'formed',
      shape: { format: 'composition', assets: b.assets },
      constraint: { max_size_mb: 50, publish_realm: 'dreamfield' },
      created: new Date().toISOString(),
      granted_by: null, granted_at: null, seal: null,
      scene_id: null, forge_url: null
    };

    const file = path.join(DREAMBALL_DIR, `${dreamball.id}.json`);
    fs.writeFileSync(file, JSON.stringify(dreamball, null, 2));
    const idx = loadIndex();
    idx.dreamballs.push({ id: dreamball.id, wish_id: null, name: dreamball.name, status: 'formed', created: dreamball.created });
    saveIndex(idx);

    console.log(`[Compose] Field-composed dreamball ${dreamball.id} (${dreamball.shape.assets.length} assets)`);
    res.json({ success: true, dreamball, message: 'The dreamball has formed from the field. It awaits the seal.' });
  });

  // ── #10 export to forge ─────────────────────────────────────────────────────
  app.post('/api/forge/export-composition', (req, res) => {
    const b = req.body || {};
    const v = validateAssets(b.assets);
    if (v.error) return res.status(400).json({ error: v.error });

    const id = 'comp-' + crypto.randomBytes(4).toString('hex');
    const manifest = {
      manifest_version: '2.0',
      scene_name: (typeof b.scene_name === 'string' && b.scene_name.trim()) || ('field-export-' + id),
      source: 'dreamfield',
      assets: b.assets,
      created: new Date().toISOString()
    };

    const manifestPath = path.join(FORGE_MANIFEST_DIR, `${id}_forge_manifest.json`);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    console.log(`[Compose] Field export ${id} → ${manifestPath}`);
    res.json({ success: true, scene_id: id, manifest_path: manifestPath, next: { editor: '/forge/?composition=' + id } });
  });

  console.log('[Compose] forge-compose-export STAGED service registered (from-field mint + forge export)');
};
