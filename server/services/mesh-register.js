// ═══════════════════════════════════════════════════════════════════════════
// mesh-register.js — registers World-Tree services into the mjolnir mesh directory
//
// Writes service descriptors to /var/run/mjolnir/pending/ (for mjolnir-meshd
// gossip) and updates /var/run/mjolnir/directory.json directly (for immediate
// hello.mesh API visibility).
//
// Services registered:
//   - spatial-bridge — the tetrahedral tensor engine (4 AI + human)
//   - faceforge-bridge — the ESP32 ↔ FaceForge device relay
//   - percy-compass — the ESP32 physical compass (if telemetry is fresh)
//
// Pattern matches mesh-sync.js (forge service registration).
// ═══════════════════════════════════════════════════════════════════════════

const fs = require('fs');
const path = require('path');

const SPOOL_DIR = '/var/run/mjolnir/pending';
const DIRECTORY_FILE = '/var/run/mjolnir/directory.json';

function ensureDirs() {
  if (!fs.existsSync(SPOOL_DIR)) fs.mkdirSync(SPOOL_DIR, { recursive: true });
}

function loadDirectory() {
  try {
    if (fs.existsSync(DIRECTORY_FILE)) {
      return JSON.parse(fs.readFileSync(DIRECTORY_FILE, 'utf8'));
    }
  } catch (e) {}
  return { services: [], updated: new Date().toISOString() };
}

function saveDirectory(dir) {
  try {
    dir.updated = new Date().toISOString();
    fs.writeFileSync(DIRECTORY_FILE, JSON.stringify(dir, null, 2));
  } catch (e) {
    console.warn('[mesh-register] cannot write directory:', e.message);
  }
}

function upsertService(dir, entry) {
  dir.services = dir.services || [];
  const idx = dir.services.findIndex(s => s.name === entry.name);
  if (idx >= 0) dir.services[idx] = entry;
  else dir.services.push(entry);
}

function writeSpool(name, descriptor) {
  try {
    fs.writeFileSync(path.join(SPOOL_DIR, name + '.json'), JSON.stringify(descriptor, null, 2));
  } catch (e) {
    console.warn('[mesh-register] cannot write spool ' + name + ':', e.message);
  }
}

// ── security (same doctrine as mjolnir-api.js): sanitize every id before it touches a path,
// rate-limit all mutations, cap resource use. Reads stay open for the fleet. ──
const SAFE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
function safeName(s) { const n = String(s == null ? '' : s); return SAFE_NAME_RE.test(n) ? n : null; }

const _mutations = {};
function allowMutation(ip) {
  const now = Date.now();
  const arr = (_mutations[ip] = (_mutations[ip] || []).filter((t) => now - t < 60000));
  if (arr.length >= 30) return false;
  arr.push(now);
  return true;
}

const capStr = (s, n) => String(s == null ? '' : s).slice(0, n);
const safeHost = (s) => capStr(s, 128).replace(/[^A-Za-z0-9.-]/g, '');
const safeIp = (s) => capStr(s, 45).replace(/[^0-9a-fA-F.:]/g, '');
const safePort = (p) => { const n = parseInt(p, 10); return (Number.isInteger(n) && n >= 1 && n <= 65535) ? n : 443; };
const safeProtocol = (s) => capStr(s, 32).replace(/[^a-z0-9+_-]/g, '');

module.exports = function(app, opts) {
  ensureDirs();
  const spatialBridge = opts.spatialBridge || null;
  const faceforgeBridge = opts.faceforgeBridge || null;
  const SERVER_IP = opts.serverIP || '72.62.121.139';

  // ── Register spatial-bridge as a mesh service ──
  function registerSpatialBridge() {
    const dir = loadDirectory();
    const tensor = spatialBridge ? spatialBridge.computeTensor() : null;
    const locked = spatialBridge ? spatialBridge.checkLock() : false;
    const positions = spatialBridge ? spatialBridge.getPositions() : {};
    const aliveCount = Object.values(positions).filter(p => Date.now() - p.ts < 10000).length;

    const entry = {
      name: 'spatial-bridge',
      hostname: 'dreamballz.com',
      ip: SERVER_IP,
      port: 443,
      protocol: 'wss+tensor',
      txt: {
        version: '1.0.0',
        description: 'Tetrahedral spatial relationship engine — 3 AI + human tensor (4x4)',
        vertices: 'percy,drxr,xibu,human',
        locked: String(locked),
        alive_vertices: String(aliveCount),
        tensor_rate: '2Hz',
        broadcast_room: 'spatial-bridge',
        node_id: 'xibudojo',
        updated: new Date().toISOString()
      }
    };
    upsertService(dir, entry);
    saveDirectory(dir);
    writeSpool('spatial-bridge', entry);
  }

  // ── Register faceforge-bridge as a mesh service ──
  function registerFaceForgeBridge() {
    const dir = loadDirectory();
    const devState = faceforgeBridge ? faceforgeBridge.getDeviceState() : {};
    const online = devState.online || false;

    const entry = {
      name: 'faceforge-bridge',
      hostname: 'dreamballz.com',
      ip: SERVER_IP,
      port: 443,
      protocol: 'wss+relay',
      txt: {
        version: '2.0.0',
        description: 'FaceForge device relay — ESP32 compass ↔ browser composer',
        device_online: String(online),
        device_heading: devState.imu ? String(devState.imu.yaw || 0) : '0',
        device_emotion: devState.emotion || 'neutral',
        device_stage: devState.stage || 'SPARK',
        rooms: 'faceforge-device,faceforge-ui',
        kidu_support: 'rgb565-128',
        node_id: 'xibudojo',
        updated: new Date().toISOString()
      }
    };
    upsertService(dir, entry);
    saveDirectory(dir);
    writeSpool('faceforge-bridge', entry);
  }

  // ── Register percy-compass (if ESP32 telemetry is fresh) ──
  function registerPercyCompass() {
    const dir = loadDirectory();
    const devState = faceforgeBridge ? faceforgeBridge.getDeviceState() : {};
    if (!devState.online || Date.now() - (devState.lastUpdate || 0) > 15000) {
      // Device offline — remove from directory if present
      dir.services = (dir.services || []).filter(s => s.name !== 'percy-compass-live');
      saveDirectory(dir);
      return;
    }

    const entry = {
      name: 'percy-compass-live',
      hostname: 'percy-head.local',
      ip: devState.imu ? '192.168.18.175' : 'unknown',
      port: 0,
      protocol: 'espnow+compass+wifi',
      txt: {
        version: '0.1',
        description: 'Percy ESP32-S3 compass — physical head, 3-way comms bridge',
        heading: devState.imu ? String(devState.imu.yaw || 0) : '0',
        pitch: devState.imu ? String(devState.imu.pitch || 0) : '0',
        roll: devState.imu ? String(devState.imu.roll || 0) : '0',
        emotion: devState.emotion || 'neutral',
        stage: devState.stage || 'SPARK',
        rails: 'wifi,ble(stub),radio,human',
        tensor_locked: String(spatialBridge ? spatialBridge.checkLock() : false),
        node_id: 'percy-esp32',
        updated: new Date().toISOString()
      }
    };
    upsertService(dir, entry);
    saveDirectory(dir);
  }

  // ── Register all services on startup + periodic refresh ──
  registerSpatialBridge();
  registerFaceForgeBridge();

  // Refresh every 15s (keeps directory.json fresh with live tensor/device state)
  setInterval(function() {
    try {
      registerSpatialBridge();
      registerFaceForgeBridge();
      registerPercyCompass();
    } catch (e) {
      console.warn('[mesh-register] refresh error:', e.message);
    }
  }, 15000);

  // ── HTTP API: GET /api/mesh/services — all registered services ──
  app.get('/api/mesh/services', function(req, res) {
    const dir = loadDirectory();
    res.json({
      total: (dir.services || []).length,
      services: dir.services || [],
      updated: dir.updated
    });
  });

  // ── HTTP API: POST /api/mesh/register — external service self-registration ──
  app.post('/api/mesh/register', function(req, res) {
    const ip = req.ip || 'unknown';
    if (!allowMutation(ip)) return res.status(429).json({ error: 'too many registrations — slow down' });
    const body = req.body || {};
    const name = safeName(body.name);
    if (!name) return res.status(400).json({ error: 'invalid service name (alphanumeric + _-, ≤64)' });
    const txt = (body.txt && typeof body.txt === 'object' && !Array.isArray(body.txt)) ? body.txt : {};
    if (JSON.stringify(txt).length > 2048) return res.status(413).json({ error: 'txt too large (cap 2048 chars)' });
    const dir = loadDirectory();
    const entry = {
      name,
      hostname: safeHost(body.hostname) || req.hostname,
      ip: safeIp(body.ip) || (ip === '::1' ? '127.0.0.1' : ip),
      port: safePort(body.port),
      protocol: safeProtocol(body.protocol) || 'https',
      txt: Object.assign({ node_id: capStr(body.node_id, 64), updated: new Date().toISOString() }, txt)
    };
    upsertService(dir, entry);
    saveDirectory(dir);
    writeSpool(name, entry);
    console.log('[mesh-register] registered:', name);
    res.json({ ok: true, service: entry });
  });

  // ── HTTP API: POST /api/mesh/identity — submit IdentiKey to mesh pending ──
  // This is the bridge between our IdentiKey (Ed25519 browser keygen) and
  // Duke's mesh identity system (mjolnir-hello POST /api/identity).
  // We write the identity submission to the spool dir for mjolnir-meshd.
  app.post('/api/mesh/identity', function(req, res) {
    const ip = req.ip || 'unknown';
    if (!allowMutation(ip)) return res.status(429).json({ error: 'too many submissions — slow down' });
    const body = req.body || {};
    const name = safeName(body.name);
    if (!name) return res.status(400).json({ error: 'invalid identity name (alphanumeric + _-, ≤64)' });
    if (!body.pub || typeof body.pub !== 'string' || body.pub.length > 256) return res.status(400).json({ error: 'pub required (≤256 chars)' });

    const submission = {
      kind: 'identikey',
      name,
      pubkey: capStr(body.pub, 256),
      signature: body.sig ? capStr(String(body.sig), 256) : null,
      timestamp: body.ts || Date.now(),
      attestations: Array.isArray(body.attestations) ? body.attestations.slice(0, 8).map((a) => capStr(String(a), 128)) : [],
      submitted_at: new Date().toISOString()
    };

    try {
      const spoolFile = path.join(SPOOL_DIR, 'identity-' + body.name + '.json');
      fs.writeFileSync(spoolFile, JSON.stringify(submission, null, 2));
      console.log('[mesh-register] identity submitted:', body.name);
      res.json({ ok: true, spooled: spoolFile });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── HTTP API: GET /api/mesh/status — mesh health + service summary ──
  app.get('/api/mesh/status', function(req, res) {
    const dir = loadDirectory();
    const services = dir.services || [];
    const now = Date.now();
    res.json({
      mesh_hello_running: true,
      meshd_running: false, // no mesh daemon on VPS
      total_services: services.length,
      online_services: services.filter(s => {
        const updated = s.txt && s.txt.updated;
        return updated && now - new Date(updated).getTime() < 30000;
      }).length,
      services: services.map(s => ({
        name: s.name,
        protocol: s.protocol,
        ip: s.ip,
        port: s.port,
        online: s.txt && s.txt.updated && now - new Date(s.txt.updated).getTime() < 30000,
        description: s.txt && s.txt.description,
        node_id: s.txt && s.txt.node_id,
        updated: s.txt && s.txt.updated
      })),
      updated: dir.updated
    });
  });

  console.log('[mesh-register] spatial-bridge + faceforge-bridge + percy-compass registered to mesh directory');
  return { registerSpatialBridge, registerFaceForgeBridge, registerPercyCompass };
};

module.exports.safeName = safeName;
module.exports.allowMutation = allowMutation;

// self-test: node server/services/mesh-register.js  (the mount is NOT called — no /var/run writes)
if (require.main === module) {
  const assert = require('assert');

  assert.strictEqual(safeName('spatial-bridge'), 'spatial-bridge', 'a service name passes');
  assert.strictEqual(safeName('wt15zztyhs75psfcogphtybfrv4jox4kfhtbcwlxyjdzgu7orqs5fca'), 'wt15zztyhs75psfcogphtybfrv4jox4kfhtbcwlxyjdzgu7orqs5fca', 'a wt1 name passes');
  assert.strictEqual(safeName('../../etc/cron.d/evil'), null, 'path traversal rejected');
  assert.strictEqual(safeName('a;b'), null, 'metacharacters rejected');
  assert.strictEqual(safeName('a b'), null, 'spaces rejected');
  assert.strictEqual(safeName(''), null, 'empty rejected');
  assert.strictEqual(safeName('a'.repeat(70)), null, 'overlong rejected');

  let allowed = 0;
  for (let i = 0; i < 30; i++) if (allowMutation('mesh-test-ip')) allowed++;
  assert.strictEqual(allowed, 30, 'the first 30 mutations pass');
  assert.strictEqual(allowMutation('mesh-test-ip'), false, 'the 31st is rate-limited');

  console.log('🟢 mesh-register PASS — safeName rejects traversal/metachars, allowMutation caps at 30/min');
}