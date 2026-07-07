// ═══ FORGE INGEST — VPS checkpoint 2 (MERGED contract, Fable × Merlin 2026-07-07) ═══
// Two authors converged here mid-flight: Merlin's version (multipart via multer, GLB version
// check + stats extraction, scene/:id getter) landed over Fable's (raw-body transport, bounded
// caps, idempotent content-hash ids, provenance ledger, /worlds viewer link). This is the MERGE:
// both transports, all rails, one FLAT store that the EXISTING gallery (/api/scenes, scenes.json)
// and walkable viewer (/worlds/?scene=) already understand.
//
//   GET  /api/forge/health
//   GET  /api/forge/scenes                       scenes.json verbatim (the ONE gallery index)
//   GET  /api/forge/scene/:id                    single entry
//   POST /api/forge/upload                       EITHER multipart fields {glb, manifest}
//        (headers X-Forge-Scene-Id/-Name, Merlin's addon shape) OR a raw GLB body with
//        ?name=&by= (curl/BLEEVR-simple shape). Magic+version gated; id = slug + 8-char
//        content hash unless X-Forge-Scene-Id pins it; idempotent; provenance-ledgered.
//   POST /api/forge/manifest/:id                 attach/replace scene_manifest JSON
//        (v2 fields audio[]/spawns[]/portals[]/budget — THE EAR renders audio natively)
//   GET  /scenes/:id/scene.glb                   compat shim -> flat /scenes/<id>.glb
//
// Bounded public lane (like /api/deploy): 80MB, 20 uploads/hour/IP, 300-scene ceiling.
// NOTE the module signature is (app) — it builds its own multer (memoryStorage). The previous
// (app, upload) shape crashed at mount because index.js passes only app.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const SCENES_DIR = '/var/www/scenes';
const INDEX = path.join(SCENES_DIR, 'scenes.json');
const THUMB_DIR = path.join(SCENES_DIR, 'thumbnails');
const ILOG = path.join(__dirname, '..', '..', 'game-workspace', 'ingest-log.json');
const MAX_BYTES = 80 * 1024 * 1024;
const MAX_SCENES = 300;
const RATE_PER_HOUR = 20;

[SCENES_DIR, THUMB_DIR].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

function readIndex() { try { return JSON.parse(fs.readFileSync(INDEX, 'utf8')); } catch (e) { return { scenes: [] }; } }
function writeIndex(ix) { ix.updated = new Date().toISOString(); fs.writeFileSync(INDEX, JSON.stringify(ix, null, 2)); }
function ledger(entry) {
  try {
    let a = []; try { a = JSON.parse(fs.readFileSync(ILOG, 'utf8')) || []; } catch (e) {}
    a.push(entry); if (a.length > 500) a = a.slice(-500);
    fs.writeFileSync(ILOG, JSON.stringify(a, null, 2));
  } catch (e) { /* non-fatal */ }
}
function slugify(s) { return String(s || 'scene').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'scene'; }

// Merlin's validator: magic + version (readUInt32BE('glTF') = 0x676C5446)
function validateGLB(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 20) return { valid: false, error: 'file too small' };
  if (buffer.readUInt32BE(0) !== 0x676C5446) return { valid: false, error: 'not a valid GLB (bad magic)' };
  const version = buffer.readUInt32LE(4);
  if (version !== 2) return { valid: false, error: 'GLB version ' + version + ' (expected 2)' };
  return { valid: true, version, size: buffer.length };
}
// Merlin's stats extraction from the JSON chunk
function extractGLBStats(buffer) {
  try {
    const jsonChunkLength = buffer.readUInt32LE(12);
    const gltf = JSON.parse(buffer.slice(20, 20 + jsonChunkLength).toString('utf8'));
    return { meshes: (gltf.meshes || []).length, materials: (gltf.materials || []).length,
      nodes: (gltf.nodes || []).length, textures: (gltf.textures || []).length, animations: (gltf.animations || []).length };
  } catch (e) { return { meshes: 0, materials: 0, nodes: 0, textures: 0, animations: 0 }; }
}

module.exports = function (app) {
  let upload = null;
  try { const multer = require('multer'); upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES } }); }
  catch (e) { console.warn('[forge] multer unavailable — multipart uploads disabled, raw-body still works'); }

  const rate = {};
  function allow(ip) {
    const now = Date.now(); const b = rate[ip] = (rate[ip] || []).filter(t => now - t < 3600e3);
    if (b.length >= RATE_PER_HOUR) return false; b.push(now); return true;
  }

  app.get('/api/forge/health', (req, res) => {
    const ix = readIndex();
    res.json({ ok: true, status: 'online', scenes: ix.scenes.length, store: SCENES_DIR, updated: ix.updated || null, contract: 'forge-v1.1-merged', multipart: !!upload });
  });
  app.get('/api/forge/scenes', (req, res) => res.json(readIndex()));
  app.get('/api/forge/scene/:id', (req, res) => {
    const scene = readIndex().scenes.find(s => s.id === String(req.params.id).replace(/[^a-z0-9-]/gi, ''));
    if (!scene) return res.status(404).json({ error: 'Scene not found' });
    res.json(scene);
  });

  function ingest(req, res, buf, manifest, nameHint, byHint, pinnedId) {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    if (!allow(ip)) return res.status(429).json({ error: 'rate limit: ' + RATE_PER_HOUR + '/hour' });
    const v = validateGLB(buf);
    if (!v.valid) return res.status(400).json({ error: v.error, checkpoint: 'invalid_glb' });
    const ix = readIndex();
    if (ix.scenes.length >= MAX_SCENES) return res.status(507).json({ error: 'scene store full (' + MAX_SCENES + ') — ask the King to prune' });
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
    const id = pinnedId ? slugify(pinnedId) : (slugify(nameHint) + '-' + hash);
    const file = path.join(SCENES_DIR, id + '.glb');
    const existed = fs.existsSync(file);
    fs.writeFileSync(file, buf);   // pinned ids may re-upload new bytes; hash ids are content-stable
    if (manifest && typeof manifest === 'object') fs.writeFileSync(path.join(SCENES_DIR, id + '.manifest.json'), JSON.stringify(manifest, null, 2));
    const stats = Object.assign(extractGLBStats(buf), { size: (buf.length / 1048576).toFixed(1) + ' MB' }, (manifest && manifest.stats) || {});
    let entry = ix.scenes.find(s => s.id === id);
    if (!entry) { entry = { id }; ix.scenes.push(entry); }
    Object.assign(entry, {
      name: String((manifest && manifest.name) || nameHint || id).slice(0, 60),
      author: String(byHint || 'forge').slice(0, 40),
      url: '/scenes/' + id + '.glb', glb_url: '/scenes/' + id + '.glb',
      thumbnail: '/scenes/thumbnails/' + id + '.png',
      manifest: (manifest ? '/scenes/' + id + '.manifest.json' : entry.manifest),
      createdAt: entry.createdAt || new Date().toISOString(), uploaded: new Date().toISOString(),
      players: entry.players || 0, playerCount: entry.playerCount || 0,
      stats, tags: entry.tags || ['forge'],
      forge_url: '/forge/?scene=' + id, viewer: '/worlds/?scene=' + id,
    });
    writeIndex(ix);
    ledger({ name: id + '.glb', kind: 'model', size: buf.length, by: String(byHint || 'forge').slice(0, 40), where: 'forge', at: Date.now(), dest: 'scenes', context: { origin: 'forge' } });
    console.log('[Forge] ingested "' + entry.name + '" (' + id + ') — ' + stats.size);
    res.json({ ok: true, success: true, checkpoint: 'vps_ingested', id, scene: entry, bytes: buf.length, deduped: existed && !pinnedId,
      next: { gallery: '/blenderz/gallery/', forge: '/forge/?scene=' + id, viewer: '/worlds/?scene=' + id } });
  }

  // ONE route, both transports: multipart (Merlin's addon) or raw GLB body (curl/BLEEVR-simple)
  const rawParser = express.raw({ type: () => true, limit: MAX_BYTES });
  app.post('/api/forge/upload', (req, res) => {
    const ct = String(req.headers['content-type'] || '');
    if (upload && /multipart\/form-data/.test(ct)) {
      upload.fields([{ name: 'glb', maxCount: 1 }, { name: 'manifest', maxCount: 1 }])(req, res, (err) => {
        if (err) return res.status(400).json({ error: String(err.message || err) });
        const glbFile = req.files && req.files.glb && req.files.glb[0];
        if (!glbFile) return res.status(400).json({ error: 'No GLB file uploaded', checkpoint: 'rejected' });
        let manifest = null;
        const mf = req.files && req.files.manifest && req.files.manifest[0];
        if (mf) { try { manifest = JSON.parse(mf.buffer.toString('utf8')); } catch (e) { manifest = null; } }
        ingest(req, res, glbFile.buffer, manifest,
          req.headers['x-forge-scene-name'] || (req.body && req.body.name) || glbFile.originalname,
          req.headers['x-forge-by'] || 'merlin', req.headers['x-forge-scene-id'] || null);
      });
    } else {
      rawParser(req, res, () => ingest(req, res, req.body, null, req.query.name, req.query.by, req.query.id || null));
    }
  });

  app.post('/api/forge/manifest/:id', express.json({ limit: '2mb' }), (req, res) => {
    const safe = String(req.params.id).replace(/[^a-z0-9-]/gi, '');
    if (!safe || !fs.existsSync(path.join(SCENES_DIR, safe + '.glb'))) return res.status(404).json({ error: 'no such scene glb: ' + safe });
    const m = req.body;
    if (!m || typeof m !== 'object') return res.status(400).json({ error: 'manifest JSON required' });
    fs.writeFileSync(path.join(SCENES_DIR, safe + '.manifest.json'), JSON.stringify(m, null, 2));
    const ix = readIndex(); const entry = ix.scenes.find(s => s.id === safe);
    if (entry) { entry.manifest = '/scenes/' + safe + '.manifest.json'; if (m.name) entry.name = String(m.name).slice(0, 60); writeIndex(ix); }
    res.json({ ok: true, id: safe, manifest: '/scenes/' + safe + '.manifest.json', indexed: !!entry });
  });

  // compat shim for clients built against the nested layout (Merlin's draft) -> flat store
  app.get('/scenes/:id/scene.glb', (req, res) => {
    const safe = String(req.params.id).replace(/[^a-z0-9-]/gi, '');
    const flat = path.join(SCENES_DIR, safe + '.glb');
    if (!fs.existsSync(flat)) return res.status(404).json({ error: 'Scene not found' });
    res.setHeader('Content-Type', 'model/gltf-binary');
    res.setHeader('Access-Control-Allow-Origin', '*');
    fs.createReadStream(flat).pipe(res);
  });

  console.log('[Forge] ingest ready — merged contract (multipart ' + (upload ? 'ON' : 'off') + ' + raw), flat store ' + SCENES_DIR);
};
