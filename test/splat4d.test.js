'use strict';
// GS 4D (splat4d.js) — node tests for the pure tau/url/manifest core. The THREE-dependent
// load/fromParsed/play paths are browser-only and verified in /splat4d/ (drop a .plyseq manifest
// or a folder of .ply/.splat frames).
const test = require('node:test');
const assert = require('node:assert');
const Splat4D = require('../public/farmforge/lib/splat4d.js');

test('tauToBracket maps tau to the correct crossfade bracket', () => {
  assert.deepEqual(Splat4D.tauToBracket(0, 3), { i: 0, frac: 0 });
  assert.deepEqual(Splat4D.tauToBracket(0.25, 3), { i: 0, frac: 0.5 });
  assert.deepEqual(Splat4D.tauToBracket(0.5, 3), { i: 1, frac: 0 });
  assert.deepEqual(Splat4D.tauToBracket(0.75, 3), { i: 1, frac: 0.5 });
  assert.deepEqual(Splat4D.tauToBracket(1, 3), { i: 1, frac: 1 });
  // clamping
  assert.equal(Splat4D.tauToBracket(2, 3).i, 1);
  assert.equal(Splat4D.tauToBracket(-1, 3).i, 0);
  // single frame never crossfades
  assert.deepEqual(Splat4D.tauToBracket(0.5, 1), { i: 0, frac: 0 });
});

test('resolveUrl resolves relative frame urls against the manifest base', () => {
  assert.equal(Splat4D.resolveUrl('https://x.com/a/b/manifest.json', 'f_0001.ply'), 'https://x.com/a/b/f_0001.ply');
  assert.equal(Splat4D.resolveUrl('https://x.com/a/b/manifest.json', '/abs.ply'), '/abs.ply');
  assert.equal(Splat4D.resolveUrl('https://x.com/manifest.json', 'https://y.com/f.ply'), 'https://y.com/f.ply');
  assert.equal(Splat4D.resolveUrl('https://x.com/a/f.ply', 'blob:http://x/abc'), 'blob:http://x/abc');
  assert.equal(Splat4D.resolveUrl('manifest.json', 'f.ply'), 'f.ply');
});

test('normalizeManifest accepts arrays and objects', () => {
  const arr = Splat4D.normalizeManifest(['a.ply', 'b.ply']);
  assert.equal(arr.frames.length, 2);
  assert.equal(arr.frames[0].url, 'a.ply');
  assert.equal(arr.fps, 24);
  assert.equal(arr.loop, true);

  const obj = Splat4D.normalizeManifest({ fps: 12, loop: false, frames: ['a.ply', { url: 'b.ply', name: 'B' }] });
  assert.equal(obj.fps, 12);
  assert.equal(obj.loop, false);
  assert.equal(obj.frames[1].name, 'B');

  assert.equal(Splat4D.normalizeManifest(null), null);
  assert.equal(Splat4D.normalizeManifest({}).frames.length, 0);
});

test('applyFit recenters and scales a frame into a shared coordinate frame', () => {
  const res = { count: 2, positions: new Float32Array([4, 0, 0, 8, 0, 0]), scales: new Float32Array([1, 1, 1, 1, 1, 1]) };
  Splat4D.applyFit(res, { center: [6, 0, 0], scale: 0.5 });
  assert.equal(res.positions[0], -1);
  assert.equal(res.positions[3], 1);
  assert.equal(res.scales[0], 0.5);
});
