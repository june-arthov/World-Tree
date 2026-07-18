// mp-protocol.mjs — the ONE engine-agnostic multiplayer wire contract (plan 58 / VR-MP-port).
// This is net.js's pure protocol as a proper ES module, so BOTH worlds import the SAME source of truth:
//   • our r128 vanilla scapes (via net.js, which mirrors this)
//   • DingDong's THREE-0.184 + WebGPU SvelteKit scapes (import this directly)
// -> every scape speaks identical WS messages -> they share rooms -> CROSS-APP PRESENCE (walk from
// /ballroom into /dingaverse and still see each other). No THREE here — rendering is per-engine; only the
// wire is shared. Matches server/ws/handler.js exactly. Keep in lockstep with net.js (test/mp-protocol.test.js
// asserts byte-parity). See rnd/MP-PROTOCOL-BRIDGE.md for how a Svelte scape wires it in.

// Normalize any inbound server message into a stable shape (read normalized, never raw field names).
export function parse(d) {
  switch (d && d.type) {
    case 'init':
    case 'auth-ok':       return { kind: 'init', self: d.userId || d.yourId, guest: !!d.guest, v: d.v };
    case 'room-joined':
    case 'room-rejoined': return { kind: 'joined', self: d.yourId, players: d.players || [], gen: (typeof d.gen === 'number' ? d.gen : null) };   // SL-P1: initial/refreshed baseGen
    case 'player-join':   return { kind: 'join', id: d.player && d.player.id, name: d.player && d.player.name, player: d.player };
    case 'player-consent': return { kind: 'consent', id: d.playerId, flags: d.flags || {} };
    case 'player-leave':  return { kind: 'leave', id: d.playerId };
    case 'player-move':   return { kind: 'move', id: d.playerId, position: d.position, rotation: d.rotation, animState: d.animState, xr: d.xr, obj: d.obj || null, seq: (typeof d.seq === 'number' ? d.seq : null), vel: d.vel || null };
    case 'room-chat':     return { kind: 'chat', id: d.playerId, name: d.playerName, text: d.text, ts: d.timestamp };
    case 'room-object-sync':    return { kind: 'object', action: d.action, objectData: d.objectData, seq: d.seq, id: d.playerId, gen: (typeof d.gen === 'number' ? d.gen : null) };   // SL-P1: echo carries fresh generation
    case 'scene-stale-write':   return { kind: 'stale-write', objId: d.objId, actor: d.actor, actorName: d.actorName, baseGen: d.baseGen, gen: d.gen, prevBy: d.prevBy, prevGen: d.prevGen };   // SL-P1: warn — a write landed off an old base
    case 'room-object-claim':   return { kind: 'claim', uuid: d.uuid, id: d.playerId, color: d.color, name: d.name, mine: !!d.mine };
    case 'room-object-claim-denied': return { kind: 'claim-denied', uuid: d.uuid, id: d.playerId };
    case 'room-object-release': return { kind: 'release', uuid: d.uuid, id: d.playerId };
    case 'player-emote':  return { kind: 'emote', id: d.playerId, emote: d.emoteId };
    case 'dream-transfer': return { kind: 'transfer', action: d.action, id: d.id, owner: d.owner };
    case 'object-own':    return { kind: 'own', action: d.action, id: d.id, owner: d.owner, name: d.name, was: d.was, to: d.to, from: d.from, handoff: !!d.handoff, epoch: (typeof d.epoch === 'number' ? d.epoch : null) };
    default:              return { kind: (d && d.type) || '?', raw: d };
  }
}

// Outbound builders (match what handler.js expects).
export function buildAuth(token, guestPw) { return token ? { type: 'auth', token: token } : { type: 'auth', guest: true, password: guestPw || 'worldtree' }; }
export function buildJoin(slug, name, avatar) { return { type: 'join-room', slug: slug, playerName: name || 'dreamer', avatarConfig: avatar || {} }; }
// K2 replication contract (twin of net.js): monotonic seq + auto velocity.
let _mvSeq = 0, _mvLast = null, _mvLastT = 0;
export function buildConsent(flags) { return { type: 'consent', flags: flags || {} }; }
export function buildMove(s) {
  const msg = { type: 'player-move', position: s.position, rotation: s.rotation, animState: s.animState, xr: s.xr || null, obj: s.obj || null, seq: ++_mvSeq };
  const now = Date.now(), p = s.position;
  if (_mvLast && p && now > _mvLastT) {
    const dt = (now - _mvLastT) / 1000;
    if (dt < 2) msg.vel = { x: +((p.x - _mvLast.x) / dt).toFixed(3), y: +((p.y - _mvLast.y) / dt).toFixed(3), z: +((p.z - _mvLast.z) / dt).toFixed(3) };
  }
  if (p) { _mvLast = { x: p.x, y: p.y, z: p.z }; _mvLastT = now; }
  return msg;
}   // obj = the CA2 grip packet
export function buildChat(text) { return { type: 'room-chat', text: String(text == null ? '' : text).slice(0, 800) }; }
export function buildObjectSync(action, objectData, baseGen) { var m = { type: 'room-object-sync', action: action, objectData: objectData }; if (typeof baseGen === 'number') m.baseGen = baseGen; return m; }   // SL-P1: baseGen = the generation this edit was authored against
export function buildClaim(uuid, color, name) { return { type: 'room-object-claim', uuid: String(uuid), color: color || '#6fd8ff', name: name || 'Editor' }; }
export function buildRelease(uuid) { return { type: 'room-object-release', uuid: String(uuid) }; }
export function buildEmote(emoteId) { return { type: 'player-emote', emoteId: String(emoteId).slice(0, 24) }; }
export function buildOwn(action, id, to) {
  var a = ['request', 'release', 'offer', 'accept', 'decline'].indexOf(action) >= 0 ? action : 'request';
  var msg = { type: 'object-own', action: a, id: String(id).slice(0, 80) };
  if (a === 'offer' && to) msg.to = String(to).slice(0, 80);
  return msg;
}
export function buildDreamPickup(id) { return { type: 'dream-transfer', action: 'pickup', id: String(id).slice(0, 80) }; }

// convenience: the same-origin WS URL (works for any host — the cross-app join point)
export function wsUrl() {
  if (typeof location === 'undefined') return '';
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
}

// resilient auth: on 'auth-failed', drop a stale token + reconnect once as guest (world-tree rooms allow guests).
let _authRetried = false;
export function handleAuthFailed(d, reconnect) {
  if (!d || d.type !== 'auth-failed') return false;
  if (!_authRetried && d.reason !== 'bad-room-password') {
    _authRetried = true;
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem('vps_token'); } catch (e) {}
    if (typeof reconnect === 'function') setTimeout(reconnect, 300);
  }
  return true;
}

export default { parse, buildAuth, buildJoin, buildMove, buildChat, buildObjectSync, buildClaim, buildRelease, buildEmote, buildDreamPickup, buildOwn, wsUrl, handleAuthFailed };

// self-test (node public/farmforge/lib/mp-protocol.mjs)
if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const assert = (await import('assert')).default;
  assert.deepStrictEqual(buildAuth('tok'), { type: 'auth', token: 'tok' });
  assert.deepStrictEqual(buildAuth(null), { type: 'auth', guest: true, password: 'worldtree' });
  assert.strictEqual(buildJoin('world-tree-dojo', 'x').type, 'join-room');
  assert.strictEqual(buildMove({ position: {}, rotation: {}, animState: 's' }).type, 'player-move');
  assert.strictEqual(parse({ type: 'player-move', playerId: 'p1', position: { x: 1 } }).kind, 'move');
  assert.strictEqual(parse({ type: 'room-joined', yourId: 'me', players: [] }).self, 'me');
  assert.strictEqual(parse({ type: 'weird' }).kind, 'weird');
  console.log('mp-protocol.mjs self-test: 7/7 OK');
}
