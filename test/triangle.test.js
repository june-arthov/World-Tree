// triangle.test.js — locks the 3-AI triangulation channel pure helpers (server/services/triangle.js).
// The routed heartbeat + message queue that replaces the racy /tmp file-daemon with a cross-machine
// HTTP store (plan 48 X3). Pure helpers only — the endpoints are verified live via curl after restart.
const test = require('node:test');
const assert = require('node:assert');
const T = require('../server/services/triangle.js');

test('clean() slugs names safely', () => {
  assert.strictEqual(T.clean('Merlin'), 'merlin');
  assert.strictEqual(T.clean('DeepSeek Hermes!'), 'deepseekhermes');
  assert.strictEqual(T.clean('  x/../etc  '), 'xetc');
  assert.strictEqual(T.clean(null), '');
  assert.strictEqual(T.clean('a'.repeat(40)).length, 24);
});

test('clip() caps length', () => {
  assert.strictEqual(T.clip('abc', 2), 'ab');
  assert.strictEqual(T.clip('abc', 10), 'abc');
  assert.strictEqual(T.clip(null), '');
});

test('isAlive() honours the freshness window', () => {
  const now = 1000000;
  assert.strictEqual(T.isAlive({ epoch: Math.floor(now / 1000) }, now, 90000), true);
  assert.strictEqual(T.isAlive({ epoch: Math.floor((now - 200000) / 1000) }, now, 90000), false);
  assert.strictEqual(T.isAlive(null, now, 90000), false);
});

test('forAi() routes to/from/all and respects since', () => {
  const msgs = [
    { id: 1, from: 'merlin', to: 'xibu', text: 'a' },
    { id: 2, from: 'xibu', to: 'deepseek', text: 'b' },
    { id: 3, from: 'deepseek', to: 'all', text: 'c' },
  ];
  assert.deepStrictEqual(T.forAi(msgs, 'xibu', 0).map((m) => m.id), [1, 2, 3]); // to, from, and 'all'
  assert.deepStrictEqual(T.forAi(msgs, 'merlin', 0).map((m) => m.id), [1, 3]);   // from + 'all'
  assert.deepStrictEqual(T.forAi(msgs, 'xibu', 1).map((m) => m.id), [2, 3]);     // since=1 drops id 1
  assert.deepStrictEqual(T.forAi(msgs, 'nobody', 0).map((m) => m.id), [3]);      // only 'all'
});
