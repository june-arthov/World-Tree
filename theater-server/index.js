// ==========================================================================
// Theater WS Server  -  clean, isolated presence + voice signaling for /theater
// Own process (PM2 'theater'), own port (127.0.0.1:3010), own protocol.
// ZERO coupling to dashboard server.js / handler.js / ALLOWED_WS_TYPES.
// Auth: Supabase REST /auth/v1/user (alg-agnostic; works with ES256 keys).
// Voice: WebRTC P2P mesh signaling + own time-limited TURN creds (TURN_SECRET).
// ==========================================================================
'use strict';
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

// ---- minimal .env parser (no dotenv dep) ----
const ENV = {};
try {
  const raw = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8');
  raw.split('\n').forEach(line => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) ENV[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch (e) { console.error('[theater] .env read failed:', e.message); }

const SUPABASE_URL = ENV.SUPABASE_URL;
const SUPABASE_ANON_KEY = ENV.SUPABASE_ANON_KEY;
const TURN_SECRET = ENV.TURN_SECRET || '';
const TURN_HOST = ENV.TURN_HOST || 'xibudojo.com';
const PORT = 3010;
const SPACE = 'theater';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('[theater] missing SUPABASE_URL / SUPABASE_ANON_KEY in .env — auth will fail');
}

// ---- time-limited TURN REST creds (coturn use-auth-secret) ----
function turnCreds() {
  const stun = { urls: 'stun:stun.l.google.com:19302' };
  if (!TURN_SECRET) return [stun];
  const ttl = 3600;
  const expiry = Math.floor(Date.now() / 1000) + ttl;
  const username = expiry + ':' + SPACE;
  const credential = crypto.createHmac('sha1', TURN_SECRET).update(username).digest('base64');
  return [
    stun,
    { urls: 'turn:' + TURN_HOST + ':3478?transport=udp', username, credential },
    { urls: 'turn:' + TURN_HOST + ':3478?transport=tcp', username, credential },
    { urls: 'turns:' + TURN_HOST + ':5349?transport=tcp', username, credential }
  ];
}

// ---- token verify via Supabase REST, cached ----
const authCache = new Map();
function verifyToken(token) {
  if (!token) return Promise.resolve(null);
  const hit = authCache.get(token);
  if (hit && hit.exp > Date.now()) return Promise.resolve(hit.user);
  return new Promise(resolve => {
    let host, p;
    try { const u = new URL(SUPABASE_URL); host = u.hostname; p = '/auth/v1/user'; }
    catch { return resolve(null); }
    const req = https.request({
      host, path: p, method: 'GET',
      headers: { 'Authorization': 'Bearer ' + token, 'apikey': SUPABASE_ANON_KEY }
    }, res => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        if (res.statusCode !== 200) return resolve(null);
        try {
          const u = JSON.parse(body);
          if (!u || !u.id) return resolve(null);
          const meta = u.user_metadata || {};
          const user = {
            id: u.id,
            email: u.email || '',
            name: meta.full_name || meta.name || meta.display_name
              || (u.email ? u.email.split('@')[0] : 'Guest'),
            avatarUrl: meta.avatar_url || meta.picture || null
          };
          authCache.set(token, { user, exp: Date.now() + 5 * 60 * 1000 });
          resolve(user);
        } catch { resolve(null); }
      });
    });
    req.on('error', () => resolve(null));
    req.setTimeout(8000, () => { req.destroy(); resolve(null); });
    req.end();
  });
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of authCache) if (v.exp <= now) authCache.delete(k);
}, 60 * 1000).unref();

// ---- http server (health only) ----
const server = http.createServer((req, res) => {
  if (req.url === '/theater/health' || req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok', space: SPACE, peers: clients.size, time: new Date().toISOString() }));
  }
  res.writeHead(404); res.end('theater-ws');
});

const wss = new WebSocket.Server({ server });
const clients = new Map();      // ws -> peer
const byId = new Map();         // peerId -> ws
let seq = 0;
let stagePackageId = null;      // currently staged gallery package (shared)

// ---- anchored wall panels (Loft) — persisted to disk ----
const PANELS_FILE = path.join(__dirname, 'panels.json');
let panels = [];
try { panels = JSON.parse(fs.readFileSync(PANELS_FILE, 'utf8')); if (!Array.isArray(panels)) panels = []; } catch (e) { panels = []; }
function savePanels() {
  try { fs.writeFileSync(PANELS_FILE + '.tmp', JSON.stringify(panels)); fs.renameSync(PANELS_FILE + '.tmp', PANELS_FILE); } catch (e) {}
}
function validSrc(s) {
  if (typeof s !== 'string' || s.length > 600) return false;
  if (s.startsWith('/workspace/')) return /\.(png|jpe?g|gif|webp|avif)$/i.test(s);
  let u; try { u = new URL(s); } catch { return false; }
  if (u.protocol !== 'https:') return false;
  return /\.(png|jpe?g|gif|webp|avif)$/i.test(u.pathname);
}
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

function send(ws, obj) {
  if (ws && ws.readyState === WebSocket.OPEN) { try { ws.send(JSON.stringify(obj)); } catch {} }
}
function broadcast(obj, exceptWs) {
  const s = JSON.stringify(obj);
  for (const ws of clients.keys()) {
    if (ws !== exceptWs && ws.readyState === WebSocket.OPEN) { try { ws.send(s); } catch {} }
  }
}
function voicePeerIds(exceptId) {
  const out = [];
  for (const [ws, p] of clients) if (ws._voice && p.id !== exceptId) out.push(p.id);
  return out;
}

wss.on('connection', ws => {
  ws._authed = false; ws._alive = true; ws._voice = false;
  ws.on('pong', () => { ws._alive = true; });
  const killTimer = setTimeout(() => { if (!ws._authed) ws.close(4401, 'auth timeout'); }, 5000);

  ws.on('message', raw => {
    if (raw.length > 64 * 1024) return;
    let data; try { data = JSON.parse(raw); } catch { return; }
    if (!data || typeof data.type !== 'string') return;

    if (data.type === 'auth') {
      verifyToken(data.token).then(user => {
        if (!user) { clearTimeout(killTimer); return ws.close(4401, 'invalid token'); }
        if (ws._authed) return;
        ws._authed = true; clearTimeout(killTimer);
        const id = 'p_' + (++seq) + '_' + Math.floor(Date.now() % 100000);
        const peer = { id, user, pos: { x: 0, y: 1.6, z: 6 }, yaw: 0 };
        clients.set(ws, peer); byId.set(id, ws);
        send(ws, {
          type: 'welcome', yourId: id, you: user, stage: stagePackageId, panels: panels,
          peers: [...clients.values()].filter(p => p.id !== id).map(p => ({
            id: p.id, name: p.user.name, avatarUrl: p.user.avatarUrl, pos: p.pos, yaw: p.yaw
          }))
        });
        broadcast({ type: 'peer-join', id, name: user.name, avatarUrl: user.avatarUrl, pos: peer.pos, yaw: peer.yaw }, ws);
        console.log('[theater] join', id, user.email, '(' + clients.size + ' present)');
      });
      return;
    }

    if (!ws._authed) return;
    const peer = clients.get(ws);
    if (!peer) return;

    switch (data.type) {
      case 'move':
        if (data.pos && typeof data.pos.x === 'number') {
          peer.pos = { x: data.pos.x, y: data.pos.y, z: data.pos.z };
          peer.yaw = typeof data.yaw === 'number' ? data.yaw : peer.yaw;
          broadcast({ type: 'peer-move', id: peer.id, pos: peer.pos, yaw: peer.yaw }, ws);
        }
        break;
      case 'chat': {
        const text = String(data.text || '').slice(0, 500);
        if (text) broadcast({ type: 'chat', id: peer.id, name: peer.user.name, text });
        break;
      }
      case 'emote':
        broadcast({ type: 'emote', id: peer.id, emote: String(data.emote || '').slice(0, 32) }, ws);
        break;

      // ---- gallery stage (shared active package) ----
      case 'stage-set': {
        var pid = data.packageId == null ? null : String(data.packageId).slice(0, 80);
        stagePackageId = pid;
        broadcast({ type: 'stage', packageId: stagePackageId, by: peer.user.name });
        break;
      }

      // ---- anchored wall panels (Loft) ----
      case 'panel-add': {
        if (!validSrc(data.src)) { send(ws, { type: 'panel-error', message: 'Invalid image URL (https + image ext, or /workspace/...)' }); break; }
        if (panels.length >= 60) { send(ws, { type: 'panel-error', message: 'Panel limit reached' }); break; }
        var pos = Array.isArray(data.pos) ? data.pos.slice(0, 3).map(n => num(n, 0)) : [0, 2, -11.9];
        var quat = Array.isArray(data.quat) ? data.quat.slice(0, 4).map(n => num(n, 0)) : [0, 0, 0, 1];
        var panel = {
          id: 'panel_' + (++seq) + '_' + Math.floor(Date.now() % 100000),
          src: data.src,
          pos: pos, quat: quat,
          w: Math.min(Math.max(num(data.w, 2.4), 0.3), 8),
          h: Math.min(Math.max(num(data.h, 1.35), 0.3), 6),
          by: peer.id
        };
        panels.push(panel); savePanels();
        broadcast({ type: 'panel-added', panel: panel });
        break;
      }
      case 'panel-remove': {
        var pidr = String(data.id || '');
        var before = panels.length;
        panels = panels.filter(p => p.id !== pidr);
        if (panels.length !== before) { savePanels(); broadcast({ type: 'panel-removed', id: pidr }); }
        break;
      }

      // ---- voice signaling (WebRTC mesh) ----
      case 'voice-join':
        ws._voice = true;
        send(ws, { type: 'voice-peers', peers: voicePeerIds(peer.id), ice: turnCreds() });
        for (const id of voicePeerIds(peer.id)) send(byId.get(id), { type: 'voice-peer-joined', id: peer.id });
        break;
      case 'voice-leave':
        if (ws._voice) { ws._voice = false; broadcast({ type: 'voice-peer-left', id: peer.id }, ws); }
        break;
      case 'voice-offer':
      case 'voice-answer':
      case 'voice-ice': {
        const target = byId.get(data.to);
        if (target && target.readyState === WebSocket.OPEN) {
          send(target, { type: data.type, from: peer.id, sdp: data.sdp, candidate: data.candidate });
        }
        break;
      }
    }
  });

  ws.on('close', () => {
    clearTimeout(killTimer);
    const peer = clients.get(ws);
    if (peer) {
      if (ws._voice) broadcast({ type: 'voice-peer-left', id: peer.id }, ws);
      clients.delete(ws); byId.delete(peer.id);
      broadcast({ type: 'peer-leave', id: peer.id });
      console.log('[theater] leave', peer.id, '(' + clients.size + ' present)');
    }
  });
  ws.on('error', () => {});
});

setInterval(() => {
  for (const ws of clients.keys()) {
    if (ws._alive === false) { ws.terminate(); continue; }
    ws._alive = false; try { ws.ping(); } catch {}
  }
}, 30 * 1000).unref();

server.listen(PORT, '127.0.0.1', () => {
  console.log('[theater] WS presence+voice server on 127.0.0.1:' + PORT + ' space=' + SPACE);
});
