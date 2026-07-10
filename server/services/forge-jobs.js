'use strict';
/* forge-jobs.js — MX1 (rnd/MIXAR-INGEST.md): the forge's UNIFIED ASYNC JOB QUEUE.
 *
 * Steal #1 from Mixar's architecture: every async forge op (inspect, later convert / AI-gen /
 * thumbnail / optimize) becomes a TYPED JOB pushed through one queue → result → (for gen/convert)
 * a GLB the forge auto-imports. One shape, one poll loop, one concurrency cap — instead of a
 * bespoke endpoint per operation. This is the spine both the Blender bridge and the forge-as-engine
 * hang off.
 *
 *   POST /api/forge/jobs        { type, params }  -> { jobId }           (enqueue; known types only)
 *   GET  /api/forge/jobs/:id                       -> the job            (poll status/progress/result)
 *   GET  /api/forge/jobs                           -> recent jobs (roll)
 *   GET  /api/forge/jobs-types                     -> the handler catalog (name + param schema)
 *
 * In-memory ring (no DB): the queue is ephemeral work state, not a ledger. Concurrency-capped,
 * TTL-pruned. Handlers are a registry — a job type that isn't registered is refused (no arbitrary
 * execution). This file is OUR lane; it never touches forge-ingest.js (Merlin) or the relay.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const CONVERT_TMP = path.join(os.tmpdir(), 'forge-convert');
try { fs.mkdirSync(CONVERT_TMP, { recursive: true }); } catch (e) {}

const SCENES_DIR = '/var/www/scenes';
const MAX_JOBS = 200;         // ring buffer
const MAX_RUNNING = 2;        // concurrency cap
const JOB_TTL_MS = 60 * 60 * 1000;   // prune done jobs after 1h
const MAX_PARAM_BYTES = 64 * 1024;

// ── pure helpers (node-testable) ─────────────────────────────────────────────
// parse a .glb container header + its JSON chunk without a GL context — inspection only.
function inspectGlbBuffer(buf) {
  if (!buf || buf.length < 20) return { valid: false, error: 'too small' };
  const magic = buf.toString('ascii', 0, 4);
  if (magic !== 'glTF') return { valid: false, error: 'bad magic (not glTF)' };
  const version = buf.readUInt32LE(4);
  const total = buf.readUInt32LE(8);
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.toString('ascii', 16, 20);
  if (jsonType !== 'JSON') return { valid: false, error: 'first chunk not JSON' };
  let json;
  try { json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen)); }
  catch (e) { return { valid: false, error: 'JSON chunk parse failed' }; }
  const exts = json.extensionsUsed || [];
  // triangle estimate: sum indices (or positions) across mesh primitives via accessor counts
  let tris = 0;
  (json.meshes || []).forEach((m) => (m.primitives || []).forEach((p) => {
    if (p.indices != null && json.accessors && json.accessors[p.indices]) tris += (json.accessors[p.indices].count || 0) / 3;
    else if (p.attributes && p.attributes.POSITION != null && json.accessors && json.accessors[p.attributes.POSITION]) tris += (json.accessors[p.attributes.POSITION].count || 0) / 3;
  }));
  return {
    valid: true, version, fileLenMatch: total === buf.length,
    meshes: (json.meshes || []).length,
    materials: (json.materials || []).length,
    nodes: (json.nodes || []).length,
    accessors: (json.accessors || []).length,
    images: (json.images || []).length,
    animations: (json.animations || []).length,
    cameras: (json.cameras || []).length,
    triangles: Math.round(tris),
    draco: exts.indexOf('KHR_draco_mesh_compression') >= 0,
    extensions: exts,
    sizeBytes: buf.length,
  };
}
function safeSceneId(s) { return String(s == null ? '' : s).replace(/[^a-z0-9_-]/gi, ''); }

module.exports = function mount(app) {
  const jobs = [];                    // ring of job objects, newest last
  const byId = new Map();
  let running = 0;
  const rate = {};                    // per-IP enqueue rate limit

  // ── handler registry ──────────────────────────────────────────────────────
  // each: { desc, params:{name:type}, available():bool, run(params, setProgress)->result }
  const HANDLERS = {
    'glb-inspect': {
      desc: 'Parse a published scene\'s .glb server-side and report its stats (valid, meshes, materials, tris, draco).',
      params: { sceneId: 'string (published forge scene id)' },
      available: () => true,
      run: async (p, setProgress) => {
        const id = safeSceneId(p.sceneId);
        if (!id) throw new Error('sceneId required');
        // subdir layout first (…/<id>/scene.glb), then flat (…/<id>.glb)
        const cands = [path.join(SCENES_DIR, id, 'scene.glb'), path.join(SCENES_DIR, id + '.glb')];
        const file = cands.find((f) => { try { return fs.existsSync(f); } catch (e) { return false; } });
        if (!file) throw new Error('no glb on disk for ' + id);
        setProgress(0.4);
        const buf = fs.readFileSync(file);
        setProgress(0.85);
        const info = inspectGlbBuffer(buf);
        return Object.assign({ sceneId: id, path: file.replace(SCENES_DIR, '/scenes') }, info);
      },
    },
    'convert': {
      desc: 'Convert an uploaded .blend to a walkable .glb via the Docker Blender (MX1b). Intake: POST /api/forge/convert (multipart "blend"). Result: a glb URL + a /worlds/?glb=… walk link.',
      params: { blendPath: 'string (server temp path from /api/forge/convert)', name: 'string (optional)' },
      available: () => true,
      run: async (p, setProgress) => {
        // blendPath must live in our temp dir — never trust an arbitrary path (arbitrary-file read as root)
        const bp = String(p.blendPath || '');
        if (!bp.startsWith(CONVERT_TMP + path.sep) || bp.indexOf('..') >= 0 || !bp.endsWith('.blend')) throw new Error('bad blendPath');
        if (!fs.existsSync(bp)) throw new Error('blend not found (expired?)');
        setProgress(0.15);
        let convertBlend;
        try { convertBlend = require('./bleevr-bridge').convertBlend; } catch (e) {}
        if (typeof convertBlend !== 'function') throw new Error('converter unavailable');
        const buf = fs.readFileSync(bp);
        setProgress(0.3);
        const result = await new Promise((resolve, reject) => {
          convertBlend(buf, safeSceneId(p.name) || 'model', { format: 'glb' }, (err, r) => err ? reject(err) : resolve(r));
        });
        try { fs.unlinkSync(bp); } catch (e) {}
        setProgress(0.95);
        return { url: result.url, walk: '/worlds/?glb=' + encodeURIComponent(result.url), size: result.size, stats: result.stats };
      },
    },
  };

  function makeJob(type, params) {
    const id = 'job_' + Math.random().toString(36).slice(2, 10) + jobs.length;
    const now = new Date().toISOString();
    const job = { id, type, params, status: 'queued', progress: 0, result: null, error: null, createdAt: now, updatedAt: now };
    jobs.push(job); byId.set(id, job);
    while (jobs.length > MAX_JOBS) { const old = jobs.shift(); byId.delete(old.id); }
    return job;
  }
  function touch(job) { job.updatedAt = new Date().toISOString(); }

  function pump() {
    if (running >= MAX_RUNNING) return;
    const next = jobs.find((j) => j.status === 'queued');
    if (!next) return;
    running++;
    next.status = 'running'; touch(next);
    const h = HANDLERS[next.type];
    const setProgress = (v) => { next.progress = Math.max(0, Math.min(1, v)); touch(next); };
    Promise.resolve()
      .then(() => h.run(next.params || {}, setProgress))
      .then((res) => { next.status = 'done'; next.progress = 1; next.result = res; touch(next); })
      .catch((e) => { next.status = 'error'; next.error = String((e && e.message) || e); touch(next); })
      .finally(() => { running--; setImmediate(pump); });
    setImmediate(pump);   // fill remaining slots
  }

  function prune() {
    const now = Date.now();
    for (let i = jobs.length - 1; i >= 0; i--) {
      const j = jobs[i];
      if ((j.status === 'done' || j.status === 'error') && now - new Date(j.updatedAt).getTime() > JOB_TTL_MS) {
        byId.delete(j.id); jobs.splice(i, 1);
      }
    }
  }

  // ── convert intake (MX1b): multipart .blend -> temp file -> enqueue a convert job ──
  let _upload = null;
  try { const multer = require('multer'); _upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 120 * 1024 * 1024 } }); } catch (e) {}
  if (_upload) app.post('/api/forge/convert', _upload.single('blend'), (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    const bucket = (rate[ip] = (rate[ip] || []).filter((t) => now - t < 3600e3));
    if (bucket.length >= 30) return res.status(429).json({ error: 'convert rate limit: 30/hour' });
    if (!req.file) return res.status(400).json({ error: 'no .blend uploaded (field "blend")' });
    const ext = (req.file.originalname || '').split('.').pop().toLowerCase();
    if (ext !== 'blend') return res.status(400).json({ error: 'only .blend files (got .' + ext + ')' });
    const bp = path.join(CONVERT_TMP, crypto.randomBytes(8).toString('hex') + '.blend');
    try { fs.writeFileSync(bp, req.file.buffer); } catch (e) { return res.status(500).json({ error: 'temp write failed' }); }
    bucket.push(now); prune();
    const job = makeJob('convert', { blendPath: bp, name: (req.file.originalname || 'model').replace(/\.blend$/i, '') });
    setImmediate(pump);
    res.json({ success: true, jobId: job.id, status: job.status, poll: '/api/forge/jobs/' + job.id });
  });

  // ── routes ────────────────────────────────────────────────────────────────
  app.get('/api/forge/jobs-types', (req, res) => {
    res.json({ types: Object.keys(HANDLERS).map((k) => ({ type: k, desc: HANDLERS[k].desc, params: HANDLERS[k].params, available: !!HANDLERS[k].available() })) });
  });

  app.post('/api/forge/jobs', (req, res) => {
    // light per-IP rate limit (the /api/forge auth-gate lets us through; guard abuse here)
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    const bucket = (rate[ip] = (rate[ip] || []).filter((t) => now - t < 3600e3));
    if (bucket.length >= 120) return res.status(429).json({ error: 'job rate limit: 120/hour' });

    const b = req.body || {};
    const type = String(b.type || '');
    const h = HANDLERS[type];
    if (!h) return res.status(400).json({ error: 'unknown job type', known: Object.keys(HANDLERS) });
    if (!h.available()) return res.status(503).json({ error: 'job type unavailable right now', type });
    const params = b.params || {};
    if (JSON.stringify(params).length > MAX_PARAM_BYTES) return res.status(413).json({ error: 'params too large' });

    bucket.push(now); prune();
    const job = makeJob(type, params);
    setImmediate(pump);
    res.json({ success: true, jobId: job.id, status: job.status });
  });

  app.get('/api/forge/jobs/:id', (req, res) => {
    const job = byId.get(String(req.params.id));
    if (!job) return res.status(404).json({ error: 'no such job' });
    res.json(job);
  });

  app.get('/api/forge/jobs', (req, res) => {
    res.json({ count: jobs.length, running, jobs: jobs.slice(-40).map((j) => ({ id: j.id, type: j.type, status: j.status, progress: j.progress, error: j.error, updatedAt: j.updatedAt })) });
  });

  // let sibling services register handlers (e.g. a convert handler from bleevr-bridge later)
  mount.register = (type, handler) => { HANDLERS[type] = handler; };

  console.log('[forge-jobs] /api/forge/jobs ready — ' + Object.keys(HANDLERS).length + ' job type(s), cap ' + MAX_RUNNING);
  return { register: mount.register, inspectGlbBuffer };
};

module.exports.inspectGlbBuffer = inspectGlbBuffer;

// self-test: node server/services/forge-jobs.js
if (require.main === module) {
  const assert = require('assert');
  // build a minimal valid glb (header + JSON chunk) and inspect it
  const json = JSON.stringify({ asset: { version: '2.0' }, meshes: [{ primitives: [{ indices: 0 }] }], accessors: [{ count: 36 }], materials: [{}, {}] });
  let jsonBuf = Buffer.from(json, 'utf8');
  while (jsonBuf.length % 4 !== 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.from(' ')]);
  const total = 12 + 8 + jsonBuf.length;
  const head = Buffer.alloc(20);
  head.write('glTF', 0, 'ascii'); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
  head.writeUInt32LE(jsonBuf.length, 12); head.write('JSON', 16, 'ascii');
  const glb = Buffer.concat([head, jsonBuf]);
  const info = inspectGlbBuffer(glb);
  assert.strictEqual(info.valid, true, 'valid glb parses');
  assert.strictEqual(info.version, 2, 'version 2');
  assert.strictEqual(info.fileLenMatch, true, 'declared length matches');
  assert.strictEqual(info.meshes, 1, '1 mesh');
  assert.strictEqual(info.materials, 2, '2 materials');
  assert.strictEqual(info.triangles, 12, '36 indices -> 12 tris');
  assert.strictEqual(inspectGlbBuffer(Buffer.from('nope')).valid, false, 'garbage rejected');
  assert.strictEqual(inspectGlbBuffer(Buffer.concat([Buffer.from('XXXX'), Buffer.alloc(20)])).valid, false, 'bad magic rejected');
  assert.strictEqual(safeSceneId('../../etc/passwd'), 'etcpasswd', 'path escape stripped');
  console.log('forge-jobs self-test: 8/8 OK');
}
