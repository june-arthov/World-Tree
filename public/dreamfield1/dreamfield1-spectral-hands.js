/* dreamfield1-spectral-hands.js — the blue spectral hand AS the wearer of a verb-addon.
 *
 * Bridges spectralhands.js (the living blue hand — hand-tracking + controller glove, BLUE 0x6fd8ff)
 * to the hands engine (dreamfield1-hands.js verbs + dreamfield1-hand-rig.js loop). The relation:
 *
 *     spectral hand  =  the WEARER (the primal tool — "the blue hand as the primal tool", wrist-palette)
 *     verb-addon     =  the WORN TOOL (claw1 = grappler, punch glove, booster, …)
 *     hand-rig       =  the LOOP (fire → grab → catapult)
 *
 * The bridge wires them every frame:
 *     the WRIST joint  →  the rig's anchor (wear-point)
 *     the PINCH        →  fire (thumb-tip ↔ index-tip close) / release (apart)
 * The spectral fingers stay visible — the living hand is not replaced, it is ARMED.
 *
 * Pure helpers pinchGesture(joints) + wristFrom(joints) are node-testable:
 *     `node public/dreamfield1/dreamfield1-spectral-hands.js`
 */
(function (root) {
  'use strict';

  function dist(ax, ay, az, bx, by, bz) {
    var dx = ax - bx, dy = ay - by, dz = az - bz;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  // a joint may be a THREE.Object3D (has .position) or a bare {x,y,z}; normalise to a point
  function posOf(j) {
    if (!j) return null;
    if (j.position && typeof j.position === 'object') return j.position;
    if (typeof j.x === 'number') return j;
    return null;
  }

  // pure: is the hand pinching? thumb-tip vs index-finger-tip, closed under `threshold` (default 2cm).
  function pinchGesture(joints, threshold) {
    if (threshold == null) threshold = 0.02;
    var thumb = posOf(joints && joints['thumb-tip']);
    var index = posOf(joints && joints['index-finger-tip']);
    if (!thumb || !index) return { pinching: false, strength: 0, distance: Infinity };
    var d = dist(thumb.x, thumb.y, thumb.z, index.x, index.y, index.z);
    return { pinching: d < threshold, strength: Math.max(0, 1 - d / threshold), distance: d };
  }

  // pure: the wear-point — the wrist joint's world position (the anchor the tool rides).
  function wristFrom(joints) {
    var w = posOf(joints && joints.wrist);
    return w ? { x: w.x, y: w.y, z: w.z } : null;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var hand = opts.hand;                          // the xr.getHand(i) Object3D (joints populate in hand mode)
    var Hands = root.Dreamfield1Hands, Rig = root.Dreamfield1HandRig;
    if (!hand || !Hands || !Rig) return null;
    var wasPinching = false;

    var rig = Rig.mount({
      THREE: THREE,
      scene: opts.scene,
      addon: opts.addon || Hands.buildHandAddon({}),
      getAnchor: function () { return wristFrom(hand.joints) || { x: 0, y: 0, z: 0 }; },
      hitTest: opts.hitTest || function () { return null; },
      onEffect: opts.onEffect || function () {}
    });
    if (!rig) return null;

    function update() {
      var g = pinchGesture(hand.joints, opts.pinchThreshold);
      if (g.pinching && !wasPinching) rig.fire();
      else if (!g.pinching && wasPinching) rig.release();
      wasPinching = g.pinching;
      rig.tick();
    }

    return { update: update, rig: rig, pinch: function () { return pinchGesture(hand.joints, opts.pinchThreshold); }, wrist: function () { return wristFrom(hand.joints); } };
  }

  var API = { pinchGesture: pinchGesture, wristFrom: wristFrom, mount: mount };
  root.Dreamfield1SpectralHands = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test (pure only) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var joints = {
      'thumb-tip': { x: 0, y: 0, z: 0 },
      'index-finger-tip': { x: 0.01, y: 0, z: 0 },   // 1cm apart → pinching (threshold 2cm)
      'wrist': { x: 0, y: -0.1, z: 0.05 }
    };
    var pg = pinchGesture(joints, 0.02);
    assert.strictEqual(pg.pinching, true, '1cm apart = pinching');
    assert.ok(Math.abs(pg.distance - 0.01) < 1e-9, 'distance is 1cm');
    assert.ok(pg.strength > 0 && pg.strength < 1, 'strength in (0,1)');
    var far = { 'thumb-tip': { x: 0, y: 0, z: 0 }, 'index-finger-tip': { x: 0.1, y: 0, z: 0 }, 'wrist': { x: 0, y: -0.1, z: 0.05 } };
    assert.strictEqual(pinchGesture(far, 0.02).pinching, false, '10cm apart = open');
    assert.strictEqual(pinchGesture({}, 0.02).pinching, false, 'missing joints → open');
    var w = wristFrom(joints);
    assert.ok(w && w.y === -0.1 && w.z === 0.05, 'wrist position read');
    assert.strictEqual(wristFrom({}), null, 'no wrist → null');
    // Object3D-shaped joints (has .position) also work
    var o3d = { 'thumb-tip': { position: { x: 0, y: 0, z: 0 } }, 'index-finger-tip': { position: { x: 0.005, y: 0, z: 0 } }, wrist: { position: { x: 1, y: 2, z: 3 } } };
    assert.strictEqual(pinchGesture(o3d, 0.02).pinching, true, 'Object3D joints → pinch');
    assert.strictEqual(wristFrom(o3d).x, 1, 'Object3D wrist → point');
    console.log('🟢 dreamfield1-spectral-hands PASS — pinch detects thumb↔index close, wrist is the wear-point');
  }
})(typeof window !== 'undefined' ? window : globalThis);
