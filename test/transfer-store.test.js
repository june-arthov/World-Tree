'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const ts = require('../server/ws/transfer-store');

test('applyClaim: first claim wins, second is denied (no duplication)', () => {
  const m = Object.create(null);
  assert.strictEqual(ts.applyClaim(m, 'seed-1', 'June'), true);   // first wins
  assert.strictEqual(m['seed-1'], 'June');
  assert.strictEqual(ts.applyClaim(m, 'seed-1', 'Mark'), false);  // race loser denied
  assert.strictEqual(m['seed-1'], 'June');                        // owner unchanged
});

test('applyClaim: distinct ids claim independently', () => {
  const m = Object.create(null);
  assert.strictEqual(ts.applyClaim(m, 'a', 'June'), true);
  assert.strictEqual(ts.applyClaim(m, 'b', 'Mark'), true);
  assert.strictEqual(m.a, 'June');
  assert.strictEqual(m.b, 'Mark');
});

test('applyClaim: rejects missing id/owner', () => {
  const m = Object.create(null);
  assert.strictEqual(ts.applyClaim(m, '', 'June'), false);
  assert.strictEqual(ts.applyClaim(m, 'x', ''), false);
  assert.strictEqual(ts.applyClaim(null, 'x', 'June'), false);
  assert.strictEqual(Object.keys(m).length, 0);
});
