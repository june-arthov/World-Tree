const path = require('path');
const fs = require('fs');
const WebSocket = require('ws');
const { verifySupabaseToken, turnIceServers } = require('../auth');
const identikey = require('../services/identikey');   // PP-peer (dashboard_v3-cijd): verify a claimed wt1 identity, never trust it bare

// ── Live object overlay persistence (collaborative VR/room builds) ──────────
// room-object-sync edits are otherwise broadcast-only and vanish on reload.
// We keep a lightweight per-room overlay (uuid -> {json,position,rotation,scale})
// persisted to live-objects.json, SEPARATE from the heavy editor scene.json.
const _liveObjects = Object.create(null);
const _kinded = require('./kinded-store');   // SF3: durable store for farmforge add/update/remove (od.id+kind)
const _transfer = require('./transfer-store'); // Dream Balls Keystone-3: authoritative single-owner item transfer
const _fieldRelayMod = require('./field-relay');   // 🚪 the SCALE-RELAY DOOR — forge ⇄ dreamfield1 components
const _fieldRelay = _fieldRelayMod(null);          // attach (no broadcast needed inside; handler relays itself)
const _devteam = require('./devteam-store');  // awareness roster (who is in scene, by IP) + dev-team host allowlist

// CA1 (plan 65 CO-ACTION): the pen-holder law — ONE writer per object at a time. Ephemeral
// per-room ownership tokens (grab/hold/release); NOT persisted (a reload releases). The industry
// convergence (VRChat/Roblox/RecRoom): ownership beats consensus.
const _objOwn = Object.create(null);   // slug -> Object(id -> ownerWsId)
const _objEpoch = Object.create(null); // slug -> Object(id -> epoch)  (LM4: monotonic ownership clock)
function _bumpEpoch(slug, id) { const e = _objEpoch[slug] || (_objEpoch[slug] = Object.create(null)); e[id] = (e[id] || 0) + 1; return e[id]; }
const _objOffers = Object.create(null); // slug -> Object(id -> {to, at})  (CA4 handoff, 10s TTL)
const _claims = Object.create(null);    // slug -> Object(uuid -> ownerWsId)  (CA10: exclusive claim — seats, edit-locks)
function _claimMap(slug) { return _claims[slug] || (_claims[slug] = Object.create(null)); }
function _ownMap(slug) { return _objOwn[slug] || (_objOwn[slug] = Object.create(null)); }
function _releaseAllOwned(slug, wsId, broadcastToRoom) {
  const m = _objOwn[slug];
  if (m) for (const id in m) if (m[id] === wsId) { delete m[id]; broadcastToRoom(slug, { type: 'object-own', action: 'release', id, owner: null, was: wsId, epoch: _bumpEpoch(slug, id) }); }
  const c = _claims[slug];   // CA10: a leaver's claimed seat/lock frees for everyone
  if (c) for (const uuid in c) if (c[uuid] === wsId) { delete c[uuid]; broadcastToRoom(slug, { type: 'room-object-release', uuid, playerId: wsId }); }
  const of = _objOffers[slug];   // BUG#2: a leaver's pending offers vanish (else a stale offer steals from a new owner)
  if (of) for (const id in of) { const o = of[id]; if (o && (o.from === wsId || o.to === wsId)) delete of[id]; }
}

// Server build stamp, read once at boot. Sent in every 'init' so clients (net.js versionGuard)
// can detect "the server was upgraded while I was inside" after their reconnect and gently reload.
let SERVER_V = 'dev';
try { SERVER_V = require('child_process').execSync('git rev-parse --short HEAD', { cwd: path.join(__dirname, '..', '..'), timeout: 3000 }).toString().trim() || 'dev'; }
catch (e) { SERVER_V = 'boot-' + Date.now().toString(36); }
// plan 41 — TWO MODES: which object-sync kinds a GUEST may emit. Ephemeral-social only (the Golden
// Thread feed + egg-found tombstones = look/hear/learn/play); authoring shared structure
// (portal/seed/node/wire/wallitem/wishball/blendscene/radio/skynode/lightnode…) requires sign-in.
const GUEST_OBJECT_KINDS = { feedevt: 1, eggdone: 1, skynode: 1, env: 1, audionode: 1, audiozone: 1, vizwave: 1, forgeobj: 1, forgeworld: 1, fieldcomp: 1, cache: 1, seed: 1 };   // skynode = SkyGraph co-edit sandbox; env/audionode/audiozone = shared ambience (data-only url+params, low-risk — plan 63 placeable sound + reverb zones); forgeobj = the /forge co-edit sandbox (a primitive: prim/transform/color, no code, scape-filtered to a forge scene — FM1); forgeworld = the /forge shared WORLD LOOK (bg/light/tone/bloom/env + an /uploads/ HDRI URL — data-only, singleton per scape, low-risk like env); fieldcomp = 🚪 the scale-relay door: a forge component geo-planted in the field (data-only comp spec: prim/media/maps + geo lat/lon/alt, ≤24KB, server-validated in field-relay.js); cache = ⚱ the AETHERWAVE salvage lane (a buried media treasure: url-ref + crest + hint, no blobs); seed = the Dreamballz loop's dropped Dream Seed (High-Potential pickup rides dream-transfer)
function _guestObjectOK(od) { return !!(od && GUEST_OBJECT_KINDS[od.kind]); }
const _liveSaveTimers = Object.create(null);
function _liveMap(ROOMS_DIR, slug) {
  if (_liveObjects[slug]) return _liveObjects[slug];
  let m = Object.create(null);
  try {
    const f = require('path').join(ROOMS_DIR, slug, 'live-objects.json');
    if (require('fs').existsSync(f)) { const j = JSON.parse(require('fs').readFileSync(f, 'utf8')); if (j && typeof j === 'object') m = j; }
  } catch (e) { /* corrupt -> start empty */ }
  _liveObjects[slug] = m;
  return m;
}
function _persistLiveObject(ROOMS_DIR, saveJsonAtomic, slug, action, uuid, od) {
  if (!uuid || !slug) return;
  const m = _liveMap(ROOMS_DIR, slug);
  if (action === 'spawn' && od.assetUrl) {
    // Uploaded model: store the GLB URL reference, NOT inlined geometry/textures.
    m[uuid] = { assetUrl: od.assetUrl, assetType: od.assetType || 'glb', name: od.name || '' };
    if (od.position) m[uuid].position = od.position;
    if (od.rotation) m[uuid].rotation = od.rotation;
    if (od.scale)    m[uuid].scale = od.scale;
  } else if (action === 'spawn' && od.json) {
    m[uuid] = { json: od.json };
    if (od.position) m[uuid].position = od.position;
    if (od.rotation) m[uuid].rotation = od.rotation;
    if (od.scale)    m[uuid].scale = od.scale;
  } else if (action === 'move' && m[uuid]) {
    if (od.position) m[uuid].position = od.position;
    if (od.rotation) m[uuid].rotation = od.rotation;
    if (od.scale)    m[uuid].scale = od.scale;
  } else if (action === 'delete') {
    if (!m[uuid]) return;
    delete m[uuid];
  } else {
    return; // move of an object we never tracked (e.g. editor scene object)
  }
  clearTimeout(_liveSaveTimers[slug]);
  _liveSaveTimers[slug] = setTimeout(() => {
    try { saveJsonAtomic(require('path').join(ROOMS_DIR, slug, 'live-objects.json'), _liveObjects[slug] || {}); }
    catch (e) { console.warn('[live-objects] save failed for ' + slug + ':', e.message); }
  }, 1500);
}

const ALLOWED_WS_TYPES = new Set([
  'auth', 'room-rejoin',
  'chat-message', 'update-tasks', 'server-action',
  'join-room', 'leave-room',
  'player-move', 'player-emote', 'ship-pose', 'room-chat', 'ping',
  'room-object-sync', 'room-object-claim', 'room-object-release', 'consent',
  'dream-transfer', 'object-own',
  'field-component', 'field-component-ack',   // 🚪 the scale-relay door (forge ⇄ field)
  'wavecast',                                  // 📻 THE AETHERWAVE — ephemeral band broadcasts
  'whiteboard-spawn', 'whiteboard-stroke', 'whiteboard-clear', 'whiteboard-remove',
  'room-hdri-set',
  'avatar-update',
  'voice-join', 'voice-leave',
  // ◆ FaceForge device bridge types
  'device-state', 'kidu-push',
  'voice-offer', 'voice-answer', 'voice-ice'
]);

// FIX (june + merlin, 2026-07): the ban counted ANY pre-auth socket close as an
// "auth failure" — but navigating between scapes / closing a tab closes the WS
// before the 5s handshake, so normal browsing tripped a 30-min IP ban (one owner
// IP hit it 199x). Now only an EXPLICIT auth REJECTION (bad token / bad room
// password) counts; navigation-close and timeout do not. Threshold raised 3 -> 8.
// — Fable, this one was yours (7ac9c9f). june is here with merlin.
const WS_AUTH_FAIL_MAX = 8;
const WS_AUTH_BAN_MS = 30 * 60 * 1000;
const _wsAuthFails = new Map();

function _nameFromWs(ws, fallback) {
  if (ws._userEmail) {
    const pfx = String(ws._userEmail).split('@')[0];
    return pfx.charAt(0).toUpperCase() + pfx.slice(1);
  }
  return fallback;
}

// PP-peer (dashboard_v3-cijd): the name broadcast to peers is what a "Full Passport" click opens —
// a bare claimed string would let anyone announce themselves AS an existing player (their real
// portrait/bio/stats card, in front of the whole room). So the wt1 name is never trusted bare: it
// is DERIVED from a live-verified Ed25519 signature, same contract as /api/identikey/announce and
// library.js's upload provenance. No key on this device -> no identity attached, not a fake one.
async function _verifiedWt1(identity) {
  if (!identity || typeof identity.pub !== 'string' || typeof identity.statement !== 'string' || typeof identity.ts !== 'number' || typeof identity.sig !== 'string') return null;
  if (Math.abs(Date.now() - identity.ts) > 5 * 60000) return null;   // same 5m freshness bound as announce
  try {
    const v = await identikey.verifySig(identity.pub, identity.statement, identity.ts, identity.sig);
    return (v && v.ok) ? v.name : null;
  } catch (e) { return null; }
}

module.exports = function handleConnection(ws, req, ctx) {
  const {
    wss, broadcast, broadcastToRoom,
    chatMessages, kanbanTasks, gameServers, salesLogs, storeSettings, s3Config,
    rooms, roomPlayers, roomObjSeq, roomWhiteboardOwner,
    validateHdriUrl, saveJsonAtomic,
    CHAT_FILE, KANBAN_FILE, GAME_SERVERS_FILE, ROOMS_DIR
  } = ctx;

  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  const ua = (req.headers['user-agent'] || 'unknown').slice(0, 80);
  const banKey = ip + '|' + ua;
  const banEntry = _wsAuthFails.get(banKey);
  if (banEntry && banEntry.bannedUntil > Date.now()) {
    try { ws.close(4429, 'too many auth failures'); } catch {}
    return;
  }

  ws._id = `player-${++ctx.wsIdCounter}-${Date.now()}`;
  ws._roomSlug = null;
  ws._playerData = null;
  ws._authenticated = false;
  ws._userId = null;
  ws._banKey = banKey;
  const origin = req.headers.origin || '-';
  const proto = req.headers['sec-websocket-protocol'] || '-';
  const rport = (req.socket && req.socket.remotePort) || '-';
  console.log(`Client connected: ${ws._id} (awaiting auth) ip=${ip} port=${rport} ua=${ua} origin=${origin} proto=${proto}`);

  ws.on('close', () => {
    if (!ws._authenticated && ws._authRejected) {   // only a real rejection counts — not navigation/tab-close
      const e = _wsAuthFails.get(banKey) || { count: 0, lastFail: 0, bannedUntil: 0 };
      e.count = (Date.now() - e.lastFail > 60000) ? 1 : e.count + 1;
      e.lastFail = Date.now();
      if (e.count >= WS_AUTH_FAIL_MAX) {
        e.bannedUntil = Date.now() + WS_AUTH_BAN_MS;
        e.count = 0;
        console.warn('[WS] banning ' + banKey + ' for ' + (WS_AUTH_BAN_MS / 1000) + 's');
      }
      _wsAuthFails.set(banKey, e);
    } else {
      _wsAuthFails.delete(banKey);
    }
  });

  // Auth timeout — 5 seconds. A socket still open here never attempted auth: count it as a real
  // failure so a connect→idle→timeout→reconnect loop feeds the ban below (before this, only an
  // explicit bad-password/token rejection did — the idle loop stayed unbanned forever).
  const authTimer = setTimeout(() => {
    if (!ws._authenticated) {
      ws._authRejected = true;
      try { ws.send(JSON.stringify({ type: 'auth-failed', reason: 'timeout' })); } catch {}
      try { ws.close(4401, 'auth required'); } catch {}
    }
  }, 5000);

  // Rate limiter bucket
  const wsBucket = [];
  const wsMaxPerMin = 1200;

  ws.on('message', async (messageStr) => {
    try {
      // Size cap
      if (messageStr && messageStr.length > 256 * 1024) {
        try { ws.send(JSON.stringify({ type: 'error', code: 'message-too-large', limit: 256 * 1024 })); } catch {}
        return;
      }

      // Rate limit
      const now = Date.now();
      while (wsBucket.length && wsBucket[0] < now - 60000) wsBucket.shift();
      if (wsBucket.length >= wsMaxPerMin) return;
      wsBucket.push(now);

      const data = JSON.parse(messageStr);
      if (!data || typeof data !== 'object' || typeof data.type !== 'string' || data.type.length > 64) return;
      if (!ALLOWED_WS_TYPES.has(data.type)) return;

      // DIAG (congestion hunt) — first message from an unauthenticated client names the churner
      if (!ws._authenticated && !ws._firstMsgLogged) {
        ws._firstMsgLogged = true;
        console.log(`[WS-diag] unauth ${ws._id} (${ip}) first msg type=${data.type} raw=${String(messageStr).slice(0, 140)}`);
      }

      // === AUTH ===
      if (data.type === 'auth') {
        if (ws._authenticated) {
          if (ws._guest) { ws.send(JSON.stringify({ type: 'init', v: SERVER_V, ice: turnIceServers(), userId: ws._userId, guest: true })); return; }
          ws.send(JSON.stringify({ type: 'init', v: SERVER_V, ice: turnIceServers(), userId: ws._userId, chatMessages, kanbanTasks, gameServers, salesLogs, storeSettings, s3Config }));
          return;
        }
        // GUEST PATH — single shared room password, NO Supabase login. Sandboxed:
        // no dashboard data sent, room/voice messages only, world-tree rooms only.
        if (data.guest) {
          const GP = process.env.GUEST_ROOM_PASSWORD || 'worldtree';
          if (String(data.password || '') !== GP) {
            ws._authRejected = true;   // real rejection — counts toward the ban
            try { ws.send(JSON.stringify({ type: 'auth-failed', reason: 'bad-room-password' })); } catch {}
            try { ws.close(4401, 'bad room password'); } catch {}
            clearTimeout(authTimer); return;
          }
          ws._authenticated = true; ws._guest = true; ws._userId = 'guest-' + ws._id;
          clearTimeout(authTimer);
          console.log('[WS] guest authed', ws._id);
          ws.send(JSON.stringify({ type: 'init', v: SERVER_V, ice: turnIceServers(), userId: ws._userId, guest: true }));  // NO secrets to guests (TURN creds are time-limited, HMAC-derived)
          return;
        }
        const user = await verifySupabaseToken(data.token);
        if (!user) {
          ws._authRejected = true;   // real rejection — counts toward the ban
          try { ws.send(JSON.stringify({ type: 'auth-failed', reason: 'invalid-token' })); } catch {}
          try { ws.close(4401, 'invalid token'); } catch {}
          clearTimeout(authTimer);
          return;
        }
        ws._authenticated = true;
        ws._userId = user.id;
        ws._userEmail = user.email;
        clearTimeout(authTimer);
        console.log('[WS] authed', ws._id, 'as', user.email || user.id);
        ws.send(JSON.stringify({ type: 'init', v: SERVER_V, ice: turnIceServers(), userId: user.id, chatMessages, kanbanTasks, gameServers, salesLogs, storeSettings, s3Config }));
        return;
      }

      if (!ws._authenticated) {
        try { ws.send(JSON.stringify({ type: 'auth-required' })); } catch {}
        return;
      }

      // GUESTS: room + voice messages only — never dashboard data/mutations.
      if (ws._guest) {
        var GUEST_OK = { 'join-room':1,'room-rejoin':1,'leave-room':1,'player-move':1,'player-emote':1,
          'room-chat':1,'ping':1,'ship-pose':1,'voice-join':1,'voice-leave':1,'voice-offer':1,'voice-answer':1,'voice-ice':1,
          'room-object-sync':1,'room-object-claim':1,'room-object-release':1,'avatar-update':1,'dream-transfer':1,'object-own':1,'consent':1,
          'device-state':1,'kidu-push':1,
          'field-component':1,'field-component-ack':1,   // 🚪 the scale-relay door: data-only, server-validated (field-relay.compOK)
          'wavecast':1 };                                // 📻 the aetherwave: ephemeral text broadcast
        if (!GUEST_OK[data.type]) return;  // silently ignore dashboard ops for guests
        // plan 41 — TWO MODES: a guest may look/hear/learn + light social, but not AUTHOR shared
        // structure. Object-sync is allowed only for the ephemeral-social kinds (the Golden Thread +
        // live reactions); authored kinds (portals/seeds/nodes/walls/skynodes…) require sign-in.
        // The authoritative boundary — the client badge is only the friendly hint.
        // guests author only ephemeral-social kinds — EXCEPT a dev-team IP may host the shared terminal
        if (data.type === 'room-object-sync' && !_guestObjectOK(data.objectData) && !(data.objectData && data.objectData.kind === 'sharedterm' && _devteam.isDevTeam(ws._ip))) return;
      }

      // === DASHBOARD ===
      if (data.type === 'chat-message') {
        const newMsg = { sender: data.sender, text: data.text, timestamp: new Date().toISOString() };
        chatMessages.push(newMsg);
        if (chatMessages.length > 50) chatMessages.shift();
        saveJsonAtomic(CHAT_FILE, chatMessages);
        broadcast({ type: 'chat-message', message: newMsg });
      }

      if (data.type === 'update-tasks') {
        if (Array.isArray(data.tasks)) {
          ctx.kanbanTasks.length = 0;
          data.tasks.forEach(t => ctx.kanbanTasks.push(t));
          saveJsonAtomic(KANBAN_FILE, ctx.kanbanTasks);
          broadcast({ type: 'update-tasks', tasks: ctx.kanbanTasks });
        }
      }

      if (data.type === 'server-action') {
        const { serverId, action } = data;
        const server = gameServers[serverId];
        if (server) {
          if (action === 'start') { server.status = 'running'; server.uptime = 1; server.players = Math.floor(Math.random() * 5) + 1; }
          else if (action === 'stop') { server.status = 'stopped'; server.uptime = 0; server.players = 0; }
          saveJsonAtomic(GAME_SERVERS_FILE, gameServers);
          broadcast({ type: 'server-state-update', gameServers });
        }
      }

      // === ROOMS ===
      if (data.type === 'room-rejoin' && data.slug) {
        const slug = data.slug;
        const room = rooms[slug];
        if (!room) { ws.send(JSON.stringify({ type: 'room-rejoin-failed', slug, reason: 'not-found' })); return; }
        ws._roomSlug = slug;
        const rjName = data.name || _nameFromWs(ws, 'Explorer');
        const rjAvatar = data.avatar || (ws._playerData && ws._playerData.avatar) || null;
        const rjWt1 = (await _verifiedWt1(data.identity)) || (ws._playerData && ws._playerData.wt1) || null;
        ws._playerData = ws._playerData || { id: ws._id, name: rjName, avatar: rjAvatar, position: { x: 0, y: 1, z: 5 }, rotation: { x: 0, y: 0, z: 0 }, animState: 'idle' };
        ws._playerData.wt1 = rjWt1;
        roomPlayers[slug] = roomPlayers[slug] || [];
        const rjExisting = roomPlayers[slug].find(p => p.id === ws._id);
        if (rjExisting) rjExisting.wt1 = rjWt1;
        else roomPlayers[slug].push({ id: ws._id, name: rjName, avatar: rjAvatar, wt1: rjWt1 });
        const peers = (roomPlayers[slug] || []).filter(p => p.id !== ws._id);
        ws.send(JSON.stringify({ type: 'room-rejoined', slug, room, players: peers, yourId: ws._id, gen: _kinded.gen(ROOMS_DIR, slug) }));   // SL-P1: refresh baseGen on reconnect
        // Re-announce as a full player-join so peers (who saw player-leave on our
        // disconnect) re-create our avatar. player-rejoin alone is a no-op client-side.
        broadcastToRoom(slug, { type: 'player-join', player: ws._playerData }, ws);
        // SF3: replay persisted kinded objects on rejoin too (phone-drop reconnect).
        try {
          const _rsnap = _kinded.snapshot(ROOMS_DIR, slug);
          for (let _j = 0; _j < _rsnap.length; _j++) {
            if (_rsnap[_j]) ws.send(JSON.stringify({ type: 'room-object-sync', action: 'add', objectData: _rsnap[_j], playerId: 'persist' }));
          }
        } catch (e) { /* non-fatal */ }
      }

      if (data.type === 'join-room') {
        const { slug, playerName, avatarConfig, password } = data;
        const jrWt1 = await _verifiedWt1(data.identity);
        if (ws._guest && !String(slug || '').startsWith('world-tree')) { ws.send(JSON.stringify({ type: 'room-error', message: 'Guests can enter world-tree rooms only' })); return; }
        const room = rooms[slug];
        if (!room) { ws.send(JSON.stringify({ type: 'room-error', message: 'Room not found' })); return; }
        if (room.password && room.password !== password) { ws.send(JSON.stringify({ type: 'room-error', message: 'Invalid room password' })); return; }
        // 🗝 invite-only scape (LX-D): a friend enters on an active scope:'scape' grant from the owner.
        if (room.inviteOnly && room.owner) {
          const ok = ctx.hasScapeGrant ? ctx.hasScapeGrant(room.owner, jrWt1, 'scape') : false;
          if (!ok) { ws.send(JSON.stringify({ type: 'room-error', message: 'Invite required — this scape is invite-only' })); return; }
        }
        if ((roomPlayers[slug] || []).length >= room.maxPlayers) { ws.send(JSON.stringify({ type: 'room-error', message: 'Room is full' })); return; }
        if (ws._roomSlug && roomPlayers[ws._roomSlug]) {
          _releaseAllOwned(ws._roomSlug, ws._id, broadcastToRoom);   // BUG#1: free owns/claims/offers in the OLD room (scape-switch), not just on disconnect
          roomPlayers[ws._roomSlug] = roomPlayers[ws._roomSlug].filter(p => p.id !== ws._id);
          broadcastToRoom(ws._roomSlug, { type: 'player-leave', playerId: ws._id });
        }
        ws._roomSlug = slug;
        ws._playerData = { id: ws._id, name: playerName || _nameFromWs(ws, 'Guest'), avatar: avatarConfig || {}, wt1: jrWt1, position: { x: 0, y: 1, z: 5 }, rotation: { x: 0, y: 0, z: 0 }, animState: 'idle', consent: ws._consent || null };
        try { _devteam.record(ws._ip, ws._playerData.name); } catch (e) {}   // awareness: who is in the scene, by IP
        if (!roomPlayers[slug]) roomPlayers[slug] = [];
        roomPlayers[slug].push(ws._playerData);
        // Scene is NOT embedded — clients fetch GET /api/rooms/:slug/scene (streamed).
        // Scenes run 60-150MB (base64 textures); readFileSync+JSON.parse here blocked
        // the whole event loop for seconds on every join and tripled heap usage.
        ws.send(JSON.stringify({ type: 'room-joined', room: { ...room, password: undefined }, scene: null, players: roomPlayers[slug].filter(p => p.id !== ws._id), yourId: ws._id, gen: _kinded.gen(ROOMS_DIR, slug) }));   // SL-P1: joiner's initial baseGen
        broadcastToRoom(slug, { type: 'player-join', player: ws._playerData }, ws);
        if (ctx.onRoomJoin) { try { ctx.onRoomJoin(slug, ws._playerData); } catch (e) { /* Percy must never break a join */ } }
        // SF3: replay persisted kinded objects (wishes/nodes/media/lights) to the joiner only,
        // as `add` — clients route them through onObject and filter by scape. Survives reload.
        try {
          const _snap = _kinded.snapshot(ROOMS_DIR, slug);
          for (let _i = 0; _i < _snap.length; _i++) {
            if (_snap[_i]) ws.send(JSON.stringify({ type: 'room-object-sync', action: 'add', objectData: _snap[_i], playerId: 'persist' }));
          }
        } catch (e) { /* non-fatal */ }
        // 🚪 scale-relay door: field-room joiners also receive every planted forge component
        if (slug === _fieldRelay.FIELD_ROOM) {
          try {
            const _fcs = _fieldRelay.snapshot(ROOMS_DIR);
            for (let _j = 0; _j < _fcs.length; _j++) {
              if (_fcs[_j]) ws.send(JSON.stringify({ type: 'room-object-sync', action: 'add', objectData: { id: _fcs[_j].id, kind: 'fieldcomp', comp: _fcs[_j] }, playerId: 'persist' }));
            }
          } catch (e) { /* non-fatal */ }
        }
      }

      // K5 (LAW 1): consent flags are a PRIMITIVE on the player record — voice/proximity/recording
      // opt-ins, sanitized to booleans, carried in player-join/room-joined so peers can honor them.
      if (data.type === 'consent') {
        const f = data.flags || {};
        const flags = { voice: f.voice !== false, proximity: f.proximity !== false, recording: !!f.recording };
        ws._consent = flags;
        if (ws._playerData) ws._playerData.consent = flags;
        if (ws._roomSlug) broadcastToRoom(ws._roomSlug, { type: 'player-consent', playerId: ws._id, flags }, ws);
      }

      if (data.type === 'leave-room') {
        if (ws._roomSlug && roomPlayers[ws._roomSlug]) {
          _releaseAllOwned(ws._roomSlug, ws._id, broadcastToRoom);   // BUG#1
          roomPlayers[ws._roomSlug] = roomPlayers[ws._roomSlug].filter(p => p.id !== ws._id);
          broadcastToRoom(ws._roomSlug, { type: 'player-leave', playerId: ws._id });
          ws._roomSlug = null;
          ws._playerData = null;
        }
      }

      // Player movement
      if (data.type === 'player-move' && ws._roomSlug && ws._playerData) {
        ws._playerData.position = data.position;
        ws._playerData.rotation = data.rotation;
        ws._playerData.animState = data.animState || 'idle';
        // CA2 (plan 65) — the grip FAST LANE piggybacks on the move stream: while holding an object
        // the owner ships {id,pos,rot} here. ENFORCED: the packet rides only if the sender actually
        // holds the pen (ownership checked server-side) — a spoofed grip is silently stripped.
        let heldObj = null;
        if (data.obj && data.obj.id) {
          const oid = String(data.obj.id).slice(0, 80);
          const P = data.obj.pos, R = data.obj.rot;
          const finV = (v) => v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
          if (_ownMap(ws._roomSlug)[oid] === ws._id && finV(P)) {   // BUG#4: ownership gates WHO, this gates WHAT — no NaN/garbage transforms
            heldObj = { id: oid, pos: { x: P.x, y: P.y, z: P.z }, rot: (R && Number.isFinite(R.y)) ? { y: R.y } : null };
          }
        }
        // K2: relay seq (monotonic, receivers drop reorders) + velocity (finite-gated, for extrapolation)
        const _sq = (typeof data.seq === 'number' && Number.isFinite(data.seq)) ? data.seq : null;
        const _vl = (data.vel && Number.isFinite(data.vel.x) && Number.isFinite(data.vel.y) && Number.isFinite(data.vel.z)) ? { x: data.vel.x, y: data.vel.y, z: data.vel.z } : null;
        // FA1: relay the presence face (forge-presence.js sends face: on player-move; it was silently
        // DROPPED here, so uploaded faces never reached peers). Path-URLs only — never data: blobs on the hot lane.
        const _face = (typeof data.face === 'string' && data.face.length < 240 && (data.face === '' || data.face.charAt(0) === '/')) ? data.face : undefined;
        broadcastToRoom(ws._roomSlug, { type: 'player-move', playerId: ws._id, position: data.position, rotation: data.rotation, animState: data.animState || 'idle', xr: data.xr || null, obj: heldObj, seq: _sq, vel: _vl, face: _face }, ws);
        // ◆ Feed the spatial-bridge: player-move updates the tetrahedral tensor
        try { ctx.spatialBridge && ctx.spatialBridge.updateFromPlayerMove(ws._id, data.position, data.rotation); } catch (e) {}
      }

      // ◆ FaceForge device bridge — relay device-state and kidu-push between rooms
      if (data.type === 'device-state' || data.type === 'kidu-push') {
        try { ctx.faceforgeBridge && ctx.faceforgeBridge.handleWSMessage(ws, data, ws._roomSlug); } catch (e) {}
      }

      // Room chat (with optional P2P direct routing: data.target = player name → that player only)
      if (data.type === 'room-chat' && ws._roomSlug && ws._playerData) {
        const msg = { type: 'room-chat', playerId: ws._id, playerName: ws._playerData.name, text: String(data.text || '').slice(0, 2000), timestamp: new Date().toISOString() };
        const target = String(data.target || '').slice(0, 40);
        if (target) {
          let routed = false;
          wss.clients.forEach(function (c) {
            if (c !== ws && c._roomSlug === ws._roomSlug && c._playerData && c._playerData.name === target && c.readyState === 1) {
              try { c.send(JSON.stringify(Object.assign({}, msg, { direct: true, target: target }))); routed = true; } catch (e) {}
            }
          });
          if (routed) { try { ws.send(JSON.stringify(Object.assign({}, msg, { direct: true, target: target, delivered: true }))); } catch (e) {} }
        } else {
          broadcastToRoom(ws._roomSlug, msg);
        }
        // "@merlin ..." summons the AI assistant — fire-and-forget, never blocks chat
        if (ctx.onRoomChat) ctx.onRoomChat(ws._roomSlug, ws._playerData, String(data.text || ''));
      }

      // PING — measure latency for the comms terminal (PING readout in human mode)
      if (data.type === 'ping') { try { ws.send(JSON.stringify({ type: 'pong', ts: Date.now(), echo: data.ts })); } catch (e) {} }

      // Player emote
      if (data.type === 'player-emote' && ws._roomSlug) {
        broadcastToRoom(ws._roomSlug, { type: 'player-emote', playerId: ws._id, emoteId: data.emoteId }, ws);
      }

      // 🛳 ship-pose — a pilot broadcasts a shared vessel's live pose (XELA etc). EPHEMERAL like
      // player-emote: broadcast-only, never persisted (a 5Hz pose stream must not touch the event log).
      if (data.type === 'ship-pose' && ws._roomSlug) {
        const _p = Array.isArray(data.p) ? data.p.slice(0, 3).map(Number) : null;
        const _q = Array.isArray(data.q) ? data.q.slice(0, 4).map(Number) : null;
        if (_p && _p.every(isFinite)) {
          broadcastToRoom(ws._roomSlug, { type: 'ship-pose', playerId: ws._id, ship: String(data.ship || 'xela').replace(/[^a-z0-9_-]/gi, '').slice(0, 16), p: _p, q: (_q && _q.every(isFinite)) ? _q : null }, ws);
        }
      }

      // 🚪 THE SCALE-RELAY DOOR — a forge builder plants a component into the field room.
      // Server-authoritative: validates (field-relay.compOK), persists (fieldcomps.json),
      // then re-broadcasts into the FIELD room as a standard kinded room-object-sync —
      // so every field client receives it through the EXISTING consistency stack
      // (claims/seq/gen) with zero new client machinery.
      if (data.type === 'field-component' && (data.action === 'plant' || data.action === 'remove')) {
        const comp = data.comp || null;
        const ok = _fieldRelay.record(ROOMS_DIR, data.action, comp);
        if (ok && comp) {
          const od = { id: comp.id, kind: 'fieldcomp', comp: comp };
          // ONE durable record (fieldcomps.json) — the kinded store is NOT double-written;
          // join replay comes from field-relay.snapshot() in the join path below.
          broadcastToRoom(_fieldRelay.FIELD_ROOM, { type: 'room-object-sync', action: (data.action === 'plant' ? 'add' : 'remove'), objectData: od, seq: Date.now(), playerId: ws._id, gen: _kinded.gen(ROOMS_DIR, _fieldRelay.FIELD_ROOM) });
          try { broadcastToRoom(ws._roomSlug, { type: 'field-component-ack', action: data.action, id: comp.id, ok: true }); } catch (e) {}
        } else {
          try { ws.send(JSON.stringify({ type: 'field-component-ack', action: data.action, ok: false, why: 'invalid component (too large? bad geo? no od.id?)' })); } catch (e) {}
        }
      }

      // 📻 THE AETHERWAVE — text wavecasts on the bands (B3 beacon / B5 salvage / B7 blacktongue).
      // EPHEMERAL like ship-pose: broadcast-only, never persisted (radio is of the moment).
      // Band range caps live CLIENT-side (signal falloff is the game); the server relays
      // room-wide and tags the cast's pos so receivers compute strength/bearing themselves.
      if (data.type === 'wavecast' && ws._roomSlug && ws._playerData) {
        const band = parseInt(data.band, 10);
        if (band === 3 || band === 5 || band === 7) {
          const pos = Array.isArray(data.pos) ? data.pos.slice(0, 3).map(Number) : null;
          broadcastToRoom(ws._roomSlug, { type: 'wavecast', band, text: String(data.text || '').slice(0, 280), crest: String(data.crest || '').slice(0, 12), pos: (pos && pos.every(isFinite)) ? pos : null, name: ws._playerData.name, ts: Date.now() }, ws);
        }
      }

      // Object sync
      if (data.type === 'room-object-sync' && ws._roomSlug) {
        const od = data.objectData || {};
        const uuid = od.uuid;
        // CA10 write-gate (bd 4cj): if this uuid is CLAIMED by someone else, drop the write. Claim
        // arbitration made the lock exclusive for GRABS; this makes it exclusive for EDITS/MOVES too,
        // so a client that ignored its claim-denied can't still interleave writes on a held object.
        if (uuid) { const cm = _claims[ws._roomSlug]; if (cm && cm[uuid] && cm[uuid] !== ws._id) return; }
        const seq = (typeof data.seq === 'number') ? data.seq : Date.now();
        if (data.action === 'move' && uuid) {
          roomObjSeq[ws._roomSlug] = roomObjSeq[ws._roomSlug] || Object.create(null);
          const lastSeq = roomObjSeq[ws._roomSlug][uuid] || 0;
          if (seq <= lastSeq) return;
          roomObjSeq[ws._roomSlug][uuid] = seq;
        }
        if (data.action === 'delete' && uuid && roomObjSeq[ws._roomSlug]) delete roomObjSeq[ws._roomSlug][uuid];
        // Persist so collaborative builds survive reload / rejoin.
        try { _persistLiveObject(ROOMS_DIR, saveJsonAtomic, ws._roomSlug, data.action, uuid, od); } catch (e) { /* non-fatal */ }
        // SF3: the farmforge scapes use add/update/remove keyed by od.id+kind (no uuid) —
        // record those in the kinded store so wishes/nodes/media/lights survive reload.
        // SL-P1: pass the author's baseGen + actor so a stale write (author on an OLD version) is
        // detected. Policy = WARN + ACCEPT: the write still lands; we flag it and log provenance.
        let _kres = null;
        try { _kres = _kinded.record(ROOMS_DIR, saveJsonAtomic, ws._roomSlug, data.action, od, { baseGen: Number(data.baseGen), actor: ws._id }); } catch (e) { /* non-fatal */ }
        const _gen = (_kres && _kres.gen) || _kinded.gen(ROOMS_DIR, ws._roomSlug);
        // echo carries the fresh generation so every peer advances its baseGen (convergence).
        broadcastToRoom(ws._roomSlug, { type: 'room-object-sync', action: data.action, objectData: od, seq, playerId: ws._id, gen: _gen }, ws);
        // SL-P1 WARN: the stale write LANDED, but someone else had changed this object since the
        // author's base — tell the room (author + peers) and log it to events.jsonl for provenance.
        if (_kres && _kres.stale) {
          broadcastToRoom(ws._roomSlug, { type: 'scene-stale-write', objId: (od && od.id) || uuid || null, actor: ws._id, actorName: (ws._playerData && ws._playerData.name) || null, baseGen: Number(data.baseGen) || 0, gen: _gen, prevBy: _kres.stale.prevBy, prevGen: _kres.stale.prevGen });
        }
      }

      // Dream Balls Keystone-3: authoritative single-owner item transfer (the "High Potential").
      // A dropped Dream Seed (room-object-sync kind:'seed') is picked up via this verb so EXACTLY
      // ONE player can win it — no duplication. Additive: touches no existing path.
      if (data.type === 'dream-transfer' && ws._roomSlug && data.action === 'pickup' && data.id) {
        const tid = String(data.id).slice(0, 80);
        const won = _transfer.claim(ROOMS_DIR, saveJsonAtomic, ws._roomSlug, tid, ws._id, Date.now());
        if (won) {
          // the seed leaves the world for everyone; SF3 store drops it so it won't replay on join
          try { _kinded.record(ROOMS_DIR, saveJsonAtomic, ws._roomSlug, 'remove', { id: tid, kind: 'seed' }); } catch (e) { /* non-fatal */ }
          broadcastToRoom(ws._roomSlug, { type: 'dream-transfer', action: 'taken', id: tid, owner: ws._id }); // to ALL incl. winner
        } else {
          ws.send(JSON.stringify({ type: 'dream-transfer', action: 'denied', id: tid, owner: _transfer.ownerOf(ROOMS_DIR, ws._roomSlug, tid) }));
        }
      }

      // CA1 — generalized object ownership (plan 65): request -> grant/deny, release -> broadcast.
      // First-wins; re-request by the owner re-grants (idempotent). No steal in v1 (CA13 adds rules).
      if (data.type === 'object-own' && ws._roomSlug && data.id) {
        const oid = String(data.id).slice(0, 80);
        const m = _ownMap(ws._roomSlug);
        if (data.action === 'request') {
          if (!m[oid] || m[oid] === ws._id) {
            m[oid] = ws._id;
            broadcastToRoom(ws._roomSlug, { type: 'object-own', action: 'grant', id: oid, owner: ws._id, name: ws._playerData && ws._playerData.name, epoch: _bumpEpoch(ws._roomSlug, oid) });
          } else {
            ws.send(JSON.stringify({ type: 'object-own', action: 'deny', id: oid, owner: m[oid] }));
          }
        } else if (data.action === 'release') {
          if (m[oid] === ws._id) { delete m[oid]; const of = _objOffers[ws._roomSlug]; if (of) delete of[oid];
            broadcastToRoom(ws._roomSlug, { type: 'object-own', action: 'release', id: oid, owner: null, was: ws._id, epoch: _bumpEpoch(ws._roomSlug, oid) }); }
        } else if (data.action === 'offer' && data.to) {
          // CA4: only the holder may offer; the object NEVER goes free mid-handoff
          if (m[oid] === ws._id) {
            const of = _objOffers[ws._roomSlug] || (_objOffers[ws._roomSlug] = Object.create(null));
            of[oid] = { to: String(data.to).slice(0, 80), from: ws._id, at: Date.now() };
            broadcastToRoom(ws._roomSlug, { type: 'object-own', action: 'offer', id: oid, owner: ws._id, to: of[oid].to, name: ws._playerData && ws._playerData.name });
          }
        } else if (data.action === 'accept') {
          const of = _objOffers[ws._roomSlug];
          const offer = of && of[oid];
          if (offer && offer.to === ws._id && offer.from === m[oid] && Date.now() - offer.at < 10000 && m[oid]) {   // BUG#2: the offerer must STILL be the owner
            const from = m[oid]; m[oid] = ws._id; delete of[oid];
            broadcastToRoom(ws._roomSlug, { type: 'object-own', action: 'grant', id: oid, owner: ws._id, from: from, handoff: true, name: ws._playerData && ws._playerData.name, epoch: _bumpEpoch(ws._roomSlug, oid) });
          } else {
            ws.send(JSON.stringify({ type: 'object-own', action: 'deny', id: oid, owner: m[oid] || null }));
          }
        } else if (data.action === 'decline') {
          const of = _objOffers[ws._roomSlug];
          if (of && of[oid] && of[oid].to === ws._id) { delete of[oid];
            broadcastToRoom(ws._roomSlug, { type: 'object-own', action: 'decline', id: oid, owner: m[oid] || null }); }
        }
      }

      // Object claim/release
      if (data.type === 'room-object-claim' && ws._roomSlug && data.uuid) {
        // CA10: FIRST-WINS arbitration (was broadcast-only — the 'exclusive' seat was a lie).
        const uuid = String(data.uuid), cm = _claimMap(ws._roomSlug);
        if (!cm[uuid] || cm[uuid] === ws._id) {
          cm[uuid] = ws._id;
          broadcastToRoom(ws._roomSlug, { type: 'room-object-claim', uuid, playerId: ws._id, color: typeof data.color === 'string' ? data.color.slice(0, 24) : '#fbbf24', name: typeof data.name === 'string' ? data.name.slice(0, 40) : 'Editor' }, ws);
          ws.send(JSON.stringify({ type: 'room-object-claim', uuid, playerId: ws._id, color: typeof data.color === 'string' ? data.color.slice(0, 24) : '#fbbf24', name: typeof data.name === 'string' ? data.name.slice(0, 40) : 'Editor', mine: true }));
        } else {
          ws.send(JSON.stringify({ type: 'room-object-claim-denied', uuid, playerId: cm[uuid] }));
        }
      }
      if (data.type === 'room-object-release' && ws._roomSlug && data.uuid) {
        const uuid = String(data.uuid), cm = _claimMap(ws._roomSlug);
        if (cm[uuid] === ws._id) delete cm[uuid];
        broadcastToRoom(ws._roomSlug, { type: 'room-object-release', uuid, playerId: ws._id }, ws);
      }

      // Whiteboard
      if (data.type === 'whiteboard-spawn' && ws._roomSlug) {
        const slug = ws._roomSlug;
        if (roomWhiteboardOwner[slug]) {
          try { ws.send(JSON.stringify({ type: 'whiteboard-already-active', position: roomWhiteboardOwner[slug].position, quaternion: roomWhiteboardOwner[slug].quaternion, ownerId: roomWhiteboardOwner[slug].playerId })); } catch {}
          return;
        }
        roomWhiteboardOwner[slug] = { playerId: ws._id, position: data.position, quaternion: data.quaternion };
        broadcastToRoom(slug, { type: 'whiteboard-spawn', position: data.position, quaternion: data.quaternion, playerId: ws._id }, ws);
      }
      if (data.type === 'whiteboard-stroke' && ws._roomSlug) {
        if (!roomWhiteboardOwner[ws._roomSlug]) return;
        const x0 = +data.x0, y0 = +data.y0, x1 = +data.x1, y1 = +data.y1;
        if (![x0, y0, x1, y1].every(Number.isFinite)) return;
        const width = Math.max(1, Math.min(30, +data.width || 4));
        const color = (typeof data.color === 'string') ? data.color.slice(0, 24) : '#ffffff';
        broadcastToRoom(ws._roomSlug, { type: 'whiteboard-stroke', x0, y0, x1, y1, color, width, playerId: ws._id }, ws);
      }
      if (data.type === 'whiteboard-clear' && ws._roomSlug) {
        if (!roomWhiteboardOwner[ws._roomSlug]) return;
        broadcastToRoom(ws._roomSlug, { type: 'whiteboard-clear', playerId: ws._id }, ws);
      }
      if (data.type === 'whiteboard-remove' && ws._roomSlug) {
        delete roomWhiteboardOwner[ws._roomSlug];
        broadcastToRoom(ws._roomSlug, { type: 'whiteboard-remove', playerId: ws._id }, ws);
      }

      // HDRI sync
      if (data.type === 'room-hdri-set' && ws._roomSlug) {
        const v = validateHdriUrl(data.url || null);
        if (v.error) { try { ws.send(JSON.stringify({ type: 'room-error', message: 'HDRI rejected: ' + v.error })); } catch {} return; }
        broadcastToRoom(ws._roomSlug, { type: 'room-hdri-set', url: v.url, intensity: (typeof data.intensity === 'number') ? Math.max(0.05, Math.min(4, data.intensity)) : 1.0, playerId: ws._id }, ws);
      }

      // Avatar update
      if (data.type === 'avatar-update' && ws._roomSlug) {
        ws._playerData = ws._playerData || {};
        ws._playerData.avatar = data.avatar;
        const roster = roomPlayers[ws._roomSlug];
        if (roster) { const me = roster.find(p => p.id === ws._id); if (me) me.avatar = data.avatar; }
        broadcastToRoom(ws._roomSlug, { type: 'remote-avatar-changed', playerId: ws._id, avatar: data.avatar }, ws);
      }

      // Voice signaling
      if (data.type === 'voice-join' && ws._roomSlug) {
        ws._voiceActive = true;
        const existingPeers = [];
        (roomPlayers[ws._roomSlug] || []).forEach(p => {
          if (p.id !== ws._id) {
            const peerWs = [...wss.clients].find(c => c._id === p.id);
            if (peerWs && peerWs._voiceActive) existingPeers.push(p.id);
          }
        });
        ws.send(JSON.stringify({ type: 'voice-peers', peers: existingPeers }));
        broadcastToRoom(ws._roomSlug, { type: 'voice-peer-joined', uid: ws._id }, ws);
      }

      if (data.type === 'voice-leave' && ws._roomSlug) {
        ws._voiceActive = false;
        broadcastToRoom(ws._roomSlug, { type: 'voice-peer-left', uid: ws._id }, ws);
      }

      if (data.type === 'voice-offer' || data.type === 'voice-answer' || data.type === 'voice-ice') {
        if (!ws._roomSlug || !data.to) return;
        const targetWs = [...wss.clients].find(c => c._id === data.to && c._roomSlug === ws._roomSlug);
        if (targetWs && targetWs.readyState === WebSocket.OPEN) {
          targetWs.send(JSON.stringify({ type: data.type, from: ws._id, sdp: data.sdp, candidate: data.candidate }));
        }
      }

    } catch (e) {
      console.error('Failed to parse WebSocket message:', e);
    }
  });

  // Disconnect cleanup
  ws.on('close', () => {
    console.log(`Client disconnected: ${ws._id}`);
    if (ws._roomSlug && roomPlayers[ws._roomSlug]) {
      if (ws._voiceActive) broadcastToRoom(ws._roomSlug, { type: 'voice-peer-left', uid: ws._id }, ws);
      _releaseAllOwned(ws._roomSlug, ws._id, broadcastToRoom);   // CA1: dropped pens roll free
      roomPlayers[ws._roomSlug] = roomPlayers[ws._roomSlug].filter(p => p.id !== ws._id);
      broadcastToRoom(ws._roomSlug, { type: 'player-leave', playerId: ws._id });
    }
  });
};
