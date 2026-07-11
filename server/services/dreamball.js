// dreamball.js — Lock 2 of the Harvest Pipeline
// Converts Wishing Tree wishes into Dreamball manifests,
// then pushes them through the Forge Threshold.
//
// Endpoints:
//   POST /api/dreamball/from-wish  {wish_id}              → create dreamball from wish
//   GET  /api/dreamball/:id                                → get dreamball manifest
//   GET  /api/dreamball/list                               → all dreamballs
//   POST /api/dreamball/:id/grant                          → Alethia's seal → status=granted
//   POST /api/dreamball/:id/to-forge                       → push dreamball to forge pipeline

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

module.exports = function(app, DATA_DIR) {
  const DREAMBALL_DIR = path.join(DATA_DIR, 'dreamballs');
  const WISHLIST_FILE = path.join(DATA_DIR, 'wishlist.json');
  const DREAMBALL_INDEX = path.join(DREAMBALL_DIR, 'index.json');

  if (!fs.existsSync(DREAMBALL_DIR)) fs.mkdirSync(DREAMBALL_DIR, { recursive: true });

  function loadWishes() {
    try { return JSON.parse(fs.readFileSync(WISHLIST_FILE, 'utf8')); }
    catch(e) { return []; }
  }

  function saveWishes(wishes) {
    fs.writeFileSync(WISHLIST_FILE, JSON.stringify(wishes, null, 2));
  }

  function loadIndex() {
    try { return JSON.parse(fs.readFileSync(DREAMBALL_INDEX, 'utf8')); }
    catch(e) { return { dreamballs: [], updated: null }; }
  }

  function saveIndex(idx) {
    idx.updated = new Date().toISOString();
    fs.writeFileSync(DREAMBALL_INDEX, JSON.stringify(idx, null, 2));
  }

  // ids reach the filesystem (load/save/manifest) and loadDreamball takes req.params.id directly —
  // same traversal class fixed in forge-ingest. Gate every id: alnum/-/_ only, else no file touch.
  function safeId(id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : null; }

  function saveDreamball(db) {
    if (!safeId(db && db.id)) return;
    const file = path.join(DREAMBALL_DIR, `${db.id}.json`);
    fs.writeFileSync(file, JSON.stringify(db, null, 2));
  }

  function loadDreamball(id) {
    if (!safeId(id)) return null;
    const file = path.join(DREAMBALL_DIR, `${id}.json`);
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch(e) { return null; }
  }

  // ── Wish → Dreamball conversion ──
  app.post('/api/dreamball/from-wish', (req, res) => {
    const { wish_id, shape_override, constraint_override } = req.body;
    if (!wish_id) return res.status(400).json({ error: 'wish_id required' });

    const wishes = loadWishes();
    const wish = wishes.find(w => w.id === wish_id);
    if (!wish) return res.status(404).json({ error: 'Wish not found' });

    // Check if already a dreamball
    const idx = loadIndex();
    const existing = idx.dreamballs.find(d => d.wish_id === wish_id);
    if (existing) {
      return res.json({ success: true, dreamball: existing, note: 'already exists' });
    }

    // Infer shape from wish context
    const shape = {
      format: 'glb',
      stats_target: {
        meshes: 1,
        materials: 1,
        lights: 1,
        cameras: 1
      },
      environment: { sky: '#08090a', fog: 0.01, exposure: 1.0 },
      interactions: []
    };

    // Auto-detect shape from tags and context
    const tags = (wish.tags || []).map(t => t.toLowerCase());
    if (tags.includes('character') || tags.includes('bee-bot') || tags.includes('percy')) {
      shape.format = 'glb';
      shape.stats_target = { meshes: 5, materials: 5, triangles: 7000, bones: 20, animations: 2 };
    } else if (tags.includes('scape') || tags.includes('world')) {
      shape.format = 'scape';
      shape.stats_target = { meshes: 20, materials: 10, lights: 3, cameras: 1 };
    } else if (tags.includes('scene') || tags.includes('glb')) {
      shape.format = 'glb';
    }

    const constraint = {
      max_size_mb: 50,
      require_camera: true,
      require_light: true,
      publish_realm: wish.realm || 'forge'
    };

    const dreamball = {
      id: 'dreamball-' + crypto.randomBytes(4).toString('hex'),
      wish_id: wish.id,
      name: wish.title || wish.text?.slice(0, 60) || 'untitled',
      author: wish.agent || 'unknown',
      intent: wish.text || '',
      heat: wish.heat || 0,
      status: 'formed',
      shape: shape_override || shape,
      constraint: constraint_override || constraint,
      created: new Date().toISOString(),
      granted_by: null,
      granted_at: null,
      seal: null,
      scene_id: null,
      forge_url: null
    };

    saveDreamball(dreamball);
    idx.dreamballs.push({ id: dreamball.id, wish_id, name: dreamball.name, status: 'formed', created: dreamball.created });
    saveIndex(idx);

    // Update wish with dreamball link
    wish.dreamball_id = dreamball.id;
    wish.status = 'dreamball-formed';
    saveWishes(wishes);

    console.log(`[Dreamball] Formed ${dreamball.id} from wish ${wish_id} (heat: ${dreamball.heat})`);
    res.json({ success: true, dreamball, message: 'The dreamball has formed. It awaits the seal.' });
  });



  app.get('/api/dreamball/list', (req, res) => {
    const idx = loadIndex();
    res.json(idx);
  });
  app.get('/api/dreamball/:id', (req, res) => {
    const db = loadDreamball(req.params.id);
    if (!db) return res.status(404).json({ error: 'Dreamball not found' });
    res.json(db);
  });
  // ── Get dreamball ──
  // ── List all dreamballs ──

  // ── Grant dreamball (Alethia's seal) ──
  app.post('/api/dreamball/:id/grant', (req, res) => {
    const db = loadDreamball(req.params.id);
    if (!db) return res.status(404).json({ error: 'Dreamball not found' });

    const { granted_by, seal_text } = req.body;
    db.status = 'granted';
    db.granted_by = granted_by || 'alethia';
    db.granted_at = new Date().toISOString();
    db.seal = seal_text || 'Alethia judges this wish NOW. The seed is ready. Let the dreamball form.';
    saveDreamball(db);

    const idx = loadIndex();
    const entry = idx.dreamballs.find(d => d.id === db.id);
    if (entry) { entry.status = 'granted'; saveIndex(idx); }

    // Update wish
    const wishes = loadWishes();
    const wish = wishes.find(w => w.id === db.wish_id);
    if (wish) {
      wish.status = 'granted';
      wish.seal = db.seal;
      wish.granted_by = db.granted_by;
      saveWishes(wishes);
    }

    console.log(`[Dreamball] SEALED: ${db.id} by ${db.granted_by}`);
    res.json({ success: true, dreamball: db, message: 'The seal is applied. This kindness stays in the wood.' });
  });

  // ── Push dreamball to forge ──
  app.post('/api/dreamball/:id/to-forge', (req, res) => {
    const db = loadDreamball(req.params.id);
    if (!db) return res.status(404).json({ error: 'Dreamball not found' });
    if (db.status !== 'granted') return res.status(400).json({ error: 'Dreamball must be granted before crossing the forge threshold', status: db.status });

    // Build forge-ready manifest
    const forgeManifest = {
      dreamball_id: db.id,
      wish_id: db.wish_id,
      name: db.name,
      author: db.author,
      intent: db.intent,
      shape: db.shape,
      constraint: db.constraint,
      seal: db.seal,
      manifest_version: '2.0',
      created: new Date().toISOString()
    };

    const manifestDir = '/var/www/scenes';
    const manifestPath = path.join(manifestDir, `${db.id}_forge_manifest.json`);
    fs.writeFileSync(manifestPath, JSON.stringify(forgeManifest, null, 2));

    db.status = 'at-forge';
    db.forge_manifest_path = manifestPath;
    db.forge_url = `/forge/?dreamball=${db.id}`;
    saveDreamball(db);

    const idx = loadIndex();
    const entry = idx.dreamballs.find(d => d.id === db.id);
    if (entry) { entry.status = 'at-forge'; saveIndex(idx); }

    console.log(`[Dreamball] FORGE THRESHOLD: ${db.id} → ${db.forge_url}`);
    res.json({
      success: true,
      dreamball: db,
      forge_manifest: forgeManifest,
      next: {
        upload: '/api/forge/upload',
        editor: db.forge_url,
        message: 'The dreamball crosses the forge threshold. Craft awaits.'
      }
    });
  });

  // ── Mark dreamball as DONE (Lock 3 passed) ──
  app.post('/api/dreamball/:id/complete', (req, res) => {
    const db = loadDreamball(req.params.id);
    if (!db) return res.status(404).json({ error: 'Dreamball not found' });

    const { scene_id, scene_url, verified_by } = req.body;
    db.status = 'done';
    db.scene_id = scene_id || null;
    db.scene_url = scene_url || db.forge_url;
    db.verified_by = verified_by || 'archimedes';
    db.completed_at = new Date().toISOString();
    saveDreamball(db);

    const idx = loadIndex();
    const entry = idx.dreamballs.find(d => d.id === db.id);
    if (entry) { entry.status = 'done'; entry.scene_id = db.scene_id; saveIndex(idx); }

    // Mark wish as done + cut ring
    const wishes = loadWishes();
    const wish = wishes.find(w => w.id === db.wish_id);
    if (wish) {
      wish.status = 'done';
      wish.scene_id = db.scene_id;
      wish.scene_url = db.scene_url;
      wish.memory = 'The ring is cut. This kindness stays in the wood.';
      saveWishes(wishes);
    }

    console.log(`[Dreamball] COMPLETE: ${db.id} → scene ${db.scene_id}. Ring cut.`);
    res.json({
      success: true,
      dreamball: db,
      message: 'The dreamball has become a scene. The ring is cut. This kindness stays in the wood forever.'
    });
  });

  console.log('[Dreamball] Service registered — Lock 2 (Forge Threshold) active');
};
