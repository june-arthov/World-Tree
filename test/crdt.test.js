// crdt.test.js — locks the conflict-free object-sync algorithm (plan 45 F3, crdt-core.js) at the gate.
// This is the "invisible peers / clobber" class made impossible: a Lamport LWW-Element-Set whose winner is
// deterministic regardless of network arrival order. Adversarially verified by a workflow before landing.
const test = require('node:test');
const assert = require('node:assert');
const CRDT = require('../public/farmforge/lib/crdt-core.js');

// order-independent comparison of live state (key order depends on op order; the STATE does not)
function canon(o) { return JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]])); }
function run(ops) { const s = CRDT.newState(); ops.forEach((o) => CRDT.apply(s, o)); return s; }

test('idempotency: re-applying an op (dupes / replay) changes nothing', () => {
  const s = CRDT.newState();
  const op = { id: 'x', clock: 1, client: 'A', action: 'set', data: 1 };
  assert.strictEqual(CRDT.apply(s, op), true);
  assert.strictEqual(CRDT.apply(s, op), false);
  assert.strictEqual(CRDT.apply(s, op), false);
});

test('LWW by clock; stale ops ignored', () => {
  const s = run([{ id: 'x', clock: 1, client: 'A', action: 'set', data: 1 }, { id: 'x', clock: 2, client: 'A', action: 'set', data: 2 }]);
  assert.strictEqual(CRDT.live(s).x, 2);
  assert.strictEqual(CRDT.apply(s, { id: 'x', clock: 1, client: 'Z', action: 'set', data: 9 }), false, 'lower clock loses even from a later client');
  assert.strictEqual(CRDT.live(s).x, 2);
});

test('deterministic tie-break at equal clock (client id)', () => {
  assert.strictEqual(CRDT.live(run([
    { id: 'y', clock: 5, client: 'A', action: 'set', data: 'a' },
    { id: 'y', clock: 5, client: 'B', action: 'set', data: 'b' },
  ])).y, 'b');
  // reverse delivery order → SAME winner (the whole point)
  assert.strictEqual(CRDT.live(run([
    { id: 'y', clock: 5, client: 'B', action: 'set', data: 'b' },
    { id: 'y', clock: 5, client: 'A', action: 'set', data: 'a' },
  ])).y, 'b');
});

test('delete tombstones; only a strictly higher stamp resurrects', () => {
  const s = run([
    { id: 'y', clock: 5, client: 'A', action: 'set', data: 'a' },
    { id: 'y', clock: 6, client: 'A', action: 'del' },
  ]);
  assert.ok(!('y' in CRDT.live(s)), 'deleted hidden');
  assert.strictEqual(CRDT.apply(s, { id: 'y', clock: 6, client: 'A', action: 'set', data: 'stale' }), false, 'equal stamp cannot resurrect');
  assert.ok(!('y' in CRDT.live(s)));
  CRDT.apply(s, { id: 'y', clock: 7, client: 'A', action: 'set', data: 're' });
  assert.strictEqual(CRDT.live(s).y, 're', 'higher stamp resurrects');
});

test('commutativity: every op-order yields the identical live state', () => {
  const ops = [
    { id: 'n', clock: 1, client: 'A', action: 'set', data: 1 },
    { id: 'n', clock: 2, client: 'B', action: 'set', data: 2 },
    { id: 'm', clock: 3, client: 'A', action: 'set', data: 3 },
    { id: 'n', clock: 2, client: 'A', action: 'del' },
  ];
  const base = canon(CRDT.live(run(ops)));
  assert.strictEqual(canon(CRDT.live(run(ops.slice().reverse()))), base, 'reverse');
  assert.strictEqual(canon(CRDT.live(run([ops[2], ops[0], ops[3], ops[1]]))), base, 'shuffled');
});

test('merge converges both ways (reconnect / state-vector catch-up)', () => {
  const A = run([{ id: 'p', clock: 3, client: 'A', action: 'set', data: 'A3' }]);
  const B = run([{ id: 'p', clock: 4, client: 'B', action: 'set', data: 'B4' }, { id: 'q', clock: 1, client: 'B', action: 'set', data: 'q' }]);
  const ab = CRDT.merge(CRDT.merge(CRDT.newState(), A), B);
  const ba = CRDT.merge(CRDT.merge(CRDT.newState(), B), A);
  assert.strictEqual(canon(CRDT.live(ab)), canon(CRDT.live(ba)));
  // diff(A,B) applied to A must reach the same place as merge
  const d = CRDT.diff(A, B); const A2 = CRDT.merge(CRDT.newState(), A); d.forEach((o) => CRDT.apply(A2, o));
  assert.strictEqual(canon(CRDT.live(A2)), canon(CRDT.live(ab)), 'diff-apply == merge');
});

test('equal-stamp collision is deterministic (defense in depth vs malformed/dup stamps)', () => {
  // two DISTINCT ops sharing (clock,client) — a correct Lamport source never mints this, but replay/malformed
  // input might; the winner must be identical regardless of arrival order (found by adversarial verify).
  const fwd = run([{ id: 'k', clock: 2, client: 'A', action: 'set', data: 's' }, { id: 'k', clock: 2, client: 'A', action: 'del' }]);
  const rev = run([{ id: 'k', clock: 2, client: 'A', action: 'del' }, { id: 'k', clock: 2, client: 'A', action: 'set', data: 's' }]);
  assert.strictEqual(canon(CRDT.live(fwd)), canon(CRDT.live(rev)), 'set/del same stamp → same result both orders');
  const f2 = run([{ id: 'k', clock: 2, client: 'B', action: 'set', data: 'd0' }, { id: 'k', clock: 2, client: 'B', action: 'set', data: 'd4' }]);
  const r2 = run([{ id: 'k', clock: 2, client: 'B', action: 'set', data: 'd4' }, { id: 'k', clock: 2, client: 'B', action: 'set', data: 'd0' }]);
  assert.strictEqual(canon(CRDT.live(f2)), canon(CRDT.live(r2)), 'two same-stamp sets → deterministic winner');
});

test('adversarial input never crashes or pollutes the prototype', () => {
  const s = CRDT.newState();
  assert.doesNotThrow(() => CRDT.apply(s, null));
  assert.doesNotThrow(() => CRDT.apply(s, {}));
  assert.doesNotThrow(() => CRDT.apply(s, { id: 'x', client: 'A' }));           // missing clock
  assert.doesNotThrow(() => CRDT.apply(s, { id: '__proto__', clock: 1, client: 'A', action: 'set', data: { polluted: true } }));
  assert.strictEqual({}.polluted, undefined, 'no prototype pollution');
});
