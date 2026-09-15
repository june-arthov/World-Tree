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
      case 'auth-ok':       return { kind: 'init', self: d.userId || d.yourId, guest: !!d.guest, v: d.v };
      case 'room-joined':
      case 'room-rejoined': return { kind: 'joined', self: d.yourId, players: d.players || [], gen: (typeof d.gen === 'number' ? d.gen : null) };   // SL-P1: initial/refreshed baseGen
      case 'player-join':   return { kind: 'join', id: d.player && d.player.id, name: d.player && d.player.name, player: d.player };
      case 'player-consent': return { kind: 'consent', id: d.playerId, flags: d.flags || {} };
      case 'player-leave':  return { kind: 'leave', id: d.playerId };
      case 'player-move':   return { kind: 'move', id: d.playerId, position: d.position, rotation: d.rotation, animState: d.animState, xr: d.xr, obj: d.obj || null, seq: (typeof d.seq === 'number' ? d.seq : null), vel: d.vel || null };
      // collaboration verbs (server: room-chat / room-object-sync / room-object-claim|release)
      case 'room-chat':     return { kind: 'chat', id: d.playerId, name: d.playerName, text: d.text, ts: d.timestamp };
      case 'room-object-sync':    return { kind: 'object', action: d.action, objectData: d.objectData, seq: d.seq, id: d.playerId, gen: (typeof d.gen === 'number' ? d.gen : null) };   // SL-P1: echo carries fresh generation
      case 'scene-stale-write':   return { kind: 'stale-write', objId: d.objId, actor: d.actor, actorName: d.actorName, baseGen: d.baseGen, gen: d.gen, prevBy: d.prevBy, prevGen: d.prevGen };   // SL-P1: warn — a write landed off an old base
      case 'room-object-claim':   return { kind: 'claim', uuid: d.uuid, id: d.playerId, color: d.color, name: d.name, mine: !!d.mine };
      case 'room-object-claim-denied': return { kind: 'claim-denied', uuid: d.uuid, id: d.playerId };
      case 'room-object-release': return { kind: 'release', uuid: d.uuid, id: d.playerId };
      case 'player-emote':  return { kind: 'emote', id: d.playerId, emote: d.emoteId };   // 🎉 fun
      // Dream Balls Keystone-3: authoritative single-owner item transfer (the "High Potential")
      case 'dream-transfer': return { kind: 'transfer', action: d.action, id: d.id, owner: d.owner };
      // CA1 (plan 65): object ownership — grant/deny/release; owner is a server peer id (compare to self)
      case 'object-own':    return { kind: 'own', action: d.action, id: d.id, owner: d.owner, name: d.name, was: d.was, to: d.to, from: d.from, handoff: !!d.handoff, epoch: (typeof d.epoch === 'number' ? d.epoch : null) };
      // NOTE: dream-transfer 'owner' is a server peer id (ws._id), compare to your own self id.
      default:              return { kind: (d && d.type) || '?', raw: d };
    }
  }

  // Outbound builders (match what handler.js expects to receive).
  function buildAuth(token, guestPw) { return token ? { type: 'auth', token: token } : { type: 'auth', guest: true, password: guestPw || 'worldtree' }; }
  function buildJoin(slug, name, avatar) { return { type: 'join-room', slug: slug, playerName: name || 'dreamer', avatarConfig: avatar || {} }; }
  // K2 replication contract: every move carries a monotonic seq (receivers drop stale/reordered
  // packets; rollback/replay/lag-comp all need it) + velocity auto-derived from the last send
  // (receivers may extrapolate on buffer underrun). Zero burden on scapes — stamped here.
  var _mvSeq = 0, _mvLast = null, _mvLastT = 0;
  function buildMove(s) {
    var msg = { type: 'player-move', position: s.position, rotation: s.rotation, animState: s.animState, xr: s.xr || null, obj: s.obj || null, seq: ++_mvSeq };   // obj = the CA2 grip packet while holding
    var now = Date.now(), p = s.position;
    if (_mvLast && p && now > _mvLastT) {
      var dt = (now - _mvLastT) / 1000;
      if (dt < 2) msg.vel = { x: +((p.x - _mvLast.x) / dt).toFixed(3), y: +((p.y - _mvLast.y) / dt).toFixed(3), z: +((p.z - _mvLast.z) / dt).toFixed(3) };
    }
    if (p) { _mvLast = { x: p.x, y: p.y, z: p.z }; _mvLastT = now; }
    return msg;
  }
  function buildChat(text) { return { type: 'room-chat', text: String(text == null ? '' : text).slice(0, 800) }; }
  // objectData should carry an id/uuid + kind + transform; scape is the per-scape tag so peers
  // only rebuild objects from their own scape (one shared room hosts many scapes).
  function buildObjectSync(action, objectData, baseGen) { var m = { type: 'room-object-sync', action: action, objectData: objectData }; if (typeof baseGen === 'number') m.baseGen = baseGen; return m; }   // SL-P1: baseGen = the generation this edit was authored against
  function buildClaim(uuid, color, name) { return { type: 'room-object-claim', uuid: String(uuid), color: color || '#6fd8ff', name: name || 'Editor' }; }
  function buildRelease(uuid) { return { type: 'room-object-release', uuid: String(uuid) }; }
  function buildEmote(emoteId) { return { type: 'player-emote', emoteId: String(emoteId).slice(0, 24) }; }
  // ask the server to award a dropped Dream Seed to me (it arbitrates single-owner)
  function buildDreamPickup(id) { return { type: 'dream-transfer', action: 'pickup', id: String(id).slice(0, 80) }; }
  // CA1: request/release the pen for any object
  function buildOwn(action, id, to) {
    var a = ['request', 'release', 'offer', 'accept', 'decline'].indexOf(action) >= 0 ? action : 'request';
    var msg = { type: 'object-own', action: a, id: String(id).slice(0, 80) };
    if (a === 'offer' && to) msg.to = String(to).slice(0, 80);
    return msg;
  }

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

  // ── deploy-survival (shared, like handleAuthFailed) ──────────────────────────
  // safe-restart.sh drops every WS client; before this, scapes set netReady=false and STAYED
  // disconnected forever (a deploy silently stranded everyone in the room). Scapes now call
  // scheduleReconnect(connectMP) from ws.onclose (single timer, capped backoff + jitter) and
  // versionGuard(n.v, {toast}) from their 'init' branch: first init remembers the server build;
  // a DIFFERENT v after a reconnect means the server was upgraded underneath us -> gentle reload
  // ("the tree grew"). Never yanks a presenting headset — waits for VR exit (window.__XR_PRESENTING,
  // maintained by xrmode.js / the scapes' enterVR). window.__NET_RELOAD_HOOK overrides the actual
  // reload for harness testing.
  var _reconnT = null, _reconnN = 0;
  function scheduleReconnect(connect) {
    if (typeof window === 'undefined' || typeof connect !== 'function') return;
    clearTimeout(_reconnT);
    var delay = Math.min(20000, 1200 * Math.pow(1.6, Math.min(_reconnN++, 8))) + Math.random() * 800;
    _reconnT = setTimeout(function () { try { connect(); } catch (e) {} }, delay);
  }
  var _serverV = null, _upgrading = false;
  function versionGuard(v, opts) {
    _reconnN = 0;                       // a live init doubles as "reconnected — reset the backoff"
    if (typeof window === 'undefined' || !v) return;
    if (_serverV === null) { _serverV = v; return; }
    if (_serverV === v || _upgrading) return;
    _upgrading = true;
    try { if (opts && opts.toast) opts.toast('🌱 the tree grew — new magic on the server'); } catch (e) {}
    var el = document.createElement('div');
    el.id = 'net-upgrade-toast';
    el.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:99;background:rgba(8,20,12,.92);border:1px solid #6fdc8c;color:#d9ffe6;padding:9px 16px;border-radius:12px;font:700 13px system-ui;pointer-events:none;';
    document.body.appendChild(el);
    (function attempt() {
      if (window.__XR_PRESENTING) { el.textContent = '🌱 the tree grew — will refresh when you exit VR'; setTimeout(attempt, 5000); return; }
      el.textContent = '🌱 the tree grew — refreshing in 5s…';
      setTimeout(function () {
        if (window.__XR_PRESENTING) { attempt(); return; }   // entered VR during the countdown
        (window.__NET_RELOAD_HOOK || function () { location.reload(); })();
      }, 5000);
    })();
  }

    function buildConsent(flags) { return { type: 'consent', flags: flags || {} }; }   // K5: voice/proximity/recording opt-ins on the player record
  var API = { parse: parse, buildAuth: buildAuth, buildJoin: buildJoin, buildMove: buildMove, buildConsent: buildConsent,
              buildChat: buildChat, buildObjectSync: buildObjectSync, buildClaim: buildClaim, buildRelease: buildRelease, buildEmote: buildEmote, buildDreamPickup: buildDreamPickup, buildOwn: buildOwn,
              handleAuthFailed: handleAuthFailed, scheduleReconnect: scheduleReconnect, versionGuard: versionGuard };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Net = API;
})(typeof window !== 'undefined' ? window : globalThis);
