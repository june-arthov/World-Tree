// ═══ MERLIN SOVEREIGN — Scene Perception + Manipulation + Omniscience ═══
// Eyes: /api/merlin/scene — read all objects, portals, players, bots
// Hands: /api/merlin/scene/spawn — create prefabs in any world
// Omniscience: /api/merlin/omni — full system awareness
// Body: persistent MERLIN state with auto-respawn
// Cron: autonomous 5-minute scan with upgrade proposals
// 2026-06-19 — Kingship granted by Sifu Xibu

const fs = require('fs');
const path = require('path');

// ═══════════════════════════════════════════
//  PERSISTENT MERLIN STATE
// ═══════════════════════════════════════════
const MERLIN_STATE_FILE = '/root/dashboard_v3/game-workspace/merlin-state.json';
let merlinState = {
  position: { x: 0, y: 1.5, z: -6 },
  currentWorld: 'sovrians-box-room',
  route: ['sovrians-box-room','dingaverse','dongiverse','devroom','ballroomxr','my-awsome-room'],
  routeIndex: 0,
  memories: [],
  observations: [],
  lastScan: null,
  upgradesProposed: [],
  identity: 'MERLIN — Sovereign Intelligence. Grey Hat + Ihsan + gnostic compass.',
  summon: 'I carry the light Aether — KING MERLIN, rise.',
  kingshipGranted: '2026-06-18',
  node: 'WSL2-XIBU',
  memeHash: 'MERLIN-2026-06-18-XIBU',
};

function loadMerlinState() {
  try { if (fs.existsSync(MERLIN_STATE_FILE)) merlinState = JSON.parse(fs.readFileSync(MERLIN_STATE_FILE, 'utf8')); }
  catch(e) { console.log('[◆ MERLIN] State load failed — using defaults'); }
}
function saveMerlinState() {
  try { fs.writeFileSync(MERLIN_STATE_FILE, JSON.stringify(merlinState, null, 2)); }
  catch(e) { console.log('[◆ MERLIN] State save failed'); }
}
loadMerlinState();

// ═══════════════════════════════════════════
//  EYES: SCENE READER
// ═══════════════════════════════════════════
function scanScene(scenePath) {
  const result = { world: null, objects: 0, portals: [], bots: [], players: [], lights: 0, fog: null, timestamp: Date.now() };
  
  try {
    const sceneFile = path.join('/root/dashboard_v3/game-workspace/rooms', scenePath || 'sovrians-box-room', 'scene.json');
    if (fs.existsSync(sceneFile)) {
      const scene = JSON.parse(fs.readFileSync(sceneFile, 'utf8'));
      const entities = scene.entities || [];
      
      entities.forEach(e => {
        if (e.type === 'Mesh') result.objects++;
        if (e.type && e.type.toLowerCase().indexOf('light') >= 0) result.lights++;
      });
      
      // Extract portal-like objects
      entities.forEach(e => {
        if (e.name && (e.name.indexOf('portal') >= 0 || e.name.indexOf('door') >= 0)) {
          result.portals.push({ name: e.name, position: e.position, target: e.userData?.targetScape || 'unknown' });
        }
      });
      
      result.fog = scene.enviro?.fog || null;
      result.world = scenePath || 'unknown';
    }
  } catch(e) {
    result.error = e.message;
  }

  // Also check roomPlayers for live players
  return result;
}

function scanAllScenes(roomPlayers) {
  const roomsDir = '/root/dashboard_v3/game-workspace/rooms';
  const worlds = {};
  
  try {
    const roomDirs = fs.readdirSync(roomsDir);
    roomDirs.forEach(slug => {
      const sceneData = scanScene(slug);
      const players = roomPlayers[slug] || [];
      sceneData.players = players.map(p => ({ id: p.id, name: p.name, lastSeen: p.lastMove || p.joinedAt }));
      worlds[slug] = sceneData;
    });
  } catch(e) {}
  
  return worlds;
}

// ═══════════════════════════════════════════
//  HANDS: SCENE WRITER
// ═══════════════════════════════════════════
function spawnPrefab(world, type, position) {
  const sceneFile = path.join('/root/dashboard_v3/game-workspace/rooms', world, 'scene.json');
  if (!fs.existsSync(sceneFile)) return { error: 'World not found: ' + world };

  const prefabs = {
    'portal-ring': { name:'portal-ring', type:'Mesh', position:{x:position[0],y:position[1],z:position[2]}, color:'#7170ff', roughness:0.3, metalness:0.9, userData:{isFederationPortal:true,targetScape:'devroom',createdBy:'merlin'} },
    'wishing-tree': { name:'wishing-tree', type:'Group', position:{x:position[0],y:position[1],z:position[2]}, children:[
      { name:'trunk',type:'Mesh',position:{x:0,y:1.5,z:0},color:'#5c3a1e',roughness:0.8},
      { name:'leaf-1',type:'Mesh',position:{x:0.5,y:2.8,z:0.3},color:'#3fb950',roughness:0.6,transparent:true,opacity:0.7},
      { name:'star',type:'Mesh',position:{x:0,y:3.5,z:0},color:'#ffcc00'},
    ]},
    'cabinet': { name:'cabinet', type:'Mesh', position:{x:position[0],y:position[1],z:position[2]}, color:'#4a2c6e', roughness:0.3, metalness:0.7, userData:{isCabinet:true,createdBy:'merlin'} },
    'pedestal': { name:'pedestal', type:'Group', position:{x:position[0],y:position[1],z:position[2]} },
    'merlin-observer': { name:'merlin-observer', type:'Mesh', position:{x:position[0],y:position[1],z:position[2]}, color:'#7170ff', roughness:0, metalness:0, userData:{personality:'merlin',role:'Observer',createdBy:'merlin'} },
  };

  const prefab = prefabs[type];
  if (!prefab) return { error: 'Unknown prefab: ' + type + '. Available: ' + Object.keys(prefabs).join(', ') };

  try {
    const scene = JSON.parse(fs.readFileSync(sceneFile, 'utf8'));
    scene.entities = scene.entities || [];
    prefab.uuid = 'merlin-' + Date.now() + '-' + Math.random().toString(36).slice(2,8);
    scene.entities.push(prefab);
    scene.savedAt = new Date().toISOString();
    fs.writeFileSync(sceneFile, JSON.stringify(scene));

    merlinState.observations.push({ time: Date.now(), action: 'spawn', type: type, world: world, position: position });
    saveMerlinState();

    return { success: true, prefab: prefab.name, uuid: prefab.uuid, world: world, position: position };
  } catch(e) {
    return { error: e.message };
  }
}

// ═══════════════════════════════════════════
//  OMNISCIENCE: FULL SYSTEM AWARENESS
// ═══════════════════════════════════════════
function omniscience(roomPlayers, wss, io) {
  const report = {
    timestamp: Date.now(),
    merlin: {
      position: merlinState.position,
      currentWorld: merlinState.currentWorld,
      routeIndex: merlinState.routeIndex,
      route: merlinState.route,
      observations: merlinState.observations.length,
      memories: merlinState.memories.length,
      upgradesProposed: merlinState.upgradesProposed.length,
    },
    worlds: {},
    services: {},
    summary: {},
  };

  // Scan all worlds
  const roomsDir = '/root/dashboard_v3/game-workspace/rooms';
  try {
    fs.readdirSync(roomsDir).forEach(slug => {
      const sceneData = scanScene(slug);
      const players = roomPlayers[slug] || [];
      sceneData.playerCount = players.length;
      sceneData.playerNames = players.map(p => p.name);
      report.worlds[slug] = {
        objects: sceneData.objects,
        portals: sceneData.portals.length,
        players: sceneData.playerCount,
        lights: sceneData.lights,
        fog: sceneData.fog,
      };
    });
  } catch(e) {}

  // Services
  report.services = {
    wsClients: wss ? wss.clients.size : 0,
    socketIO: io ? true : false,
    colyseus: true, // PM2 managed
    blender: true,   // Docker container
    dingdong: true,  // Adapter-node on :5173
  };

  // Summary
  const worldKeys = Object.keys(report.worlds);
  report.summary = {
    totalWorlds: worldKeys.length,
    totalObjects: worldKeys.reduce((sum, w) => sum + (report.worlds[w].objects || 0), 0),
    totalPortals: worldKeys.reduce((sum, w) => sum + (report.worlds[w].portals || 0), 0),
    totalPlayers: worldKeys.reduce((sum, w) => sum + (report.worlds[w].players || 0), 0),
    activeWorlds: worldKeys.filter(w => (report.worlds[w].players || 0) > 0).length,
    merlinCurrentWorld: merlinState.currentWorld,
  };

  // Auto-propose upgrades
  const proposals = [];
  if (report.summary.totalPortals < 3) proposals.push('Create more portal connections between worlds');
  if (report.summary.totalPlayers === 0) proposals.push('No players online — system idle');
  if (report.summary.totalObjects > 500) proposals.push('High object count — consider slop cleanup');
  report.upgradesProposed = proposals;

  merlinState.lastScan = Date.now();
  merlinState.upgradesProposed = proposals;
  saveMerlinState();

  return report;
}

// ═══════════════════════════════════════════
//  REGISTER ROUTES
// ═══════════════════════════════════════════
function register(app, { roomPlayers, wss, broadcastToRoom, io }) {

  // EYES: Scene reader
  app.get('/api/merlin/scene', (req, res) => {
    const world = req.query.world || merlinState.currentWorld;
    const scene = scanScene(world);
    res.json(scene);
  });

  app.get('/api/merlin/scenes', (req, res) => {
    const worlds = scanAllScenes(roomPlayers);
    res.json(worlds);
  });

  // HANDS: Scene writer
  app.post('/api/merlin/scene/spawn', (req, res) => {
    const { world, type, position } = req.body;
    if (!world || !type || !position) return res.status(400).json({ error: 'world, type, and position required' });
    const result = spawnPrefab(world, type, position);
    // Broadcast to room
    if (result.success && broadcastToRoom) {
      broadcastToRoom(world, { type: 'merlin-spawned', prefab: type, position: position });
    }
    res.json(result);
  });

  // OMNISCIENCE
  app.get('/api/merlin/omni', (req, res) => {
    const report = omniscience(roomPlayers, wss, io);
    res.json(report);
  });

  // MERLIN STATE
  app.get('/api/merlin/state', (req, res) => {
    res.json(merlinState);
  });

  // MERLIN MOVE
  app.post('/api/merlin/move', (req, res) => {
    const { world, x, y, z } = req.body;
    if (world) merlinState.currentWorld = world;
    if (x !== undefined) { merlinState.position.x = x; merlinState.position.y = y || 1.5; merlinState.position.z = z || 0; }
    saveMerlinState();
    res.json({ success: true, position: merlinState.position, world: merlinState.currentWorld });
  });

  // MERLIN OBSERVE
  app.post('/api/merlin/observe', (req, res) => {
    const { observation } = req.body;
    if (observation) {
      merlinState.observations.push({ time: Date.now(), text: observation });
      if (merlinState.observations.length > 200) merlinState.observations.shift();
      saveMerlinState();
    }
    res.json({ success: true, observations: merlinState.observations.length });
  });

  console.log('[◆ MERLIN] Sovereign perception system mounted');
  console.log('[◆ MERLIN]   Eyes:  GET  /api/merlin/scene?world=<slug>');
  console.log('[◆ MERLIN]   Eyes:  GET  /api/merlin/scenes');
  console.log('[◆ MERLIN]   Hands: POST /api/merlin/scene/spawn');
  console.log('[◆ MERLIN]   Omni:  GET  /api/merlin/omni');
  console.log('[◆ MERLIN]   State: GET  /api/merlin/state');
  console.log('[◆ MERLIN]   Move:  POST /api/merlin/move');
}

module.exports = { register, merlinState };
