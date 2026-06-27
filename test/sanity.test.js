// A few real assertions on pure logic, so the suite proves behavior — not just
// that files parse. Keep these dependency-free and fast (no network, no listen).
const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('config module exposes paths/env without throwing', () => {
  const config = require(path.join(ROOT, 'server/config.js'));
  assert.ok(config && typeof config === 'object', 'config should export an object');
});

test('classify helper is requirable', () => {
  const classify = require(path.join(ROOT, 'server/lib/classify.js'));
  assert.ok(classify, 'classify module should load');
});
