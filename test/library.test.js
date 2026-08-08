// Inventory (library.js) pure-function tests: extension categorization + safe filenames.
const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const lib = require(path.join(__dirname, '..', 'server', 'services', 'library.js'));

test('kindOf categorizes known extensions', () => {
  assert.strictEqual(lib.kindOf('ship.glb'), 'model');
  assert.strictEqual(lib.kindOf('photo.PNG'), 'image');
  assert.strictEqual(lib.kindOf('track.mp3'), 'audio');
  assert.strictEqual(lib.kindOf('clip.mp4'), 'video');
  assert.strictEqual(lib.kindOf('build.zip'), 'archive');
  assert.strictEqual(lib.kindOf('readme.pdf'), 'document');
});

test('kindOf falls back to other for unknown extensions, never throws', () => {
  assert.strictEqual(lib.kindOf('mystery.xyz'), 'other');
  assert.strictEqual(lib.kindOf(''), 'other');
  assert.strictEqual(lib.kindOf(undefined), 'other');
});

test('safeFilename sanitizes path traversal and odd characters', () => {
  const safe = lib.safeFilename('../../etc/passwd.txt');
  assert.ok(!safe.includes('/'));
  assert.ok(!safe.includes('..'));
  assert.ok(safe.endsWith('.txt'));
});

test('safeFilename is collision-resistant (timestamp-prefixed) and defaults extension', () => {
  const a = lib.safeFilename('weird name!! (final)');
  assert.ok(/^\d+-/.test(a));
  assert.ok(a.endsWith('.bin'), 'no extension should fall back to .bin, got: ' + a);
});

test('extOf lowercases and strips the dot', () => {
  assert.strictEqual(lib.extOf('Model.GLB'), 'glb');
  assert.strictEqual(lib.extOf('noext'), '');
});
