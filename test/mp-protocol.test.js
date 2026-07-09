// mp-protocol.test.js — proves the shared ESM protocol (mp-protocol.mjs, imported by DingDong's Svelte
// scapes) and net.js (our r128 IIFE scapes) produce BYTE-IDENTICAL wire messages. This is the "both worlds
// speak the same protocol" guarantee — the whole point of the shared module (plan 58 / VR-MP-port). If they
// ever drift, cross-app presence silently breaks; this test catches it.
const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const Net = require(path.join(__dirname, '..', 'public', 'farmforge', 'lib', 'net.js'));

test('net.js (IIFE) and mp-protocol.mjs (ESM) emit identical messages', async () => {
  const MP = await import(path.join(__dirname, '..', 'public', 'farmforge', 'lib', 'mp-protocol.mjs'));

  // outbound builders
  assert.deepStrictEqual(Net.buildAuth('tok'), MP.buildAuth('tok'));
  assert.deepStrictEqual(Net.buildAuth(null), MP.buildAuth(null));
  assert.deepStrictEqual(Net.buildJoin('world-tree-dojo', 'mark', { hat: 1 }), MP.buildJoin('world-tree-dojo', 'mark', { hat: 1 }));
  const mv = { position: { x: 1, y: 2, z: 3 }, rotation: { x: 0, y: 1, z: 0 }, animState: 'blz:x', xr: { p: 0.5 } };
  assert.deepStrictEqual(Net.buildMove(mv), MP.buildMove(mv));
  assert.deepStrictEqual(Net.buildChat('hello'), MP.buildChat('hello'));
  assert.deepStrictEqual(Net.buildObjectSync('add', { id: 'o1', kind: 'env' }), MP.buildObjectSync('add', { id: 'o1', kind: 'env' }));
  assert.deepStrictEqual(Net.buildClaim('u1'), MP.buildClaim('u1'));
  assert.deepStrictEqual(Net.buildEmote('wave'), MP.buildEmote('wave'));
  assert.deepStrictEqual(Net.buildDreamPickup('seed1'), MP.buildDreamPickup('seed1'));
  assert.deepStrictEqual(Net.buildOwn('offer', 'o1', 'peer2'), MP.buildOwn('offer', 'o1', 'peer2'));   // CA co-action
  // K2 drift check, shape-based: seq is per-module monotonic state and vel is TIME-derived
  // (test files share require-cached modules, so counters/timers differ) — normalize both,
  // assert the SHAPE matches and both stamp a numeric seq. Vel semantics live in net-contract.
  {
    const a = Net.buildMove({ position: { x: 1, y: 0, z: 2 }, rotation: { y: 1 }, animState: 's' });
    const b = MP.buildMove({ position: { x: 1, y: 0, z: 2 }, rotation: { y: 1 }, animState: 's' });
    assert.ok(typeof a.seq === 'number' && typeof b.seq === 'number', 'both twins stamp seq');
    delete a.seq; delete b.seq; delete a.vel; delete b.vel;
    assert.deepStrictEqual(a, b, 'buildMove shape identical across twins');
  }

  // inbound parse — every server message type normalizes identically
  const inbound = [
    { type: 'init', userId: 'u', guest: false },
    { type: 'room-joined', yourId: 'me', players: [{ id: 'a', name: 'A' }] },
    { type: 'player-join', player: { id: 'b', name: 'B' } },
    { type: 'player-leave', playerId: 'b' },
    { type: 'player-move', playerId: 'a', position: { x: 1 }, rotation: { y: 2 }, animState: 's', xr: null, seq: 7, vel: { x: 0.5, y: 0, z: -1 } },
    { type: 'player-move', playerId: 'a', position: { x: 1 }, rotation: { y: 2 }, animState: 's', xr: null },
    { type: 'room-chat', playerId: 'a', playerName: 'A', text: 'hi', timestamp: 5 },
    { type: 'room-object-sync', action: 'move', objectData: {}, seq: 3, playerId: 'a' },
    { type: 'dream-transfer', action: 'pickup', id: 's', owner: 'a' },
    { type: 'object-own', action: 'grant', id: 'o1', owner: 'a', name: 'A', was: null, to: 'b', from: 'a', handoff: true, epoch: 3 },
    { type: 'room-object-claim', uuid: 'u1', playerId: 'a', color: '#fff', name: 'A', mine: true },
    { type: 'room-object-claim-denied', uuid: 'u1', playerId: 'a' },
    { type: 'totally-unknown', foo: 1 },
  ];
  for (const msg of inbound) assert.deepStrictEqual(Net.parse(msg), MP.parse(msg), 'parse drift on ' + msg.type);
});
