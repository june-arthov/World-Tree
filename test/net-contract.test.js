// net-contract.test.js — locks the ONE multiplayer message contract (public/farmforge/lib/net.js)
// so the recurring "WS field-name mismatch / invisible peers" class (retro row 2, the 2026-06-26 bug)
// can't silently regress. The bug was: the server nests player-join under {player:{id}} but sends
// player-move/leave with a top-level {playerId}; a surface that hand-read raw fields keyed join and move
// to DIFFERENT ids -> peers appeared then vanished. Net.parse() folds both to one stable `id`. If anyone
// changes that folding (or the server contract these mirror), this test fails at the gate.
//
// Scope: this pins the CLIENT normalizer against the server's documented broadcast shapes (verified in
// server/ws/handler.js). It does not exercise the live server — server-side contract drift is the
// remaining gap (would need an integration test); the shapes below mirror handler.js exactly.
const test = require('node:test');
const assert = require('node:assert');
const Net = require('../public/farmforge/lib/net.js');

test('parse folds player.id (join) and playerId (move/leave) to the same stable id', () => {
  const join = Net.parse({ type: 'player-join', player: { id: 'peerA', name: 'Bob' } });
  const move = Net.parse({ type: 'player-move', playerId: 'peerA', position: { x: 1 }, rotation: { y: 2 }, animState: 'walk', xr: { h: 1 } });
  const leave = Net.parse({ type: 'player-leave', playerId: 'peerA' });
  assert.strictEqual(join.kind, 'join'); assert.strictEqual(join.id, 'peerA'); assert.strictEqual(join.name, 'Bob');
  assert.strictEqual(move.kind, 'move'); assert.strictEqual(move.id, 'peerA');
  assert.strictEqual(leave.kind, 'leave'); assert.strictEqual(leave.id, 'peerA');
  // THE invisible-peers guard: join and move for one peer MUST key to the same id.
  assert.strictEqual(join.id, move.id, 'join/move id divergence = invisible peers (the recurring bug)');
});

test('parse carries the move transform + xr through unchanged', () => {
  const m = Net.parse({ type: 'player-move', playerId: 'x', position: { x: 1, y: 2, z: 3 }, rotation: { x: 0, y: 1, z: 0 }, animState: 'idle', xr: { head: {} } });
  assert.deepStrictEqual(m.position, { x: 1, y: 2, z: 3 });
  assert.deepStrictEqual(m.rotation, { x: 0, y: 1, z: 0 });
  assert.strictEqual(m.animState, 'idle');
  assert.ok(m.xr, 'xr (head/hands) must survive parse — VR presence depends on it');
});

test('room-joined / init expose the self id', () => {
  assert.strictEqual(Net.parse({ type: 'room-joined', yourId: 'me', players: [] }).self, 'me');
  assert.strictEqual(Net.parse({ type: 'room-rejoined', yourId: 'me', players: [{ id: 'a' }] }).self, 'me');
  assert.strictEqual(Net.parse({ type: 'init', yourId: 'me2' }).self, 'me2');
});

test('collaboration verbs normalize their actor id to `id`', () => {
  assert.strictEqual(Net.parse({ type: 'room-chat', playerId: 'c', playerName: 'Cy', text: 'hi' }).id, 'c');
  assert.strictEqual(Net.parse({ type: 'room-object-claim', uuid: 'u1', playerId: 'c' }).id, 'c');
  assert.strictEqual(Net.parse({ type: 'player-emote', playerId: 'c', emoteId: 'wave' }).emote, 'wave');
});

test('build* emit the exact field names handler.js expects to receive', async () => {
  const mv = Net.buildMove({ position: { x: 1 }, rotation: { y: 2 }, animState: 'run', xr: null });
  assert.strictEqual(mv.type, 'player-move');
  assert.deepStrictEqual(Object.keys(mv).sort(), ['animState', 'obj', 'position', 'rotation', 'seq', 'type', 'xr']);   // obj = CA2 grip (plan 65); seq = K2 replication contract (vel appears from the 2nd send)
  assert.ok(mv.seq >= 1, 'K2: monotonic seq stamped');
  await new Promise(r => setTimeout(r, 20));   // vel derives from elapsed time — same-ms sends can't (dt=0 guard)
  const mv2 = Net.buildMove({ position: { x: 2 }, rotation: { y: 2 }, animState: 'run', xr: null });
  assert.ok(mv2.seq > mv.seq, 'K2: seq increases');
  assert.ok(mv2.vel && typeof mv2.vel.x === 'number', 'K2: velocity derived from the 2nd send on');
  const jn = Net.buildJoin('slug', 'Bob', { c: 1 });
  assert.strictEqual(jn.type, 'join-room'); assert.strictEqual(jn.slug, 'slug');
  assert.strictEqual(jn.playerName, 'Bob'); assert.deepStrictEqual(jn.avatarConfig, { c: 1 });
  assert.strictEqual(Net.buildChat('hi').type, 'room-chat');
});

test('unknown / null messages degrade safely, never throw', () => {
  const r = Net.parse({ type: 'weird', foo: 1 });
  assert.strictEqual(r.kind, 'weird'); assert.ok(r.raw);
  assert.doesNotThrow(() => Net.parse(null));
  assert.doesNotThrow(() => Net.parse(undefined));
});
