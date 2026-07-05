/* net.js — the ONE multiplayer message contract (the cure for the triplication rot).
 * The 2026-06-26 invisible-peers bug happened because each surface hand-read raw WS field
 * names and FarmForge's copy diverged (d.id vs the server's playerId). This module is the
 * single source of truth for server/ws/handler.js's broadcast shapes. Surfaces call
 * Net.parse(d) and read NORMALIZED fields — never raw — so divergence can't recur.
 * Pure, dual-mode, self-tested. Adopt incrementally (new surfaces from birth; proven
 * surfaces migrate one at a time with a 2-client re-verify).
 */
(function (root) {
  'use strict';

  // Normalize any inbound server message into a stable shape.
  // Server contract (handler.js): room-joined/room-rejoined -> {yourId, players:[{id,name}]};
  // player-join -> {player:{id,name}}; player-leave -> {playerId}; player-move -> {playerId,position,rotation,animState,xr}.
  function parse(d) {
    switch (d && d.type) {
      case 'init':
      case 'auth-ok':       return { kind: 'init', self: d.userId || d.yourId, guest: !!d.guest };
      case 'room-joined':
      case 'room-rejoined': return { kind: 'joined', self: d.yourId, players: d.players || [] };
      case 'player-join':   return { kind: 'join', id: d.player && d.player.id, name: d.player && d.player.name, player: d.player };
      case 'player-leave':  return { kind: 'leave', id: d.playerId };
      case 'player-move':   return { kind: 'move', id: d.playerId, position: d.position, rotation: d.rotation, animState: d.animState, xr: d.xr };
      // collaboration verbs (server: room-chat / room-object-sync / room-object-claim|release)
      case 'room-chat':     return { kind: 'chat', id: d.playerId, name: d.playerName, text: d.text, ts: d.timestamp };
      case 'room-object-sync':    return { kind: 'object', action: d.action, objectData: d.objectData, seq: d.seq, id: d.playerId };
      case 'room-object-claim':   return { kind: 'claim', uuid: d.uuid, id: d.playerId, color: d.color, name: d.name };
      case 'room-object-release': return { kind: 'release', uuid: d.uuid, id: d.playerId };
      case 'player-emote':  return { kind: 'emote', id: d.playerId, emote: d.emoteId };   // 🎉 fun
      // Dream Balls Keystone-3: authoritative single-owner item transfer (the "High Potential")
      case 'dream-transfer': return { kind: 'transfer', action: d.action, id: d.id, owner: d.owner };
      // NOTE: dream-transfer 'owner' is a server peer id (ws._id), compare to your own self id.
      default:              return { kind: (d && d.type) || '?', raw: d };
    }
  }

  // Outbound builders (match what handler.js expects to receive).
  function buildAuth(token, guestPw) { return token ? { type: 'auth', token: token } : { type: 'auth', guest: true, password: guestPw || 'worldtree' }; }
  function buildJoin(slug, name, avatar) { return { type: 'join-room', slug: slug, playerName: name || 'dreamer', avatarConfig: avatar || {} }; }
  function buildMove(s) { return { type: 'player-move', position: s.position, rotation: s.rotation, animState: s.animState, xr: s.xr || null }; }
  function buildChat(text) { return { type: 'room-chat', text: String(text == null ? '' : text).slice(0, 800) }; }
  // objectData should carry an id/uuid + kind + transform; scape is the per-scape tag so peers
  // only rebuild objects from their own scape (one shared room hosts many scapes).
  function buildObjectSync(action, objectData) { return { type: 'room-object-sync', action: action, objectData: objectData }; }
  function buildClaim(uuid, color, name) { return { type: 'room-object-claim', uuid: String(uuid), color: color || '#6fd8ff', name: name || 'Editor' }; }
  function buildRelease(uuid) { return { type: 'room-object-release', uuid: String(uuid) }; }
  function buildEmote(emoteId) { return { type: 'player-emote', emoteId: String(emoteId).slice(0, 24) }; }
  // ask the server to award a dropped Dream Seed to me (it arbitrates single-owner)
  function buildDreamPickup(id) { return { type: 'dream-transfer', action: 'pickup', id: String(id).slice(0, 80) }; }

  // resilient auth: a stale/expired vps_token is rejected + the socket closed. On 'auth-failed',
  // drop the bad token and reconnect ONCE as a guest (world-tree rooms allow guests). Returns true
  // when it consumed the message (the caller should `return`). Shared so every scape gets the fix.
  var _authRetried = false;
  function handleAuthFailed(d, reconnect) {
    if (!d || d.type !== 'auth-failed') return false;
    if (!_authRetried && d.reason !== 'bad-room-password') {
      _authRetried = true;
      try { localStorage.removeItem('vps_token'); } catch (e) {}
      if (typeof reconnect === 'function') setTimeout(reconnect, 300);
    }
    return true;
  }

  var API = { parse: parse, buildAuth: buildAuth, buildJoin: buildJoin, buildMove: buildMove,
              buildChat: buildChat, buildObjectSync: buildObjectSync, buildClaim: buildClaim, buildRelease: buildRelease, buildEmote: buildEmote, buildDreamPickup: buildDreamPickup,
              handleAuthFailed: handleAuthFailed };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Net = API;
})(typeof window !== 'undefined' ? window : globalThis);
