'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const ks = require('../server/ws/kinded-store');

test('apply: add stores objectData by id', () => {
  const m = Object.create(null);
  assert.strictEqual(ks.apply(m, 'add', { id: 'w1', kind: 'wish', text: 'a map' }), true);
  assert.strictEqual(m.w1.text, 'a map');
});

test('apply: update merges (patch) onto existing', () => {
  const m = Object.create(null);
  ks.apply(m, 'add', { id: 'w1', kind: 'wish', text: 'a map', by: 'June' });
  assert.strictEqual(ks.apply(m, 'update', { id: 'w1', kind: 'wish', answeredBy: 'Mark' }), true);
  assert.strictEqual(m.w1.answeredBy, 'Mark');
  assert.strictEqual(m.w1.text, 'a map');   // preserved
  assert.strictEqual(m.w1.by, 'June');
});

test('apply: remove tombstones (CA5); remove of missing is a no-op (no change)', () => {
  const m = Object.create(null);
  ks.apply(m, 'add', { id: 'w1', kind: 'wish' });
  assert.strictEqual(ks.apply(m, 'remove', { id: 'w1', kind: 'wish' }), true);
  assert.strictEqual(m.w1._dead, true);   // tombstone, not a hard delete — removed things stay remembered
  assert.strictEqual(ks.apply(m, 'remove', { id: 'nope', kind: 'wish' }), false);
});

test('apply: rejects objects without id, and ADD without kind (legacy spawn/move/delete pass through)', () => {
  const m = Object.create(null);
  assert.strictEqual(ks.apply(m, 'add', { uuid: 'x', position: [0, 0, 0] }), false); // legacy shape (no id/kind)
  assert.strictEqual(ks.apply(m, 'add', { id: 'x', position: [0, 0, 0] }), false);   // add MUST declare a kind
  assert.strictEqual(ks.apply(m, 'move', { id: 'w1', kind: 'wish' }), false);        // unknown action
  assert.strictEqual(Object.keys(m).length, 0);
});

test('apply: kindless UPDATE patches an existing record (edit.js move persists), ignored if untracked', () => {
  const m = Object.create(null);
  ks.apply(m, 'add', { id: 'n1', kind: 'node', pos: [0, 0, 0], label: 'A' });
  // edit.js broadcasts a move as {id,pos,rot,scale} with NO kind:
  assert.strictEqual(ks.apply(m, 'update', { id: 'n1', pos: [5, 1, 2], scale: 2 }), true);
  assert.deepStrictEqual(m.n1.pos, [5, 1, 2]);   // moved position persisted
  assert.strictEqual(m.n1.scale, 2);
  assert.strictEqual(m.n1.kind, 'node');         // kind preserved from the add
  assert.strictEqual(m.n1.label, 'A');           // untouched field preserved
  // a kindless update of something never added is ignored (e.g. an editor scene object):
  assert.strictEqual(ks.apply(m, 'update', { id: 'ghost', pos: [1, 1, 1] }), false);
  assert.strictEqual(m.ghost, undefined);
});

test('apply: skips absurdly large payloads', () => {
  const m = Object.create(null);
  const big = { id: 'b', kind: 'media', blob: 'x'.repeat(ks.MAX_OBJ_BYTES + 100) };
  assert.strictEqual(ks.apply(m, 'add', big), false);
  assert.strictEqual(m.b, undefined);
});

test('apply: enforces per-room cap, dropping oldest', () => {
  const m = Object.create(null);
  for (let i = 0; i < ks.MAX_OBJS + 5; i++) ks.apply(m, 'add', { id: 'n' + i, kind: 'node' });
  assert.strictEqual(Object.keys(m).length, ks.MAX_OBJS);
  assert.strictEqual(m.n0, undefined);                       // oldest dropped
  assert.ok(m['n' + (ks.MAX_OBJS + 4)]);                     // newest kept
});


// ── CA5 (plan 65/61): tombstones + updates-never-resurrect ──
test('CA5: remove leaves a tombstone; snapshot-style filter excludes it', () => {
  const m = {};
  ks.apply(m, 'add', { id: 'w9', kind: 'wish', text: 'x' });
  assert.strictEqual(ks.apply(m, 'remove', { id: 'w9' }), true);
  assert.ok(m.w9 && m.w9._dead === true, 'tombstone kept');
  const living = Object.keys(m).map(k => m[k]).filter(o => o && !o._dead);
  assert.strictEqual(living.length, 0);
});
test('CA5: a stale UPDATE echo never resurrects a removed object', () => {
  const m = {};
  ks.apply(m, 'add', { id: 'w9', kind: 'wish', text: 'x' });
  ks.apply(m, 'remove', { id: 'w9' });
  assert.strictEqual(ks.apply(m, 'update', { id: 'w9', text: 'stale echo' }), false);
  assert.strictEqual(m.w9._dead, true, 'still dead');
});
test('CA5: an intentional ADD rebirths a tombstoned id', () => {
  const m = {};
  ks.apply(m, 'add', { id: 'w9', kind: 'wish', text: 'x' });
  ks.apply(m, 'remove', { id: 'w9' });
  assert.strictEqual(ks.apply(m, 'add', { id: 'w9', kind: 'wish', text: 'reborn' }), true);
  assert.ok(!m.w9._dead && m.w9.text === 'reborn');
});
test('K6: every written record carries _v; legacy records migrate on next write', () => {
  const m = Object.create(null);
  ks.apply(m, 'add', { id: 'k1', kind: 'wish', text: 'x' });
  assert.strictEqual(m.k1._v, 1, 'stamped at birth');
  m.legacy = { id: 'legacy', kind: 'node' };            // pre-K6 record (no _v)
  ks.apply(m, 'update', { id: 'legacy', pos: [1, 2, 3] });
  assert.strictEqual(m.legacy._v, 1, 'migrated on write');
  assert.deepStrictEqual(m.legacy.pos, [1, 2, 3]);
});

test('CA5: double-remove is a no-op', () => {
  const m = {};
  ks.apply(m, 'add', { id: 'w9', kind: 'wish', text: 'x' });
  ks.apply(m, 'remove', { id: 'w9' });
  assert.strictEqual(ks.apply(m, 'remove', { id: 'w9' }), false);
});
