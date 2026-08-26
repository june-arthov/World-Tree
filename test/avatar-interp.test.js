'use strict';
// K2 receiver half — snapshot interpolation: samplePose is the pure core of the buffered
// remote-peer path (render ~150ms in the past, lerp between observed states).
const { test } = require('node:test');
const assert = require('node:assert');
const Avatar = require('../public/farmforge/lib/avatar');

test('samplePose: lerps between straddling states', () => {
  const buf = [{ t: 1000, x: 0, y: 0, z: 0, ry: 0 }, { t: 2000, x: 10, y: 0, z: -4, ry: Math.PI / 2 }];
  const s = Avatar.samplePose(buf, 1500);
  assert.ok(Math.abs(s.x - 5) < 1e-9, 'midpoint x');
  assert.ok(Math.abs(s.z + 2) < 1e-9, 'midpoint z');
  assert.ok(Math.abs(s.ry - Math.PI / 4) < 1e-9, 'midpoint yaw');
});

test('samplePose: clamps at buffer edges (no extrapolation past ends)', () => {
  const buf = [{ t: 1000, x: 0, y: 0, z: 0, ry: 0 }, { t: 2000, x: 10, y: 0, z: 0, ry: 1 }];
  assert.strictEqual(Avatar.samplePose(buf, 500).x, 0);     // before the buffer -> oldest
  assert.strictEqual(Avatar.samplePose(buf, 9000).x, 10);   // after the buffer -> newest (underrun holds last)
});

test('samplePose: yaw takes the SHORT way around the wrap', () => {
  const buf = [{ t: 0, x: 0, y: 0, z: 0, ry: Math.PI - 0.1 }, { t: 100, x: 0, y: 0, z: 0, ry: -Math.PI + 0.1 }];
  const s = Avatar.samplePose(buf, 50);
  // halfway between +3.04 and -3.04 the SHORT way is through ±PI, not through 0
  assert.ok(Math.abs(Math.abs(s.ry) - Math.PI) < 0.11, 'wrapped short-path, got ' + s.ry);
});

test('samplePose: empty/null buffers degrade to null, never throw', () => {
  assert.strictEqual(Avatar.samplePose([], 100), null);
  assert.strictEqual(Avatar.samplePose(null, 100), null);
});

test('setShip/clearShip are null-guarded and additive (Phase 2)', () => {
  // The ship swap must never throw on a missing peer or ship, and must be reversible. These are
  // the guards that keep every existing scape (which never calls setShip) working unchanged.
  assert.strictEqual(typeof Avatar.setShip, 'function', 'setShip is exported');
  assert.strictEqual(typeof Avatar.clearShip, 'function', 'clearShip is exported');
  assert.doesNotThrow(() => Avatar.setShip(null, null, null), 'null peer/ship is a no-op');
  assert.doesNotThrow(() => Avatar.clearShip(null), 'clearShip on null is a no-op');
  assert.doesNotThrow(() => Avatar.setShip(null, {}, {}), 'a peer without a ship scene is a no-op');
});
