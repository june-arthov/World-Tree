#!/usr/bin/env node
/**
 * NET-001: WebRTC Signaling Server
 * 
 * WebSocket-based signaling relay for BLEEVR ↔ Web P2P connections.
 * Handles: room creation, SDP offer/answer exchange, ICE candidate forwarding,
 * connection lifecycle management, presence tracking.
 * 
 * Integrates with: BLEEVR desktop app, Forge, LATCH portal, mesh directory.
 * Port: 3190 (behind nginx at /webrtc/ws)
 */

const WebSocket = require('ws');
const http = require('http');
const crypto = require('crypto');
// Time-limited HMAC coturn credentials, same helper the scape WS uses for forge
// (server/ws/handler.js sends them as init.ice). This relay is a separate pm2
// process and was handing out nothing, leaving every peer on STUN only.
let turnIceServers;
try { ({ turnIceServers } = require('../auth')); }
catch (e) { turnIceServers = () => [{ urls: 'stun:stun.l.google.com:19302' }]; }

// ── Configuration ──
const PORT = process.env.WEBRTC_SIGNAL_PORT || 3190;
const HEARTBEAT_MS = 30000;
const MAX_ROOM_SIZE = 16;

// ── State ──
const rooms = new Map();    // roomId → { peers: Map<peerId, ws>, created: Date }
const peers = new Map();    // peerId → { ws, roomId, metadata, lastSeen: Date }

// ── Utilities ──
function uid(len = 12) {
  return crypto.randomBytes(len).toString('hex');
}

function send(ws, type, payload = {}) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, ...payload, ts: Date.now() }));
  }
}

function broadcastRoom(roomId, type, payload, excludePeerId = null) {
  const room = rooms.get(roomId);
  if (!room) return;
  for (const [pid, ws] of room.peers) {
    if (pid !== excludePeerId && ws.readyState === WebSocket.OPEN) {
      send(ws, type, payload);
    }
  }
}

function roomInfo(roomId) {
  const room = rooms.get(roomId);
  if (!room) return null;
  const peerList = [];
  for (const [pid, _] of room.peers) {
    const p = peers.get(pid);
    if (p) peerList.push({ peerId: pid, metadata: p.metadata });
  }
  return { roomId, peerCount: peerList.length, peers: peerList };
}

// ── Heartbeat ──
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms) {
    for (const [pid, ws] of room.peers) {
      const peer = peers.get(pid);
      if (!peer || now - peer.lastSeen > HEARTBEAT_MS * 2) {
        // Peer timed out — remove
        room.peers.delete(pid);
        peers.delete(pid);
        broadcastRoom(roomId, 'peer-left', { peerId: pid, reason: 'timeout' }, pid);
        send(ws, 'connection-closed', { reason: 'heartbeat timeout' });
        try { ws.close(); } catch (_) {}
      }
    }
    // Cleanup empty rooms
    if (room.peers.size === 0) {
      rooms.delete(roomId);
    }
  }
}, HEARTBEAT_MS);

// ── HTTP Server (health + mesh announce) ──
const httpServer = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      rooms: rooms.size,
      peers: peers.size,
      uptime: process.uptime(),
    }));
    return;
  }

  if (req.url === '/rooms') {
    const info = [];
    for (const [rid, _] of rooms) info.push(roomInfo(rid));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(info));
    return;
  }

  res.writeHead(404);
  res.end('webrtc-signal v1.0 — use /webrtc/ws for WebSocket');
});

// ── WebSocket Server ──
const wss = new WebSocket.Server({ server: httpServer });

wss.on('connection', (ws, req) => {
  const peerId = uid();
  peers.set(peerId, { ws, roomId: null, metadata: {}, lastSeen: Date.now() });
  // ice rides the welcome: it is the first message a peer gets, so the creds are
  // in hand before any RTCPeerConnection is constructed
  send(ws, 'welcome', { peerId, ice: turnIceServers() });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    const peer = peers.get(peerId);
    if (!peer) return;
    peer.lastSeen = Date.now();

    switch (msg.type) {
      case 'ping':
        send(ws, 'pong', { serverTime: Date.now() });
        break;

      case 'create-room': {
        const roomId = msg.roomId || uid(8);
        if (rooms.has(roomId)) {
          send(ws, 'error', { code: 'ROOM_EXISTS', message: `Room ${roomId} already exists` });
          return;
        }
        rooms.set(roomId, { peers: new Map(), created: Date.now() });
        // Auto-join
        rooms.get(roomId).peers.set(peerId, ws);
        peer.roomId = roomId;
        peer.metadata = msg.metadata || {};
        send(ws, 'room-created', { roomId, ...roomInfo(roomId) });
        break;
      }

      case 'join-room': {
        const roomId = msg.roomId;
        if (!rooms.has(roomId)) {
          send(ws, 'error', { code: 'ROOM_NOT_FOUND', message: `Room ${roomId} not found` });
          return;
        }
        const room = rooms.get(roomId);
        if (room.peers.size >= MAX_ROOM_SIZE) {
          send(ws, 'error', { code: 'ROOM_FULL', message: `Room ${roomId} is full` });
          return;
        }
        // Leave previous room if any
        if (peer.roomId) {
          const prevRoom = rooms.get(peer.roomId);
          if (prevRoom) prevRoom.peers.delete(peerId);
        }
        room.peers.set(peerId, ws);
        peer.roomId = roomId;
        peer.metadata = msg.metadata || {};
        send(ws, 'room-joined', roomInfo(roomId));
        // Notify existing peers
        broadcastRoom(roomId, 'peer-joined', { peerId, metadata: peer.metadata }, peerId);
        break;
      }

      case 'leave-room': {
        if (!peer.roomId) return;
        broadcastRoom(peer.roomId, 'peer-left', { peerId }, peerId);
        const room = rooms.get(peer.roomId);
        if (room) {
          room.peers.delete(peerId);
          if (room.peers.size === 0) rooms.delete(peer.roomId);
        }
        peer.roomId = null;
        send(ws, 'room-left', {});
        break;
      }

      // ── SDP Relay ──
      case 'offer':
      case 'answer': {
        if (!msg.targetPeerId || !msg.sdp) {
          send(ws, 'error', { code: 'INVALID_SDP', message: 'targetPeerId and sdp required' });
          return;
        }
        const targetPeer = peers.get(msg.targetPeerId);
        if (!targetPeer || targetPeer.ws.readyState !== WebSocket.OPEN) {
          send(ws, 'error', { code: 'PEER_OFFLINE', message: 'Target peer not connected' });
          return;
        }
        send(targetPeer.ws, msg.type, {
          fromPeerId: peerId,
          sdp: msg.sdp,
          senderMetadata: peer.metadata,
        });
        break;
      }

      // ── ICE Candidate Relay ──
      case 'ice-candidate': {
        if (!msg.targetPeerId || !msg.candidate) {
          send(ws, 'error', { code: 'INVALID_ICE', message: 'targetPeerId and candidate required' });
          return;
        }
        const targetPeer = peers.get(msg.targetPeerId);
        if (!targetPeer || targetPeer.ws.readyState !== WebSocket.OPEN) return;
        send(targetPeer.ws, 'ice-candidate', {
          fromPeerId: peerId,
          candidate: msg.candidate,
        });
        break;
      }

      // ── Data Channel Message Relay ──
      case 'data': {
        if (!msg.targetPeerId || msg.data === undefined) return;
        if (!peer.roomId) return;
        const targetPeer = peers.get(msg.targetPeerId);
        if (!targetPeer || targetPeer.ws.readyState !== WebSocket.OPEN) return;
        // Verify same room
        if (targetPeer.roomId !== peer.roomId) return;
        send(targetPeer.ws, 'data', {
          fromPeerId: peerId,
          data: msg.data,
        });
        break;
      }

      // ── Room Broadcast ──
      case 'broadcast': {
        if (!peer.roomId || msg.data === undefined) return;
        broadcastRoom(peer.roomId, 'broadcast', {
          fromPeerId: peerId,
          data: msg.data,
        }, peerId);
        break;
      }

      // ── Room List ──
      case 'list-rooms': {
        const info = [];
        for (const [rid, _] of rooms) info.push(roomInfo(rid));
        send(ws, 'room-list', { rooms: info });
        break;
      }

      default:
        send(ws, 'error', { code: 'UNKNOWN_TYPE', message: `Unknown message type: ${msg.type}` });
    }
  });

  ws.on('close', () => {
    const peer = peers.get(peerId);
    if (peer && peer.roomId) {
      broadcastRoom(peer.roomId, 'peer-left', { peerId, reason: 'disconnected' }, peerId);
      const room = rooms.get(peer.roomId);
      if (room) {
        room.peers.delete(peerId);
        if (room.peers.size === 0) rooms.delete(peer.roomId);
      }
    }
    peers.delete(peerId);
  });

  ws.on('error', () => {
    // Handled by close event
  });
});

httpServer.listen(PORT, '127.0.0.1', () => {
  console.log(`[NET-001] WebRTC signaling server on 127.0.0.1:${PORT}`);
  console.log(`[NET-001] Health: http://127.0.0.1:${PORT}/health`);
  console.log(`[NET-001] Rooms: http://127.0.0.1:${PORT}/rooms`);
});
