// ═══ blender-live.js — Blender ↔ Forge LIVE SYNC (2026-07-17) ════════════════════════
// The bridge's beating heart: Blender pushes the scene GLB to a room; the Forge polls that
// room and hot-swaps the model the instant its version bumps. Edit a cube in Blender → watch
// it move in the browser. Raw-GLB body (no base64 bloat, no multer), per-room versioned.
//   POST /api/forge/live/:room   (body = raw .glb bytes, header x-forge-author) -> {version}
//   GET  /api/forge/live/:room   -> {version, url, author, ts, bytes}
// Under /api/forge/* which the auth gate already passes. Rate-limited, size-capped, glTF-checked.
const fs = require('fs');
const path = require('path');
let express; try { express = require('express'); } catch (_) { express = null; }

const DIR = path.join(__dirname, '..', '..', 'public', 'live');
const META = {};                 // room -> { version, ts, author, bytes }
const rate = {};                 // ip -> timestamps (60 pushes/min — live sync is chatty by design)

function room(s) { return String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32); }

module.exports = function (app) {
  try { fs.mkdirSync(DIR, { recursive: true }); } catch (_) {}
  const raw = express ? express.raw({ type: () => true, limit: '48mb' }) : (req, res, next) => next();

  app.post('/api/forge/live/:room', raw, (req, res) => {
    const r = room(req.params.room); if (!r) return res.status(400).json({ error: 'bad room' });
    const ip = (req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
    const now = Date.now();
    rate[ip] = (rate[ip] || []).filter((t) => now - t < 60e3);
    if (rate[ip].length >= 60) return res.status(429).json({ error: 'live sync rate: 60/min' });
    rate[ip].push(now);

    const body = req.body;
    if (!body || !body.length) return res.status(400).json({ error: 'empty body' });
    if (body.length > 48 * 1024 * 1024) return res.status(413).json({ error: 'too large (48MB live cap — decimate)' });
    if (body.slice(0, 4).toString('ascii') !== 'glTF') return res.status(400).json({ error: 'not a .glb (magic mismatch)' });

    try { fs.writeFileSync(path.join(DIR, r + '.glb'), body); }
    catch (e) { return res.status(500).json({ error: 'write failed' }); }

    const m = (META[r] = META[r] || { version: 0 });
    m.version++; m.ts = now; m.author = String(req.headers['x-forge-author'] || '').slice(0, 40); m.bytes = body.length;
    res.json({ success: true, version: m.version, room: r });
  });

  app.get('/api/forge/live/:room', (req, res) => {
    const r = room(req.params.room); const m = META[r];
    if (!m) return res.json({ version: 0, room: r });
    res.json({ version: m.version, room: r, url: '/live/' + r + '.glb?v=' + m.version, author: m.author, ts: m.ts, bytes: m.bytes, matVersion: m.matVersion || 0 });
  });

  // 🕸 material node-graph sidecar — the part glTF/USDZ CANNOT carry (procedural nodes, mix
  // shaders, node wiring). The Forge's Shader Nodes module mirrors + rebuilds it. JSON, capped.
  app.post('/api/forge/live/:room/mat', express ? express.json({ limit: '8mb' }) : (rq, rs, nx) => nx(), (req, res) => {
    const r = room(req.params.room); if (!r) return res.status(400).json({ error: 'bad room' });
    const b = req.body; if (!b || typeof b !== 'object') return res.status(400).json({ error: 'bad json' });
    try { fs.writeFileSync(path.join(DIR, r + '.mat.json'), JSON.stringify(b)); }
    catch (e) { return res.status(500).json({ error: 'write failed' }); }
    const m = (META[r] = META[r] || { version: 0 }); m.matVersion = (m.matVersion || 0) + 1; m.matTs = Date.now();
    res.json({ success: true, matVersion: m.matVersion });
  });
  app.get('/api/forge/live/:room/mat', (req, res) => {
    const r = room(req.params.room); const f = path.join(DIR, r + '.mat.json');
    try { if (fs.existsSync(f)) return res.type('application/json').send(fs.readFileSync(f)); } catch (_) {}
    res.json({ materials: [] });
  });

  // 🔌 MCP-over-the-relay — the REVERSE bridge. The Forge (or an agent) queues commands;
  // Blender polls and executes them with its rich handler set. Drives Blender from the cloud
  // without exposing its localhost port. Drain-on-read queue, per room, capped.
  const CMDS = {};   // room -> [ {id, op, args, ts} ]
  app.post('/api/forge/live/:room/cmd', express ? express.json({ limit: '512kb' }) : (rq, rs, nx) => nx(), (req, res) => {
    const r = room(req.params.room); if (!r) return res.status(400).json({ error: 'bad room' });
    const b = req.body; if (!b || !b.op) return res.status(400).json({ error: 'op required' });
    const q = (CMDS[r] = CMDS[r] || []);
    q.push({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), op: String(b.op).slice(0, 40), args: (b.args && typeof b.args === 'object') ? b.args : {}, ts: Date.now() });
    if (q.length > 50) CMDS[r] = q.slice(-50);
    res.json({ success: true, queued: CMDS[r].length });
  });
  app.get('/api/forge/live/:room/cmd', (req, res) => {   // Blender drains its inbox
    const r = room(req.params.room); const q = CMDS[r] || []; CMDS[r] = [];
    res.json({ commands: q });
  });

  // 🧭 STATION REGISTRY (N1.5) — the ship remembers her wiring. Keyed by scene id or
  // scape name; a JSON map {objectName: feedString}. Everyone who boards gets the same
  // living deck. Merge-on-write so two crews wiring at once do not clobber each other.
  app.post('/api/forge/stations/:key', express ? express.json({ limit: '256kb' }) : (rq, rs, nx) => nx(), (req, res) => {
    const k = room(req.params.key); if (!k) return res.status(400).json({ error: 'bad key' });
    const b = req.body; if (!b || typeof b !== 'object') return res.status(400).json({ error: 'bad json' });
    const f = path.join(DIR, 'stations-' + k + '.json');
    let cur = {};
    try { if (fs.existsSync(f)) cur = JSON.parse(fs.readFileSync(f, 'utf8')) || {}; } catch (_) {}
    for (const [name, feed] of Object.entries(b)) {
      if (feed === null) delete cur[name];                       // null = unwire
      else if (typeof feed === 'string') cur[name] = feed.slice(0, name.startsWith('__') ? 6000 : 400);   // __wires graphs ride bigger
    }
    try { fs.writeFileSync(f, JSON.stringify(cur)); } catch (e) { return res.status(500).json({ error: 'write failed' }); }
    res.json({ success: true, count: Object.keys(cur).length });
  });
  app.get('/api/forge/stations/:key', (req, res) => {
    const k = room(req.params.key); const f = path.join(DIR, 'stations-' + k + '.json');
    try { if (fs.existsSync(f)) return res.type('application/json').send(fs.readFileSync(f)); } catch (_) {}
    res.json({});
  });

  console.log('[blender-live] ready — /api/forge/live/:room (Blender ↔ Forge sync + MCP cmd relay)');
};
