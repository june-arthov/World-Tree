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

test('apply: remove deletes; remove of missing is a no-op (no change)', () => {
  const m = Object.create(null);
  ks.apply(m, 'add', { id: 'w1', kind: 'wish' });
  assert.strictEqual(ks.apply(m, 'remove', { id: 'w1', kind: 'wish' }), true);
  assert.strictEqual(m.w1, undefined);
  assert.strictEqual(ks.apply(m, 'remove', { id: 'nope', kind: 'wish' }), false);
});

test('apply: rejects objects without id or kind (legacy spawn/move/delete pass through untouched)', () => {
  const m = Object.create(null);
  assert.strictEqual(ks.apply(m, 'add', { uuid: 'x', position: [0, 0, 0] }), false); // legacy shape
  assert.strictEqual(ks.apply(m, 'move', { id: 'w1', kind: 'wish' }), false);        // unknown action
  assert.strictEqual(Object.keys(m).length, 0);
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
