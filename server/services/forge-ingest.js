// ═══ FORGE INGEST — VPS checkpoint 2 ═══
// Receives GLB + manifest from Blender/BLEEVR, validates, stores, indexes.
// Route: POST /api/forge/upload
// Part of xibudojo.com/forge Phase F1

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SCENES_DIR = '/var/www/scenes';
const MANIFEST_FILE = path.join(SCENES_DIR, 'scenes.json');
const THUMB_DIR = path.join(SCENES_DIR, 'thumbnails');

// Ensure directories
[SCENES_DIR, THUMB_DIR].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

// Load scene index
function loadIndex() {
  try {
    if (fs.existsSync(MANIFEST_FILE)) return JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
  } catch(e) {}
  return { scenes: [], updated: null };
}

function saveIndex(idx) {
  idx.updated = new Date().toISOString();
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(idx, null, 2));
}

// Simple GLB validator — check magic bytes
function validateGLB(buffer) {
  if (buffer.length < 12) return { valid: false, error: 'File too small' };
  const magic = buffer.readUInt32BE(0);
  if (magic !== 0x676C5446) return { valid: false, error: 'Not a valid GLB (bad magic)' };
  const version = buffer.readUInt32LE(4);
  if (version !== 2) return { valid: false, error: `GLB version ${version} (expected 2)` };
  return { valid: true, version, size: buffer.length };
}

// Extract basic stats from GLB JSON chunk
function extractGLBStats(buffer) {
  try {
    const jsonChunkLength = buffer.readUInt32LE(12);
    const jsonData = buffer.slice(20, 20 + jsonChunkLength);
    const gltf = JSON.parse(jsonData.toString('utf8'));
    return {
      meshes: (gltf.meshes || []).length,
      materials: (gltf.materials || []).length,
      nodes: (gltf.nodes || []).length,
      textures: (gltf.textures || []).length,
      animations: (gltf.animations || []).length,
    };
  } catch(e) {
    return { meshes: 0, materials: 0, nodes: 0, textures: 0, animations: 0 };
  }
}

// ═══ REGISTER ROUTES ═══
module.exports = function(app) {
  // Create multer instance internally
  const multer = require('multer');
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
  });

  // Health check
  app.get('/api/forge/health', (req, res) => {
    const idx = loadIndex();
    res.json({
      status: 'online',
      scenes: idx.scenes.length,
      storage: SCENES_DIR,
      updated: idx.updated,
    });
  });

  // List all scenes
  app.get('/api/forge/scenes', (req, res) => {
    const idx = loadIndex();
    res.json(idx);
  });

  // Get single scene
  app.get('/api/forge/scene/:id', (req, res) => {
    const idx = loadIndex();
    const scene = idx.scenes.find(s => s.id === req.params.id);
    if (!scene) return res.status(404).json({ error: 'Scene not found' });
    res.json(scene);
  });

  // Upload — the main checkpoint
  app.post('/api/forge/upload', upload.fields([
    { name: 'glb', maxCount: 1 },
    { name: 'manifest', maxCount: 1 },
  ]), (req, res) => {
    const sceneId = req.headers['x-forge-scene-id'] || crypto.randomBytes(4).toString('hex');
    const sceneName = req.headers['x-forge-scene-name'] || 'untitled';
    const glbFile = req.files?.glb?.[0];
    const manifestFile = req.files?.manifest?.[0];

    if (!glbFile) return res.status(400).json({ error: 'No GLB file uploaded', checkpoint: 'rejected' });

    // Validate GLB
    const validation = validateGLB(glbFile.buffer);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error, checkpoint: 'invalid_glb' });
    }

    // Create scene directory
    const sceneDir = path.join(SCENES_DIR, sceneId);
    if (!fs.existsSync(sceneDir)) fs.mkdirSync(sceneDir, { recursive: true });

    // Save GLB
    const glbPath = path.join(sceneDir, 'scene.glb');
    fs.writeFileSync(glbPath, glbFile.buffer);

    // Save manifest
    let manifest = {};
    if (manifestFile) {
      try {
        manifest = JSON.parse(manifestFile.buffer.toString('utf8'));
        fs.writeFileSync(path.join(sceneDir, 'manifest.json'), manifestFile.buffer);
      } catch(e) {
        manifest = { error: 'Invalid manifest JSON' };
      }
    }

    // Extract stats
    const glbStats = extractGLBStats(glbFile.buffer);

    // Build scene record
    const scene = {
      id: sceneId,
      name: manifest.name || sceneName,
      uploaded: new Date().toISOString(),
      size: glbFile.size,
      stats: {
        ...glbStats,
        ...(manifest.stats || {}),
      },
      materials: manifest.materials || [],
      glb_url: `/scenes/${sceneId}/scene.glb`,
      forge_url: `/forge/?scene=${sceneId}`,
      gallery_url: `/blenderz/gallery/`,
    };

    // Update index
    const idx = loadIndex();
    const existing = idx.scenes.findIndex(s => s.id === sceneId);
    if (existing >= 0) idx.scenes[existing] = scene;
    else idx.scenes.push(scene);
    saveIndex(idx);

    console.log(`[Forge] Ingested scene "${scene.name}" (${sceneId}) — ${(glbFile.size / 1024 / 1024).toFixed(1)}MB`);

    res.json({
      success: true,
      checkpoint: 'vps_ingested',
      scene: scene,
      next: {
        gallery: 'https://xibudojo.com/blenderz/gallery/',
        forge: `https://xibudojo.com/forge/?scene=${sceneId}`,
      },
    });
  });

  // Serve scene GLB files
  app.get('/scenes/:id/scene.glb', (req, res) => {
    const glbPath = path.join(SCENES_DIR, req.params.id, 'scene.glb');
    if (!fs.existsSync(glbPath)) return res.status(404).json({ error: 'Scene not found' });
    res.setHeader('Content-Type', 'model/gltf-binary');
    res.setHeader('Access-Control-Allow-Origin', '*');
    fs.createReadStream(glbPath).pipe(res);
  });

  // Save scene state (from forge editor)
  app.post('/api/forge/scene/:id/save', (req, res) => {
    const sceneDir = path.join(SCENES_DIR, req.params.id);
    if (!fs.existsSync(sceneDir)) return res.status(404).json({ error: 'Scene not found' });
    const statePath = path.join(sceneDir, 'state.json');
    fs.writeFileSync(statePath, JSON.stringify(req.body, null, 2));
    // Update index
    const idx = loadIndex();
    const scene = idx.scenes.find(s => s.id === req.params.id);
    if (scene) {
      scene.saved = new Date().toISOString();
      scene.objects = (req.body.objects || []).length;
      saveIndex(idx);
    }
    console.log(`[Forge] Saved scene state: ${req.params.id}`);
    res.json({ success: true, saved: new Date().toISOString() });
  });

  // Publish/unpublish scene
  app.post('/api/forge/scene/:id/publish', (req, res) => {
    const idx = loadIndex();
    let scene = idx.scenes.find(s => s.id === req.params.id);
    // If not in index, check if directory exists
    if (!scene) {
      const sceneDir = path.join(SCENES_DIR, req.params.id);
      if (fs.existsSync(sceneDir)) {
        scene = { id: req.params.id, name: req.params.id, uploaded: new Date().toISOString() };
        idx.scenes.push(scene);
      } else {
        return res.status(404).json({ error: 'Scene not found' });
      }
    }
    scene.published = req.body.published !== false;
    saveIndex(idx);
    console.log(`[Forge] Scene ${req.params.id} ${scene.published ? 'published' : 'unpublished'}`);
    res.json({ success: true, published: scene.published });
  });

  // Export USDZ (redirect to Apple's converter note)
  app.get('/api/forge/scene/:id/export/usdz', (req, res) => {
    res.json({
      message: 'USDZ export via glTF→USDZ conversion',
      glb_url: `/scenes/${req.params.id}/scene.glb`,
      tip: 'Use Reality Converter (macOS) or usdzconvert to convert GLB to USDZ',
    });
  });

  console.log('[Forge] Ingest service registered — POST /api/forge/upload');
};
