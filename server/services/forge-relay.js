// ═══ FORGE RELAY — Multi-User Transform Sync ═══
// Relays forge-transform, forge-select, forge-chat, forge-cursors
// between clients viewing the same scene.
// Registered in server/index.js as: require('./services/forge-relay')(wss);

const FORGE_TYPES = ['forge-join', 'forge-transform', 'forge-select', 'forge-chat', 'forge-cursors', 'forge-avatar', 'forge-held', 'forge-portal'];

// Track which clients are in which scene
const sceneClients = {}; // { sceneId: Set<ws> }
const scenePortals = {}; // { sceneId: last forge-portal msg } — replayed to late-joiners so shared launcher objects persist
const clientScenes = new WeakMap(); // ws -> sceneId
const clientIds = new WeakMap(); // ws -> userId

// This listener is independent of handler.js's own message listener + rate
// limiter (a second EventEmitter listener sees every 'message' regardless of
// what the first one does) — so forge-* traffic needs its own cap or a
// client can spam forge-transform/forge-cursors and broadcast-amplify to
// every other viewer of the scene with zero throttle.
const FORGE_RATE_MAX = 120;   // per socket
const FORGE_RATE_WINDOW_MS = 10000;
const forgeRate = new WeakMap(); // ws -> timestamps[]

function overForgeLimit(ws) {
  const now = Date.now();
  const hits = (forgeRate.get(ws) || []).filter(t => now - t < FORGE_RATE_WINDOW_MS);
  hits.push(now);
  forgeRate.set(ws, hits);
  return hits.length > FORGE_RATE_MAX;
}

module.exports = function(wss) {
  // Add forge types to allowed list (done in handler.js ALLOWED_WS_TYPES)
  // We intercept via the wss connection handler

  wss.on('connection', (ws) => {
    ws._forgeReady = true;

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch(e) { return; }
      if (!msg || !msg.type || !FORGE_TYPES.includes(msg.type)) return;
      if (overForgeLimit(ws)) return;

      const sceneId = msg.sceneId;
      if (!sceneId) return;
      
      switch (msg.type) {
        case 'forge-join':
          // Track this client in the scene
          if (!sceneClients[sceneId]) sceneClients[sceneId] = new Set();
          sceneClients[sceneId].add(ws);
          clientScenes.set(ws, sceneId);
          clientIds.set(ws, msg.user || 'anon');
          
          // Send current users list
          const users = [];
          sceneClients[sceneId].forEach(c => {
            if (c !== ws && c.readyState === 1) {
              users.push({ id: clientIds.get(c) || 'anon', color: c._color || '#58a6ff' });
            }
          });
          ws.send(JSON.stringify({ type: 'forge-users', sceneId, users, count: sceneClients[sceneId].size }));
          
          // Notify others
          relayToScene(sceneId, ws, { type: 'forge-user-joined', sceneId, user: msg.user, color: msg.color });
          // Replay any shared launcher-object placement so the joiner sees it where it was left
          if (scenePortals[sceneId]) { try { ws.send(JSON.stringify(scenePortals[sceneId])); } catch (e) {} }
          break;
          
        case 'forge-transform':
        case 'forge-select':
        case 'forge-avatar':
        case 'forge-held':
          // Relay to all other clients in the same scene. forge-avatar = FX5 chosen avatar image;
          // forge-held = who's grabbing which piece (VR held-by glow).
          relayToScene(sceneId, ws, msg);
          break;

        case 'forge-portal':
          // shared launcher-object placement (the Devterm portal everyone can move together) —
          // remember the latest so a late-joiner gets it replayed on forge-join (session-persistent).
          scenePortals[sceneId] = { type: 'forge-portal', sceneId: sceneId, id: msg.id, pos: msg.pos };
          relayToScene(sceneId, ws, msg);
          break;
          
        case 'forge-chat':
          // Relay chat to all in scene
          relayToScene(sceneId, null, msg);
          break;
          
        case 'forge-cursors':
          // Collect all cursors and broadcast
          if (!sceneClients[sceneId]) return;
          const cursors = {};
          sceneClients[sceneId].forEach(c => {
            if (c._cursor && c.readyState === 1) {
              cursors[clientIds.get(c) || '?'] = c._cursor;
            }
          });
          // Store this client's cursor
          ws._cursor = { x: msg.x, y: msg.y, user: msg.user, color: msg.color };
          cursors[msg.user || clientIds.get(ws) || '?'] = ws._cursor;
          
          relayToScene(sceneId, null, { type: 'forge-cursors', sceneId, cursors });
          break;
      }
    });
    
    ws.on('close', () => {
      const sceneId = clientScenes.get(ws);
      if (sceneId && sceneClients[sceneId]) {
        sceneClients[sceneId].delete(ws);
        if (sceneClients[sceneId].size === 0) delete sceneClients[sceneId];
        relayToScene(sceneId, ws, { type: 'forge-user-left', sceneId, user: clientIds.get(ws) || 'anon' });
      }
      clientScenes.delete(ws);
      clientIds.delete(ws);
    });
  });
  
  console.log('[Forge] Multi-user relay active — ' + FORGE_TYPES.join(', '));
};

function relayToScene(sceneId, excludeWs, msg) {
  if (!sceneClients[sceneId]) return;
  const data = JSON.stringify(msg);
  sceneClients[sceneId].forEach(ws => {
    if (ws !== excludeWs && ws.readyState === 1) {
      try { ws.send(data); } catch(e) {}
    }
  });
}
