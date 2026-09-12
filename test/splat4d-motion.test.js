// splat4d motion-lerp contract. The pure decision boundary: index-matched frames
// (same splat count + gaussian scale/rotation data = splat identity preserved) get a
// motion lerp; anything else (paint-exported disjoint tau subsets, point clouds, single
// frames) stays an honest crossfade. buildMotionSplats lives in the browser branch of
// splatlayer.js (needs THREE); these pure helpers are what decide the path.
const { test } = require('node:test');
const assert = require('node:assert');

const Splat4D = require('../public/farmforge/lib/splat4d.js');

function gauss(n) {
  return {
    count: n,
    scales: new Float32Array(n * 3),
    quats: new Float32Array(n * 4),
    colors: new Float32Array(n * 3),
    positions: new Float32Array(n * 3),
    opacity: new Float32Array(n),
  };
}

test('motionMatch: fixed gaussian set → true (motion path)', () => {
  const g = gauss(4);
  assert.strictEqual(Splat4D.motionMatch([g, gauss(4), gauss(4)]), true);
});

test('motionMatch: differing counts → false (paint-exported disjoint subsets → crossfade)', () => {
  const g = gauss(4);
  assert.strictEqual(Splat4D.motionMatch([g, gauss(3), gauss(4)]), false);
});

test('motionMatch: point clouds (no scale/quat) → false', () => {
  const p = { count: 4, colors: new Float32Array(12), positions: new Float32Array(12) };
  assert.strictEqual(Splat4D.motionMatch([p, { ...p }]), false);
});

test('motionMatch: single frame / empty / null → false', () => {
  assert.strictEqual(Splat4D.motionMatch([gauss(4)]), false);
  assert.strictEqual(Splat4D.motionMatch([]), false);
  assert.strictEqual(Splat4D.motionMatch(null), false);
});

test('tauToBracket feeds the motion window (frame i + lerp frac)', () => {
  assert.deepStrictEqual(Splat4D.tauToBracket(0.0, 4), { i: 0, frac: 0 });
  assert.deepStrictEqual(Splat4D.tauToBracket(0.5, 4), { i: 1, frac: 0.5 });
  assert.deepStrictEqual(Splat4D.tauToBracket(1.0, 4), { i: 2, frac: 1 });
});
