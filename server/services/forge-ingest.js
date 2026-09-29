// ═══ FORGE INGEST v2.0 — Unified Upload + Versioning + Feedback ═══
// Single upload handler for ALL formats. Versioned storage. WS events.
// Route: POST /api/forge/upload
// Part of dreamballz.com/forge — Phase F2 Consolidated

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SCENES_DIR = '/var/www/scenes';
const MANIFEST_FILE = path.join(SCENES_DIR, 'scenes.json');
const THUMB_DIR = path.join(SCENES_DIR, 'thumbnails');

// Bridge auth (plan 42/A1): the shared secret the BLEEVR desktop addon must present. Read from
// env BLEEVR_TOKEN, else /root/blenderz/.bleevr-token (the relay's own file). Unset = OPEN — the
// legacy tokenless addon keeps uploading until MERLIN_OS wires the header (enforced only when set).
const BLEEVR_TOKEN = process.env.BLEEVR_TOKEN || (() => { try { return fs.readFileSync('/root/blenderz/.bleevr-token', 'utf8').trim(); } catch (e) { return ''; } })();

// A scene id ever becomes part of a filesystem path (upload dir, delete, save,
// publish, thumbnail, verify...) — from a header OR a URL param. Express's
// :id matches a bare ".." (no slash inside it), and path.join happily walks
// out of SCENES_DIR on it. Every id must pass through here before touching fs.
function safeId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : null;
}

// Supported formats
const FORMATS = {
  glb:  { mime: 'model/gltf-binary',    ext: '.glb',  magic: 0x676C5446 },
  gltf: { mime: 'model/gltf+json',      ext: '.gltf', magic: null },
  fbx:  { mime: 'application/octet-stream', ext: '.fbx',  magic: null },
  obj:  { mime: 'text/plain',           ext: '.obj',  magic: null },
  usd:  { mime: 'application/octet-stream', ext: '.usd',  magic: null },
  usdz: { mime: 'application/octet-stream', ext: '.usdz', magic: null },
  stl:  { mime: 'application/octet-stream', ext: '.stl',  magic: null },
  ply:  { mime: 'application/octet-stream', ext: '.ply',  magic: null },
  abc:  { mime: 'application/octet-stream', ext: '.abc',  magic: null },
  scape:{ mime: 'application/zip',       ext: '.zip',  magic: [0x504B0304, 0x504B0506, 0x504B0708] },
  forge:{ mime: 'application/zip',       ext: '.forge', magic: [0x504B0304, 0x504B0506, 0x504B0708] },
};

// Ensure directories
[SCENES_DIR, THUMB_DIR].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

// ═══ Index Management ═══
function loadIndex() {
  try {
    if (fs.existsSync(MANIFEST_FILE)) return JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
  } catch(e) {}
  return { scenes: [], updated: null, forge_version: '2.0' };
}

function saveIndex(idx) {
  idx.updated = new Date().toISOString();
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(idx, null, 2));
}

// ═══ DreamBall auto-mint (Dreamball integration, 2026-07-11) ═══
// Every uploaded scene becomes a signed DreamBall: its scene.glb is the
// `look` aspect. Runs the local mint helper (tools/mint-scene.mjs) which
// hashes the glb + POSTs to jelly-server (:9808), then writes the resulting
// fingerprint back into the scene index as `dreamball_id`.
//
// FULLY GUARDED + NON-BLOCKING: this is fire-and-forget after the upload
// response is already sent. If jelly-server is down, the helper errors, or
// anything throws, the upload is completely unaffected — a DreamBall just
// isn't minted for that scene (it can be minted later). Never let minting
// break ingest.
const { spawn } = require('child_process');

// Auto-optimize: Draco geometry + WebP textures for the runtime glb (incl. .forge inner glb)
function optimizeGlbBuffer(buf, sceneName) {
  try {
    if (!buf || buf.length < 12 || buf.slice(0, 4).toString('ascii') !== 'glTF') return buf;
    const { execSync } = require('child_process');
    const os = require('os');
    const base = path.join(os.tmpdir(), 'opt-' + Date.now() + '-' + Math.random().toString(36).slice(2));
    const tmpIn = base + '.glb', tmpTan = base + '.tan.glb', tmpOut = base + '.out.glb';
    try {
      fs.writeFileSync(tmpIn, buf);
      // MikkTSpace tangents FIRST — normal maps without TANGENT attrs render
      // faceted in three.js (per-triangle derivative tangents). Non-fatal.
      let optIn = tmpIn;
      try {
        execSync('gltf-transform tangents ' + JSON.stringify(tmpIn) + ' ' + JSON.stringify(tmpTan), { timeout: 120000, stdio: 'ignore' });
        if (fs.existsSync(tmpTan)) optIn = tmpTan;
      } catch (e) { /* keep original */ }
      execSync('gltf-transform optimize ' + JSON.stringify(optIn) + ' ' + JSON.stringify(tmpOut) + ' --compress meshopt --texture-compress webp --simplify false', { timeout: 120000, stdio: 'ignore' });
      if (fs.existsSync(tmpOut)) {
        const out = fs.readFileSync(tmpOut);
        // Allow modest growth (tangents add data but fix faceted normal maps)
        if (out.length > 12 && out.slice(0, 4).toString('ascii') === 'glTF' && out.length < buf.length * 1.5) {
          console.log('[Optimize] ' + (sceneName || 'scene') + ': ' + (buf.length/1048576).toFixed(1) + 'MB -> ' + (out.length/1048576).toFixed(1) + 'MB (tangents+meshopt+webp)');
          return out;
        }
      }
    } finally {
      try { fs.unlinkSync(tmpIn); } catch (e) {}
      try { fs.unlinkSync(tmpTan); } catch (e) {}
      try { fs.unlinkSync(tmpOut); } catch (e) {}
    }
  } catch (e) {
    console.warn('[Optimize] skipped ' + (sceneName || '') + ': ' + String(e).slice(0, 120));
  }
  return buf;
}

const DREAMBALL_DIR = '/root/Dreamball';
const BUN_BIN = '/root/.bun/bin/bun';
function mintSceneDreamball(sceneId, name, background) {
  try {
    const glbPath = path.join(SCENES_DIR, sceneId, 'scene.glb');
    if (!fs.existsSync(glbPath)) return;              // only scenes with a glb look
    if (!fs.existsSync(BUN_BIN)) return;              // no runtime -> skip silently
    const args = ['run', 'tools/mint-scene.mjs', glbPath,
                  '--name', String(name || sceneId).slice(0, 80),
                  '--type', 'relic',
                  '--url', `https://dreamballz.com/scenes/${sceneId}/scene.glb`];
    if (background) args.push('--background', String(background).slice(0, 80));
    const child = spawn(BUN_BIN, args, {
      cwd: DREAMBALL_DIR,
      env: { ...process.env, JELLY_EMBED_MOCK: '1', PATH: `/root/.bun/bin:${process.env.PATH || ''}` },
      timeout: 30000,
    });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', () => {});
    child.on('error', () => {});
    child.on('close', (code) => {
      if (code !== 0) return;
      try {
        const fp = JSON.parse(out).fingerprint;
        if (!fp) return;
        const idx = loadIndex();
        const s = idx.scenes.find(x => x.id === sceneId);
        if (s && !s.dreamball_id) {
          s.dreamball_id = fp;
          saveIndex(idx);
          console.log(`[Forge] DreamBall minted for ${sceneId}: ${fp}`);
        }
      } catch (_) { /* mint hint parse failed — ignore */ }
    });
  } catch (_) { /* never break ingest */ }
}

// ═══ Validation ═══
function validateGLB(buffer) {
  if (buffer.length < 12) return { valid: false, error: 'File too small' };
  const magic = buffer.readUInt32BE(0);
  if (magic !== 0x676C5446) return { valid: false, error: 'Not a valid GLB (bad magic)' };
  const version = buffer.readUInt32LE(4);
  if (version !== 2) return { valid: false, error: `GLB version ${version} (expected 2)` };
  return { valid: true, version, size: buffer.length };
}

function detectFormat(filename, buffer) {
  const ext = path.extname(filename).toLowerCase().replace('.', '');
  if (FORMATS[ext]) return ext;

  // Magic byte detection
  if (buffer && buffer.length >= 4) {
    const magic32 = buffer.readUInt32BE(0);
    if (magic32 === 0x676C5446) return 'glb';
    if (magic32 === 0x504B0304) return 'scape';
  }
  return ext || 'unknown';
}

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
      cameras: (gltf.cameras || []).length || (gltf.nodes || []).filter(n => n.camera).length,
      lights: (gltf.extensions?.KHR_lights_punctual?.lights || []).length,
    };
  } catch(e) {
    return { meshes: 0, materials: 0, nodes: 0, textures: 0, animations: 0, cameras: 0, lights: 0 };
  }
}

// ═══ Version Management ═══
function getNextVersion(sceneDir) {
  if (!fs.existsSync(sceneDir)) return 1;
  const versions = fs.readdirSync(sceneDir)
    .filter(d => d.startsWith('v') && fs.statSync(path.join(sceneDir, d)).isDirectory())
    .map(d => parseInt(d.slice(1)))
    .filter(n => !isNaN(n));
  return versions.length > 0 ? Math.max(...versions) + 1 : 1;
}

// ═══ WebSocket Broadcast ═══
function broadcastEvent(app, event, data) {
  try {
    const io = app.get('io');
    if (io) {
      io.emit(event, { ...data, timestamp: new Date().toISOString() });
      console.log(`[Forge:WS] ${event} → ${JSON.stringify(data).slice(0, 120)}`);
    }
  } catch(e) {
    // WS not available — silent (BLEEVR polls as fallback)
  }
}

// ═══ REGISTER ROUTES ═══
module.exports = function(app) {
  const multer = require('multer');
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 200 * 1024 * 1024 }, // 200MB
  });

  // ── Health ──
  app.get('/api/forge/health', (req, res) => {
    const idx = loadIndex();
    res.json({
      status: 'online',
      version: '2.0',
      scenes: idx.scenes.length,
      published: idx.scenes.filter(s => s.published !== false).length,
      storage: SCENES_DIR,
      updated: idx.updated,
      formats: Object.keys(FORMATS),
    });
  });

  // ── Structure sidecar (BLEEVR structure.json) ──
  // The .forge container carries structure.json (parenting_order, material_slots, shape_keys,
  // vertex_groups); ingest mirrors it to /scenes/:id/structure.json. This is the clean JSON-API
  // read for scouts/field/Forge — the same data, without guessing the flat-file path.
  app.get('/api/forge/:id/structure', (req, res) => {
    const id = safeId(req.params.id);
    if (!id) return res.status(400).json({ error: 'bad scene id' });
    try {
      const st = JSON.parse(fs.readFileSync(path.join(SCENES_DIR, id, 'structure.json'), 'utf8'));
      res.json({ ok: true, scene: id, structure: st });
    } catch (e) {
      res.status(404).json({ ok: false, error: 'no structure.json sidecar for this scene' });
    }
  });

  // ── List scenes ──
  app.get('/api/forge/scenes', (req, res) => {
    const idx = loadIndex();
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const sort = req.query.sort || 'uploaded';
    const format = req.query.format;
    const published = req.query.published;

    let scenes = [...(idx.scenes || [])];

    if (format) scenes = scenes.filter(s => s.format === format);
    if (published === 'true') scenes = scenes.filter(s => s.published !== false);
    if (published === 'false') scenes = scenes.filter(s => s.published === false);

    scenes.sort((a, b) => {
      if (sort === 'name') return (a.name || '').localeCompare(b.name || '');
      if (sort === 'size') return (b.size || 0) - (a.size || 0);
      // default: uploaded date
      return new Date(b.uploaded || 0) - new Date(a.uploaded || 0);
    });

    const total = scenes.length;
    scenes = scenes.slice(offset, offset + limit);

    res.json({ scenes, total, limit, offset, sort });
  });

  // ── Get single scene ──
  app.get('/api/forge/scene/:id', (req, res) => {
    const idx = loadIndex();
    const scene = idx.scenes.find(s => s.id === req.params.id);
    if (!scene) return res.status(404).json({ error: 'Scene not found' });
    res.json(scene);
  });

  // ═══ DreamBall read surface (Duke's .jelly protocol) ═══
  // The auto-mint above stamps each scene with a `dreamball_id` (a signed ball's fingerprint on
  // the local jelly-server :9808). These routes SURFACE those balls from the dashboard so the
  // sovereign side never has to expose :9808: the catalogue of minted balls, and one ball fetched
  // back with its signed identity/type/signatures. The fingerprint comes from OUR index (trusted),
  // never from user input, so nothing user-controlled reaches jelly-server.
  const JELLY = process.env.JELLY_URL || 'http://localhost:9808';
  app.get('/api/forge/dreamballs', (req, res) => {
    const idx = loadIndex();
    const balls = (idx.scenes || []).filter(s => s.dreamball_id)
      .map(s => ({ scene_id: s.id, name: s.name, dreamball_id: s.dreamball_id, glb_url: s.glb_url,
                   thumbnail: s.thumbnail || null, uploaded: s.uploaded, author: s.author || null }));
    res.json({ balls, count: balls.length });
  });
  app.get('/api/forge/dreamball/:id', async (req, res) => {
    if (!safeId(req.params.id)) return res.status(400).json({ error: 'invalid scene id' });
    const idx = loadIndex();
    const scene = idx.scenes.find(s => s.id === req.params.id);
    if (!scene) return res.status(404).json({ error: 'Scene not found' });
    if (!scene.dreamball_id) return res.status(404).json({ error: 'no DreamBall minted for this scene yet', scene_id: scene.id });
    // /^[1-9A-HJ-NP-Za-km-z]+$/ = base58 alphabet — our own fingerprints already match; this is a
    // belt-and-braces guard so a corrupted index can never inject a path into the jelly-server URL.
    if (!/^[1-9A-HJ-NP-Za-km-z]{20,64}$/.test(scene.dreamball_id)) return res.status(500).json({ error: 'malformed dreamball_id' });
    try {
      const r = await fetch(`${JELLY}/dreamballs/${scene.dreamball_id}`, { signal: AbortSignal.timeout(4000) });
      if (!r.ok) return res.status(502).json({ error: `jelly-server ${r.status}`, dreamball_id: scene.dreamball_id });
      const ball = await r.json();
      res.json({ scene_id: scene.id, dreamball_id: scene.dreamball_id,
                 ball, signed: Array.isArray(ball.signatures) && ball.signatures.length > 0 });
    } catch (e) {
      res.status(502).json({ error: 'jelly-server unreachable', dreamball_id: scene.dreamball_id });
    }
  });
  // manually mint a ball for a scene that doesn't have one yet ("can be minted later").
  app.post('/api/forge/dreamball/:id/mint', (req, res) => {
    if (!safeId(req.params.id)) return res.status(400).json({ error: 'invalid scene id' });
    const idx = loadIndex();
    const scene = idx.scenes.find(s => s.id === req.params.id);
    if (!scene) return res.status(404).json({ error: 'Scene not found' });
    if (scene.dreamball_id) return res.json({ already: true, dreamball_id: scene.dreamball_id });
    mintSceneDreamball(scene.id, scene.name, null);
    res.json({ minting: true, scene_id: scene.id, note: 'mint queued — poll GET /api/forge/dreamball/' + scene.id });
  });

  // Every route below this point builds a filesystem path from an id — gate them all.
  // (GET /api/forge/scene/:id above is array-lookup only, no fs path, already registered — unaffected.)
  // Explicit paths (not relying on app.use prefix semantics) so every fs-touching route is covered.
  app.use(['/api/forge/scene/:id', '/api/forge/scene/:id/save', '/api/forge/scene/:id/publish',
           '/api/forge/scene/:id/thumbnail', '/api/forge/upload/:id/status',
           '/api/forge/verify/:id', '/api/forge/convert/:id'],
    (req, res, next) => {
      if (!safeId(req.params.id)) return res.status(400).json({ error: 'invalid scene id' });
      next();
    });

  // ═══ UNIFIED UPLOAD — The Main Event ═══
  app.post('/api/forge/upload', upload.fields([
    { name: 'glb', maxCount: 1 },
    { name: 'file', maxCount: 1 },
    { name: 'scene', maxCount: 1 },
    { name: 'manifest', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]), (req, res) => {
    const sceneFile = req.files?.glb?.[0] || req.files?.file?.[0] || req.files?.scene?.[0];
    const manifestFile = req.files?.manifest?.[0];
    const thumbFile = req.files?.thumbnail?.[0];

    if (!sceneFile) {
      return res.status(400).json({
        error: 'No file uploaded',
        hint: 'Send as multipart field "file", "glb", or "scene"',
        checkpoint: 'rejected'
      });
    }

    const sceneId = safeId(req.headers['x-forge-scene-id']) || crypto.randomBytes(4).toString('hex');
    if (req.headers['x-forge-scene-id'] && !safeId(req.headers['x-forge-scene-id'])) {
      return res.status(400).json({ error: 'invalid X-Forge-Scene-Id (alphanumeric/-/_ only)', checkpoint: 'rejected' });
    }
    const sceneName = req.headers['x-forge-scene-name'] || sceneFile.originalname.replace(/\.[^.]+$/, '') || 'untitled';
    const author = req.headers['x-forge-author'] || 'bleevr';
    const format = req.headers['x-forge-format'] || detectFormat(sceneFile.originalname, sceneFile.buffer);
    const isUpdate = req.headers['x-forge-update'] === 'true';
    // 🔒 plan 42/A1 — bridge auth: enforced ONLY when a token is configured, so the tokenless
    // addon keeps working until MERLIN_OS sends x-bleevr-token. Once set, uploads must carry it.
    if (BLEEVR_TOKEN && req.headers['x-bleevr-token'] !== BLEEVR_TOKEN) {
      return res.status(401).json({ error: 'missing/invalid x-bleevr-token (bridge auth, plan 42/A1)' });
    }
    // 🏷 save classification (scene | scape | ship) — header or manifest scene block, validated
    const SCENE_CLASSES = ['scene', 'scape', 'ship'];
    const _clsRaw = req.headers['x-forge-scene-class'];
    const sceneClass = SCENE_CLASSES.includes(_clsRaw) ? _clsRaw : null;

    // Parse upload metadata if sent as JSON header
    let uploadMeta = {};
    try {
      if (req.headers['x-forge-meta']) uploadMeta = JSON.parse(req.headers['x-forge-meta']);
    } catch(e) {}

    // Validate format
    if (!FORMATS[format]) {
      return res.status(400).json({
        error: `Unsupported format: ${format}`,
        supported: Object.keys(FORMATS),
        checkpoint: 'invalid_format'
      });
    }

    // GLB-specific validation
    let validation = { valid: true };
    let stats = {};
    if (format === 'glb') {
      validation = validateGLB(sceneFile.buffer);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error, checkpoint: 'invalid_glb' });
      }
      stats = extractGLBStats(sceneFile.buffer);
    }

    // Create scene directory + version
    const sceneDir = path.join(SCENES_DIR, sceneId);
    const version = isUpdate ? getNextVersion(sceneDir) : 1;
    const versionDir = path.join(sceneDir, `v${version}`);
    fs.mkdirSync(versionDir, { recursive: true });

    // Save scene file
    let sceneExt = FORMATS[format].ext;
    const scenePath = path.join(versionDir, `scene${sceneExt}`);
    fs.writeFileSync(scenePath, sceneFile.buffer);

    // ═══ Draco Geometry Compression (Phase 1a) — calls gltf-transform directly ═══
    if ((format === "glb" || format === "gltf") && !sceneFile.buffer.includes("KHR_draco")) {
      try {
        const { execSync } = require("child_process");
        // temp names MUST end in .glb — gltf-transform infers output format from the
        // extension; without it, it writes JSON glTF + external .bin/textures which we
        // then orphan (the 2026-07-18 XELA bug). Binary in, binary out, magic-checked.
        const tmpPath = scenePath + ".tmp-draco.glb";
        fs.writeFileSync(tmpPath, sceneFile.buffer);
        // MikkTSpace tangents first — normal maps without TANGENT render faceted
        const tanPath = scenePath + ".tmp-tan.glb";
        let optInPath = tmpPath;
        try {
          execSync("gltf-transform tangents " + JSON.stringify(tmpPath) + " " + JSON.stringify(tanPath), { timeout: 120000 });
          if (fs.existsSync(tanPath)) optInPath = tanPath;
        } catch (e) { /* keep original */ }
        const optimizedPath = scenePath + ".tmp-draco.out.glb";
        const cmd = "gltf-transform optimize " + JSON.stringify(optInPath) + " " + JSON.stringify(optimizedPath) + " --compress meshopt --texture-compress webp --simplify false";
        execSync(cmd, { timeout: 120000 });
        try { if (fs.existsSync(tanPath)) fs.unlinkSync(tanPath); } catch (e) {}
        if (fs.existsSync(optimizedPath)) {
          const optimizedBuf = fs.readFileSync(optimizedPath);
          const isRealGlb = optimizedBuf.length > 12 && optimizedBuf.slice(0, 4).toString("ascii") === "glTF";
          if (isRealGlb && optimizedBuf.length < sceneFile.buffer.length * 1.5) {
            fs.writeFileSync(scenePath, optimizedBuf);
            sceneFile.size = optimizedBuf.length;
            sceneFile.buffer = optimizedBuf;
            stats = extractGLBStats(optimizedBuf);
            console.log("[Draco] Compressed:", sceneName, (optimizedBuf.length/1024).toFixed(1), "KB");
          }
          fs.unlinkSync(optimizedPath);
        }
        fs.unlinkSync(tmpPath);
      } catch (e) {
        console.warn("[Draco] Skipped:", sceneName, String(e).substring(0, 100));
      }
    }


    // ═══ .FORGE container: unpack fast path + sidecars ═══
    // A .forge is a zip: scene.glb (fast path) + source.blend (truth) +
    // shaders/render/anim/collections sidecars + manifest.json.
    // Extract the glb + manifest so the gallery renders it like any scene;
    // keep the container itself for the perceive loop / Forge Compiler.
    let forgeManifest = null;
    if (format === 'forge') {
      try {
        const AdmZip = require('adm-zip');
        const zip = new AdmZip(sceneFile.buffer);
        const glbEntry = zip.getEntry('scene.glb');
        if (glbEntry) {
          const glbBuf = glbEntry.getData();
          fs.writeFileSync(path.join(versionDir, 'scene.glb'), optimizeGlbBuffer(glbBuf, sceneName));
          stats = extractGLBStats(glbBuf);
          sceneExt = '.glb'; // gallery fast path serves the inner glb
          const activeGlb = path.join(sceneDir, 'scene.glb');
          try { fs.unlinkSync(activeGlb); } catch(e) {}
          fs.copyFileSync(path.join(versionDir, 'scene.glb'), activeGlb);
        }
        const mEntry = zip.getEntry('manifest.json');
        if (mEntry) {
          forgeManifest = JSON.parse(mEntry.getData().toString('utf8'));
          fs.writeFileSync(path.join(versionDir, 'forge-manifest.json'), mEntry.getData());
        }
        // Sidecars extracted flat for direct HTTP access by the web loader
        for (const arc of ['shaders/materials.json', 'shaders/world.json',
                           'shaders/compositor.json', 'render.json',
                           'attributes.json', 'anim.json', 'collections.json',
                           'structure.json']) {
          const e = zip.getEntry(arc);
          if (e) {
            const flat = arc.replace('/', '_');
            fs.writeFileSync(path.join(versionDir, flat), e.getData());
            // Also mirror key sidecars to the scene root so the active version is addressable
            // without knowing the version number (Forge loads /scenes/:id/scene.glb + render.json).
            if (arc === 'render.json' || arc === 'shaders/world.json' || arc === 'structure.json') {
              try { fs.writeFileSync(path.join(sceneDir, flat), e.getData()); } catch (_) {}
            }
          }
        }
        // Extract image assets (HDRI backgrounds, textures) preserving their zip path so
        // shaders/world.json can reference them by relative path under /scenes/:id/.
        try {
          for (const entry of zip.getEntries()) {
            const name = entry.entryName;
            if (!entry.isDirectory && /\.(hdr|exr|jpg|jpeg|png|webp)$/i.test(name)) {
              const out = path.join(sceneDir, name);
              try { fs.mkdirSync(path.dirname(out), { recursive: true }); } catch (_) {}
              fs.writeFileSync(out, entry.getData());
              // Also mirror to the active version dir so deep links stay stable.
              const vOut = path.join(versionDir, name);
              try { fs.mkdirSync(path.dirname(vOut), { recursive: true }); } catch (_) {}
              fs.writeFileSync(vOut, entry.getData());
            }
          }
        } catch (_) {}
      } catch (e) {
        return res.status(400).json({ error: `Bad .forge container: ${e.message}`, checkpoint: 'invalid_forge' });
      }
    }

    // Also save a symlink/copy as the "active" version for direct access
    const activePath = path.join(sceneDir, format === 'forge' ? 'scene.forge' : `scene${sceneExt}`);
    try { fs.unlinkSync(activePath); } catch(e) {}
    fs.copyFileSync(scenePath, activePath);

    // Save manifest
    let manifest = {};
    if (manifestFile) {
      try {
        manifest = JSON.parse(manifestFile.buffer.toString('utf8'));
        fs.writeFileSync(path.join(versionDir, 'manifest.json'), manifestFile.buffer);
        fs.writeFileSync(path.join(sceneDir, 'manifest.json'), manifestFile.buffer);
      } catch(e) {
        manifest = { error: 'Invalid manifest JSON' };
      }
    }

    // Save thumbnail
    let thumbnailPath = null;
    if (thumbFile && thumbFile.mimetype.startsWith('image/')) {
      thumbnailPath = path.join(THUMB_DIR, `${sceneId}.jpg`);
      fs.writeFileSync(thumbnailPath, thumbFile.buffer);
    } else if (format === 'glb' || format === 'forge') {
      // No thumbnail uploaded → kick the procedural thumbnail generator (fire-and-forget).
      // (Was previously nested INSIDE the `if (thumbFile)` branch, so `!thumbFile` was never true
      // and this never ran — dead code. Corrected to the else branch where it belongs.)
      try {
        const _tn = require('child_process').spawn('node', ['-e', 'require("./services/thumbnail-gen");'],
          { detached: true, stdio: 'ignore', cwd: '/root/dashboard_v3' });
        _tn.unref();
      } catch (e) { /* thumbnailer optional — never break ingest */ }
    }

    // Merge stats
    if (manifest.stats) stats = { ...stats, ...manifest.stats };

    const _prevScene = loadIndex().scenes.find(s => s.id === sceneId) || null;   // for classification carry-over on updates

    // Build scene record
    const scene = {
      id: sceneId,
      name: manifest.name || uploadMeta.name || sceneName,
      author: manifest.author || uploadMeta.author || author,
      format: format,
      version: version,
      versions: [...(isUpdate ? getExistingVersions(sceneDir) : []), version],
      uploaded: new Date().toISOString(),
      size: sceneFile.size,
      stats: stats,
      materials: manifest.materials || [],
      description: manifest.description || uploadMeta.description || '',
      tags: manifest.tags || uploadMeta.tags || [],
      license: manifest.license || uploadMeta.license || 'CC-BY-4.0',
      glb_url: `/scenes/${sceneId}/scene${sceneExt}`,
      version_url: `/scenes/${sceneId}/v${version}/scene${sceneExt}`,
      container_url: format === 'forge' ? `/scenes/${sceneId}/scene.forge` : null,
      forge_capabilities: forgeManifest ? forgeManifest.capabilities : null,
      forge_url: `/forge/?scene=${sceneId}`,
      gallery_url: `/blenderz/gallery/`,
      thumbnail: thumbnailPath ? `/scenes/thumbnails/${sceneId}.jpg` : null,
      source: uploadMeta.source || 'bleevr',
      classification: sceneClass || (manifest.scene && SCENE_CLASSES.includes(manifest.scene.classification) ? manifest.scene.classification : null) || (_prevScene && _prevScene.classification) || null,
      wish_id: uploadMeta.wish_id || manifest.wish_id || null,
      dreamball_id: uploadMeta.dreamball_id || manifest.dreamball_id || null,
      published: uploadMeta.published !== false,
      verified: false,
    };

    // Update index
    const idx = loadIndex();
    const existing = idx.scenes.findIndex(s => s.id === sceneId);
    if (existing >= 0) {
      // Preserve version history
      const existingVersions = idx.scenes[existing].versions || [];
      scene.versions = [...new Set([...existingVersions, version])];
      idx.scenes[existing] = scene;
    } else {
      idx.scenes.push(scene);
    }
    saveIndex(idx);

    // Auto-mint a DreamBall (look = this scene) — guarded, non-blocking.
    // Only for fresh scenes without an id yet; version updates keep the
    // original DreamBall identity (growing it is future work).
    if (!scene.dreamball_id) {
      const bg = (manifest.environment && (manifest.environment.hdri || manifest.environment.name))
        || manifest.world || null;
      mintSceneDreamball(sceneId, scene.name, bg);
    }

    const sizeMB = (sceneFile.size / 1024 / 1024).toFixed(1);
    // 🌳 tributary: a published scene is a leaf
    try { require('./tree-trunk').record({ who: scene.author || null, what: { kind: 'scene-published', ref: sceneId, note: String(scene.name || '').slice(0, 120) } }, 'forge'); } catch (e) {}
    console.log(`[Forge] Ingested v${version} "${scene.name}" (${sceneId}) — ${format} ${sizeMB}MB`);

    // WebSocket broadcast
    broadcastEvent(app, 'forge:ingested', {
      scene_id: sceneId,
      name: scene.name,
      format,
      version,
      size: sceneFile.size,
      stats,
      forge_url: scene.forge_url,
    });

    res.json({
      success: true,
      checkpoint: 'vps_ingested',
      version: version,
      scene: scene,
      next: {
        verify: `/api/forge/verify/${sceneId}`,
        gallery: 'https://dreamballz.com/blenderz/gallery/',
        forge: `https://dreamballz.com/forge/?scene=${sceneId}`,
      },
    });
  });

  // ═══ Upload Status / Progress (polled by BLEEVR) ═══
  app.get('/api/forge/upload/:id/status', (req, res) => {
    const idx = loadIndex();
    const scene = idx.scenes.find(s => s.id === req.params.id);
    if (!scene) return res.status(404).json({ status: 'not_found' });

    // Run quick Archimedes check
    const sceneDir = path.join(SCENES_DIR, req.params.id);
    const checks = runArchimedesChecks(req.params.id, scene, sceneDir);

    res.json({
      status: scene.verified ? 'verified' : 'ingested',
      scene: { id: scene.id, name: scene.name, version: scene.version, format: scene.format },
      archimedes: {
        pass: checks.failed === 0,
        passed: checks.passed,
        failed: checks.failed,
        checks: checks.checks,
        summary: checks.summary,
      }
    });
  });

  // ── Serve scene files ──
  app.get('/scenes/:id/scene.:ext', (req, res) => {
    if (!safeId(req.params.id)) return res.status(400).json({ error: 'invalid scene id' });
    const ext = req.params.ext;
    const scenePath = path.join(SCENES_DIR, req.params.id, `scene.${ext}`);
    if (!fs.existsSync(scenePath)) return res.status(404).json({ error: 'Scene not found' });

    const format = FORMATS[ext];
    const contentType = format ? format.mime : 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    fs.createReadStream(scenePath).pipe(res);
  });

  // Serve versioned files
  app.get('/scenes/:id/v:version/scene.:ext', (req, res) => {
    if (!safeId(req.params.id)) return res.status(400).json({ error: 'invalid scene id' });
    const scenePath = path.join(SCENES_DIR, req.params.id, `v${req.params.version}`, `scene.${req.params.ext}`);
    if (!fs.existsSync(scenePath)) return res.status(404).json({ error: 'Version not found' });

    const format = FORMATS[req.params.ext];
    const contentType = format ? format.mime : 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    fs.createReadStream(scenePath).pipe(res);
  });

  // Serve thumbnails
  app.get('/scenes/thumbnails/:id.jpg', (req, res) => {
    const thumbPath = path.join(THUMB_DIR, `${req.params.id}.jpg`);
    if (!fs.existsSync(thumbPath)) {
      // Return a placeholder
      res.setHeader('Content-Type', 'image/svg+xml');
      res.send(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
        <rect fill="#0d1117" width="320" height="180"/>
        <text fill="#30363d" font-size="14" text-anchor="middle" x="160" y="95">no thumbnail</text>
      </svg>`);
      return;
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(thumbPath).pipe(res);
  });

  // ── Save scene state (from forge editor) ──
  app.post('/api/forge/scene/:id/save', (req, res) => {
    const sceneDir = path.join(SCENES_DIR, req.params.id);
    if (!fs.existsSync(sceneDir)) return res.status(404).json({ error: 'Scene not found' });
    const statePath = path.join(sceneDir, 'state.json');
    fs.writeFileSync(statePath, JSON.stringify(req.body, null, 2));

    const idx = loadIndex();
    const scene = idx.scenes.find(s => s.id === req.params.id);
    if (scene) {
      scene.saved = new Date().toISOString();
      scene.objects = (req.body.objects || []).length;
      saveIndex(idx);
    }

    broadcastEvent(app, 'forge:state_saved', {
      scene_id: req.params.id,
      objects: (req.body.objects || []).length,
    });

    console.log(`[Forge] Saved scene state: ${req.params.id}`);
    res.json({ success: true, saved: new Date().toISOString() });
  });

  // ── Publish/unpublish ──
  app.post('/api/forge/scene/:id/publish', (req, res) => {
    const idx = loadIndex();
    let scene = idx.scenes.find(s => s.id === req.params.id);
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

    broadcastEvent(app, scene.published ? 'forge:published' : 'forge:unpublished', {
      scene_id: req.params.id,
      published: scene.published,
    });

    console.log(`[Forge] Scene ${req.params.id} ${scene.published ? 'published' : 'unpublished'}`);
    res.json({ success: true, published: scene.published });
  });

  // ── Thumbnail save ──
  app.post('/api/forge/scene/:id/thumbnail', (req, res) => {
    const sceneDir = path.join(SCENES_DIR, req.params.id);
    if (!fs.existsSync(sceneDir)) fs.mkdirSync(sceneDir, { recursive: true });
    const thumbPath = path.join(THUMB_DIR, `${req.params.id}.jpg`);
    const data = (req.body.thumbnail || '').replace(/^data:image\/jpeg;base64,/, '');
    if (data) {
      fs.writeFileSync(thumbPath, Buffer.from(data, 'base64'));
      const idx = loadIndex();
      const scene = idx.scenes.find(s => s.id === req.params.id);
      if (scene) { scene.thumbnail = `/scenes/thumbnails/${req.params.id}.jpg`; saveIndex(idx); }
      res.json({ success: true });
    } else {
      res.json({ success: false, error: 'No thumbnail data' });
    }
  });

  // ── Recent + Status ──
  app.get('/api/forge/recent', (req, res) => {
    const idx = loadIndex();
    const limit = parseInt(req.query.limit) || 8;
    const recent = (idx.scenes || [])
      .filter(s => s.published !== false)
      .sort((a, b) => new Date(b.uploaded || b.created || 0) - new Date(a.uploaded || a.created || 0))
      .slice(0, limit);
    res.json(recent);
  });

  app.get('/api/forge/status', (req, res) => {
    const idx = loadIndex();
    const sceneDirs = [];
    try {
      const dirs = fs.readdirSync(SCENES_DIR, { withFileTypes: true });
      sceneDirs.push(...dirs.filter(d => d.isDirectory() && !d.name.startsWith('.')).map(d => d.name));
    } catch(e) {}

    const formats = {};
    idx.scenes.forEach(s => { formats[s.format] = (formats[s.format] || 0) + 1; });

    res.json({
      status: 'ok',
      version: '2.0',
      scenes: idx.scenes.length,
      published: idx.scenes.filter(s => s.published !== false).length,
      verified: idx.scenes.filter(s => s.verified).length,
      directories: sceneDirs.length,
      formats: formats,
      total_size: idx.scenes.reduce((sum, s) => sum + (s.size || 0), 0),
      updated: idx.updated,
    });
  });

  // ═══ ARCHIMEDES' SCALE v2 — Lock 3 Verification ═══
  app.post('/api/forge/verify/:id', (req, res) => {
    const sceneId = req.params.id;
    const idx = loadIndex();
    const scene = idx.scenes.find(s => s.id === sceneId);
    const sceneDir = path.join(SCENES_DIR, sceneId);

    const result = runArchimedesChecks(sceneId, scene, sceneDir);

    // Update scene record
    if (result.failed === 0 && scene) {
      scene.verified = true;
      scene.verified_at = new Date().toISOString();
      scene.archimedes_score = result.passed;
      saveIndex(idx);

      broadcastEvent(app, 'forge:verified', {
        scene_id: sceneId,
        pass: true,
        passed: result.passed,
        failed: result.failed,
        summary: result.summary,
      });
    } else if (result.failed > 0) {
      broadcastEvent(app, 'forge:verification_failed', {
        scene_id: sceneId,
        passed: result.passed,
        failed: result.failed,
        checks: result.checks.filter(c => c.status === 'fail'),
      });
    }

    console.log(`[Archimedes] Scene ${sceneId}: ${result.failed === 0 ? 'PASS' : 'FAIL'} (${result.passed}/${result.passed + result.failed})`);
    res.json({
      pass: result.failed === 0,
      passed: result.passed,
      failed: result.failed,
      checks: result.checks,
      summary: result.summary,
    });
  });

  // ═══ Format Conversion Request ═══
  app.post('/api/forge/convert/:id', (req, res) => {
    const sceneId = req.params.id;
    const targetFormat = req.body.format || 'glb';
    const sceneDir = path.join(SCENES_DIR, sceneId);

    if (!fs.existsSync(sceneDir)) return res.status(404).json({ error: 'Scene not found' });

    // Find source file
    const files = fs.readdirSync(sceneDir).filter(f => f.startsWith('scene.'));
    if (files.length === 0) return res.status(404).json({ error: 'No scene file found' });

    const sourceFile = files[0];
    const sourceExt = path.extname(sourceFile);

    res.json({
      queued: true,
      scene_id: sceneId,
      source_format: sourceExt.replace('.', ''),
      target_format: targetFormat,
      status: 'queued',
      message: `Conversion ${sourceExt} → .${targetFormat} queued. Check /api/forge/convert/${sceneId}/status`,
    });
  });

  // ── Scene delete ──
  app.delete('/api/forge/scene/:id', (req, res) => {
    const sceneDir = path.join(SCENES_DIR, req.params.id);
    if (!fs.existsSync(sceneDir)) return res.status(404).json({ error: 'Scene not found' });

    fs.rmSync(sceneDir, { recursive: true, force: true });
    const thumbPath = path.join(THUMB_DIR, `${req.params.id}.jpg`);
    try { fs.unlinkSync(thumbPath); } catch(e) {}

    const idx = loadIndex();
    idx.scenes = idx.scenes.filter(s => s.id !== req.params.id);
    saveIndex(idx);

    broadcastEvent(app, 'forge:deleted', { scene_id: req.params.id });

    console.log(`[Forge] Deleted scene: ${req.params.id}`);
    res.json({ deleted: req.params.id });
  });

  console.log('[Forge] Ingest v2.0 registered — unified upload + versioning + feedback');
  console.log('[Forge] Archimedes Scale v2 registered — POST /api/forge/verify/:id');
  console.log(`[Forge] Supported formats: ${Object.keys(FORMATS).join(', ')}`);
};

// ═══ Helper: Version tracking ═══
function getExistingVersions(sceneDir) {
  try {
    return fs.readdirSync(sceneDir)
      .filter(d => d.startsWith('v') && fs.statSync(path.join(sceneDir, d)).isDirectory())
      .map(d => parseInt(d.slice(1)))
      .filter(n => !isNaN(n));
  } catch(e) { return []; }
}

// ═══ Helper: Archimedes Checks ═══
function runArchimedesChecks(sceneId, scene, sceneDir) {
  const checks = [];
  let passed = 0, failed = 0;

  // Check 1: Scene directory exists
  if (fs.existsSync(sceneDir)) {
    checks.push({ check: 'scene_directory', status: 'pass', detail: sceneDir });
    passed++;
  } else {
    checks.push({ check: 'scene_directory', status: 'fail', detail: 'Scene directory not found' });
    failed++;
    return { checks, passed, failed, summary: `❌ ${passed}/${passed+failed} — scene missing` };
  }

  // Check 2: Scene file exists and validates
  const sceneFiles = fs.readdirSync(sceneDir).filter(f => f.startsWith('scene.') && !f.includes('manifest'));
  if (sceneFiles.length > 0) {
    const scenePath = path.join(sceneDir, sceneFiles[0]);
    const buffer = fs.readFileSync(scenePath);
    if (sceneFiles[0].endsWith('.glb')) {
      const validation = validateGLB(buffer);
      if (validation.valid) {
        checks.push({ check: 'glb_valid', status: 'pass', detail: `v${validation.version}, ${(validation.size/1024/1024).toFixed(1)}MB` });
        passed++;
      } else {
        checks.push({ check: 'glb_valid', status: 'fail', detail: validation.error });
        failed++;
      }
    } else {
      checks.push({ check: 'file_exists', status: 'pass', detail: `${sceneFiles[0]} (${(buffer.length/1024/1024).toFixed(1)}MB)` });
      passed++;
    }
  } else {
    checks.push({ check: 'scene_file', status: 'fail', detail: 'No scene file found' });
    failed++;
  }

  // Check 3: Manifest
  const manifestPath = path.join(sceneDir, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    checks.push({ check: 'manifest', status: 'pass', detail: 'manifest.json present' });
    passed++;

    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (manifest.shape?.stats_target) {
        const target = manifest.shape.stats_target;
        const actual = scene?.stats || {};
        for (const [key, targetVal] of Object.entries(target)) {
          const actualVal = actual[key] || 0;
          const ok = actualVal >= targetVal;
          checks.push({
            check: `stats_${key}`,
            status: ok ? 'pass' : 'warn',
            detail: `target=${targetVal}, actual=${actualVal}`
          });
          if (ok) passed++;
        }
      }
    } catch(e) {
      checks.push({ check: 'manifest_parse', status: 'warn', detail: 'Manifest JSON parse failed' });
    }
  } else {
    checks.push({ check: 'manifest', status: 'warn', detail: 'No manifest — skipping contract checks' });
  }

  // Check 4: Stats quality
  if (scene?.stats) {
    const hasCamera = (scene.stats.cameras || 0) > 0;
    checks.push({ check: 'has_camera', status: hasCamera ? 'pass' : 'warn', detail: `${scene.stats.cameras || 0} cameras` });
    if (hasCamera) passed++;

    const hasGeometry = (scene.stats.meshes || 0) > 0;
    checks.push({ check: 'has_geometry', status: hasGeometry ? 'pass' : 'fail', detail: `${scene.stats.meshes || 0} meshes` });
    if (hasGeometry) passed++; else failed++;
  }

  // Check 5: Size constraint
  const maxSize = 100; // MB
  const sceneSize = scene?.size || 0;
  const sizeOk = (sceneSize / (1024 * 1024)) <= maxSize;
  checks.push({ check: 'size_constraint', status: sizeOk ? 'pass' : 'fail', detail: `${(sceneSize/1024/1024).toFixed(1)}MB / ${maxSize}MB max` });
  if (sizeOk) passed++; else failed++;

  // Check 6: Thumbnail
  const thumbPath = path.join(THUMB_DIR, `${sceneId}.jpg`);
  if (fs.existsSync(thumbPath)) {
    checks.push({ check: 'thumbnail', status: 'pass', detail: 'Thumbnail present' });
    passed++;
  } else {
    checks.push({ check: 'thumbnail', status: 'warn', detail: 'No thumbnail — will use placeholder' });
  }

  const verdict = failed === 0;
  const summary = verdict
    ? `✅ ARCHIMEDES' SCALE: ${passed}/${passed + failed} checks passed — scene is forge-ready.`
    : `❌ ARCHIMEDES' SCALE: ${failed} checks failed — scene needs attention.`;

  return { checks, passed, failed, summary };
}

// ═══ Mesh Dashboard Proxy (Lightning Mesh) ═══
module.exports.meshProxy = function(app) {
  const http = require('http');
  
  // Proxy /mesh/* to hello-mesh on port 3099
  app.use('/mesh', (req, res) => {
    const options = {
      hostname: '127.0.0.1',
      port: 3099,
      path: req.originalUrl.replace(/^\/mesh/, '') || '/',
      method: req.method,
      headers: { ...req.headers, host: '127.0.0.1:3099' }
    };
    const proxy = http.request(options, (pres) => {
      res.writeHead(pres.statusCode, pres.headers);
      pres.pipe(res);
    });
    proxy.on('error', () => res.status(502).json({ error: 'mesh dashboard unavailable' }));
    req.pipe(proxy);
  });
  console.log('[Forge] Mesh proxy registered — /mesh/* → hello-mesh:3099');
};

// SL-P3 System-B: expose the versioner so the Scene Ledger publish can freeze immutable v<N> snapshots
module.exports.getNextVersion = getNextVersion;
