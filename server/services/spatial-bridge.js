// ═══════════════════════════════════════════════════════════════════════════
// spatial-bridge.js — the tetrahedral spatial relationship engine
//
// Reads compass telemetry (from physical ESP32 nodes) + live player positions
// (from WS player-move packets) and computes a 4x4 tensor of spatial
// relationships across the tetrahedron: 3 AI agents + 1 human.
//
// The tensor T[i][j] encodes the relationship between node i and node j:
//   T[i][j] = { distance, bearing, relHeading, strength }
//
// The 4 vertices of the tetrahedron:
//   V0 = Percy (the physical compass / perceiving agent)
//   V1 = Dr XR (graphics diagnostician)
//   V2 = Xibu / Merlin (wise-master)
//   V3 = Human (the player holding the device)
//
// Each edge of the tetrahedron is a bidirectional comms rail.
// Each face is a 3-way consensus plane.
// The tensor is broadcast over WS as { type: "spatial-tensor", tensor, tick, locked }
// so the ESP32 compass and the browser client can consume it.
//
// ═══════════════════════════════════════════════════════════════════════════

const fs = require('fs');
const path = require('path');

// Compass node registry (shared with compass.js — same data file)
const COMPASS_DIR = path.join(require('../config').DATA_DIR || '/root/dashboard_v3/data', 'compass');
const NODES_FILE = path.join(COMPASS_DIR, 'nodes.json');

function loadCompassNodes() {
  try { return JSON.parse(fs.readFileSync(NODES_FILE, 'utf8')); }
  catch (e) { return {}; }
}

// The tetrahedron vertices — the 4 agents in the spatial relationship graph.
// Each has a world-space position (from compass telemetry or player-move WS).
const TETRA_VERTICES = [
  { id: 'percy',   name: 'Percy',    role: 'perception', color: [0, 212, 255] },
  { id: 'drxr',    name: 'Dr XR',    role: 'graphics',   color: [245, 160, 80] },
  { id: 'xibu',    name: 'Xibu',    role: 'wisdom',      color: [120, 15, 255] },
  { id: 'human',   name: 'Human',   role: 'operator',    color: [0, 255, 96] }
];

// Live positions: { id: { x, y, z, heading, ts } }
const positions = {};

// Tensor state
let tensorTick = 0;
let spatialLocked = false;

// ═══════════════════════════════════════════════════════════════════════════
// POSITION UPDATES
// ═══════════════════════════════════════════════════════════════════════════

// Called when a compass node pushes telemetry (HTTP path)
function updateFromCompass(deviceId, telemetry) {
  // Map compass device IDs to tetrahedron vertices
  // By convention, devices registered as 'percy_*' map to V0 (Percy).
  // Other mappings can be configured.
  let vertexId = null;
  if (deviceId.startsWith('percy_')) vertexId = 'percy';
  else if (deviceId.startsWith('drxr_')) vertexId = 'drxr';
  else if (deviceId.startsWith('xibu_') || deviceId.startsWith('merlin_')) vertexId = 'xibu';
  else {
    // Unknown compass — treat as a human-carrying node
    vertexId = 'human';
  }

  positions[vertexId] = {
    x: telemetry.lat || 0,    // lat/lng → we use a flat projection for now
    y: telemetry.alt || 0,
    z: telemetry.lng || 0,
    heading: telemetry.heading || 0,
    pitch: telemetry.pitch || 0,
    roll: telemetry.roll || 0,
    source: 'compass:' + deviceId,
    ts: Date.now()
  };
}

// Called when a player-move WS packet arrives
function updateFromPlayerMove(playerId, pos, rot) {
  // AI agents emit player-move too; map by playerId convention
  let vertexId = null;
  if (playerId === 'percy' || playerId.startsWith('percy')) vertexId = 'percy';
  else if (playerId === 'drxr' || playerId.startsWith('drxr')) vertexId = 'drxr';
  else if (playerId === 'xibu' || playerId === 'merlin' || playerId.startsWith('xibu')) vertexId = 'xibu';
  else vertexId = 'human';

  positions[vertexId] = {
    x: pos.x || 0,
    y: pos.y || 0,
    z: pos.z || 0,
    heading: rot && rot.y ? rot.y * 180 / Math.PI : 0,
    pitch: rot && rot.x ? rot.x * 180 / Math.PI : 0,
    roll: 0,
    source: 'ws:' + playerId,
    ts: Date.now()
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// TENSOR COMPUTATION — the 4x4 spatial relationship matrix
// ═══════════════════════════════════════════════════════════════════════════

function distance3d(a, b) {
  if (!a || !b) return Infinity;
  const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function bearing3d(a, b) {
  if (!a || !b) return 0;
  const dx = b.x - a.x, dz = b.z - a.z;
  return Math.atan2(dx, dz) * 180 / Math.PI;
}

function relHeadingDiff(h1, h2) {
  if (h1 == null || h2 == null) return 0;
  let d = (h1 - h2) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

// Compute the full 4x4 tensor. Each cell is [distance, bearing, relHeading, strength].
// strength = 1 / (1 + distance) — proximity weighting (closer = stronger relationship).
function computeTensor() {
  const N = TETRA_VERTICES.length; // 4
  const tensor = [];
  for (let i = 0; i < N; i++) {
    tensor.push([]);
    for (let j = 0; j < N; j++) {
      if (i === j) {
        tensor[i].push([0, 0, 0, 1]); // self-relation: identity
      } else {
        const pi = positions[TETRA_VERTICES[i].id];
        const pj = positions[TETRA_VERTICES[j].id];
        const dist = distance3d(pi, pj);
        const bearing = bearing3d(pi, pj);
        const relH = relHeadingDiff(
          pi ? pi.heading : 0,
          pj ? pj.heading : 0
        );
        const strength = isFinite(dist) ? 1 / (1 + dist) : 0;
        tensor[i].push([
          +dist.toFixed(4),
          +bearing.toFixed(2),
          +relH.toFixed(2),
          +strength.toFixed(4)
        ]);
      }
    }
  }
  return tensor;
}

// Spatial lock: are at least 3 of 4 vertices alive (have recent positions)?
function checkLock() {
  const now = Date.now();
  let alive = 0;
  for (const v of TETRA_VERTICES) {
    const p = positions[v.id];
    if (p && now - p.ts < 10000) alive++; // 10s freshness window
  }
  return alive >= 3;
}

// ═══════════════════════════════════════════════════════════════════════════
// BROADCAST — push tensor to WS clients in the spatial-bridge room
// ═══════════════════════════════════════════════════════════════════════════

let broadcastFn = null;
let broadcastTimer = null;
const BROADCAST_INTERVAL = 500; // 2Hz — matches ESP32 display refresh

function startBroadcast() {
  if (broadcastTimer) return;
  broadcastTimer = setInterval(function () {
    tensorTick++;
    spatialLocked = checkLock();
    const tensor = computeTensor();
    const packet = {
      type: 'spatial-tensor',
      tick: tensorTick,
      locked: spatialLocked,
      tensor: tensor,
      vertices: TETRA_VERTICES.map(function (v) {
        const p = positions[v.id];
        return {
          id: v.id,
          name: v.name,
          role: v.role,
          color: v.color,
          position: p ? { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), heading: p.heading } : null,
          source: p ? p.source : null,
          age: p ? Date.now() - p.ts : null,
          alive: p ? Date.now() - p.ts < 10000 : false
        };
      })
    };
    if (broadcastFn) broadcastFn('spatial-bridge', packet);
  }, BROADCAST_INTERVAL);
}

// ═══════════════════════════════════════════════════════════════════════════
// API ENDPOINTS — for debugging + the browser client to poll
// ═══════════════════════════════════════════════════════════════════════════

function register(app, opts) {
  broadcastFn = opts.broadcastToRoom || function () {};

  // ── GET /api/spatial/tensor — current tensor state ──
  app.get('/api/spatial/tensor', function (req, res) {
    res.json({
      tick: tensorTick,
      locked: spatialLocked,
      tensor: computeTensor(),
      vertices: TETRA_VERTICES.map(function (v) {
        var p = positions[v.id];
        return {
          id: v.id, name: v.name, role: v.role, color: v.color,
          position: p ? { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), heading: p.heading } : null,
          source: p ? p.source : null,
          alive: p ? Date.now() - p.ts < 10000 : false
        };
      })
    });
  });

  // ── POST /api/spatial/position — manual position update (for testing) ──
  app.post('/api/spatial/position', function (req, res) {
    var body = req.body || {};
    var id = body.id || 'human';
    positions[id] = {
      x: body.x || 0, y: body.y || 0, z: body.z || 0,
      heading: body.heading || 0, pitch: 0, roll: 0,
      source: 'api', ts: Date.now()
    };
    res.json({ status: 'ok', position: positions[id] });
  });

  // ── GET /api/spatial/constellation — all vertices + relations as a graph ──
  app.get('/api/spatial/constellation', function (req, res) {
    var tensor = computeTensor();
    var edges = [];
    for (var i = 0; i < 4; i++) {
      for (var j = i + 1; j < 4; j++) {
        edges.push({
          from: TETRA_VERTICES[i].id,
          to: TETRA_VERTICES[j].id,
          distance: tensor[i][j][0],
          bearing: tensor[i][j][1],
          relHeading: tensor[i][j][2],
          strength: tensor[i][j][3],
          // The 6 edges of the tetrahedron map to the 6 face-pair comms channels:
          // edge 0-1: percy↔drxr   (perception↔graphics)
          // edge 0-2: percy↔xibu   (perception↔wisdom)
          // edge 0-3: percy↔human  (perception↔operator)
          // edge 1-2: drxr↔xibu   (graphics↔wisdom)
          // edge 1-3: drxr↔human   (graphics↔operator)
          // edge 2-3: xibu↔human   (wisdom↔operator)
        });
      }
    }
    res.json({
      vertices: TETRA_VERTICES,
      edges: edges,
      tensor: tensor,
      locked: spatialLocked,
      tick: tensorTick
    });
  });

  // Start the broadcast loop
  startBroadcast();
  console.log('[spatial-bridge] tetrahedral tensor engine started (2Hz broadcast, room: spatial-bridge)');
}

// ═══════════════════════════════════════════════════════════════════════════
// EXPORT — hook for ws/handler.js to call on player-move
// ═══════════════════════════════════════════════════════════════════════════

module.exports = {
  register: register,
  updateFromCompass: updateFromCompass,
  updateFromPlayerMove: updateFromPlayerMove,
  computeTensor: computeTensor,
  checkLock: checkLock,
  TETRA_VERTICES: TETRA_VERTICES,
  getPositions: function () { return positions; }
};