/* jellyforge-gestures.js — hand controls as recognised gestures (pure, dual-mode).
 *
 * The child-friendly hand vocabulary: TAP (boost), SWIPE (dash), DRAG (steer), PINCH (pulse),
 * SPREAD (release). Pure classification from a normalised trace, so the DOM/touch layer just
 * feeds points and this module decides what the hand said.
 */
(function (root) {
  'use strict';

  var DEFAULTS = { tapMs: 250, tapPx: 12, swipeSpeed: 0.6 };   // swipeSpeed in px/ms

  // classify a single-pointer trace. trace = { points: [{x,y,t}] }
  function classify(trace, opts) {
    opts = opts || {};
    var tapMs = opts.tapMs != null ? opts.tapMs : DEFAULTS.tapMs;
    var tapPx = opts.tapPx != null ? opts.tapPx : DEFAULTS.tapPx;
    var swipeSpeed = opts.swipeSpeed != null ? opts.swipeSpeed : DEFAULTS.swipeSpeed;
    var pts = trace && trace.points ? trace.points : [];
    if (pts.length < 2) return 'none';
    var p0 = pts[0], p1 = pts[pts.length - 1];
    var dt = p1.t - p0.t;
    var dx = p1.x - p0.x, dy = p1.y - p0.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dt <= tapMs && dist <= tapPx) return 'tap';
    var speed = dist / Math.max(1, dt);
    if (speed >= swipeSpeed) return 'swipe';
    return 'drag';
  }

  // two-pointer: the change in finger separation. negative = closing (pinch), positive = opening (spread)
  function pinchDelta(a0, b0, a1, b1) {
    var d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y);
    var d1 = Math.hypot(a1.x - b1.x, a1.y - b1.y);
    return d1 - d0;
  }

  // classify a two-pointer trace: { start: {a,b}, end: {a,b} }
  function classifyPinch(start, end, opts) {
    opts = opts || {};
    var threshold = opts.pinchPx != null ? opts.pinchPx : 8;
    var d = pinchDelta(start.a, start.b, end.a, end.b);
    if (d <= -threshold) return 'pinch';
    if (d >= threshold) return 'spread';
    return 'none';
  }

  // swipe direction (for a dash): returns the dominant axis + sign
  function swipeDir(trace) {
    var pts = trace && trace.points ? trace.points : [];
    if (pts.length < 2) return null;
    var dx = pts[pts.length - 1].x - pts[0].x, dy = pts[pts.length - 1].y - pts[0].y;
    if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'down' : 'up';
  }

  var API = { DEFAULTS: DEFAULTS, classify: classify, pinchDelta: pinchDelta, classifyPinch: classifyPinch, swipeDir: swipeDir };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // tap: short + still
      assert.strictEqual(classify({ points: [{ x: 5, y: 5, t: 0 }, { x: 7, y: 6, t: 100 }] }), 'tap', 'short + still is a tap');
      // drag: slow movement
      assert.strictEqual(classify({ points: [{ x: 5, y: 5, t: 0 }, { x: 40, y: 30, t: 400 }] }), 'drag', 'slow move is a drag');
      // swipe: fast movement
      assert.strictEqual(classify({ points: [{ x: 5, y: 5, t: 0 }, { x: 300, y: 5, t: 120 }] }), 'swipe', 'fast move is a swipe');
      // long-press (still but held) is NOT a tap — it is a drag (or none)
      assert.notStrictEqual(classify({ points: [{ x: 5, y: 5, t: 0 }, { x: 6, y: 5, t: 1000 }] }), 'tap', 'a held still finger is not a tap');
      // empty / single-point is none
      assert.strictEqual(classify({ points: [{ x: 0, y: 0, t: 0 }] }), 'none', 'a single point is not a gesture');

      // pinch: two fingers closing → negative delta → pinch
      assert.ok(pinchDelta({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 30, y: 0 }, { x: 70, y: 0 }) < 0, 'closing fingers = negative delta');
      assert.strictEqual(classifyPinch({ a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }, { a: { x: 30, y: 0 }, b: { x: 70, y: 0 } }), 'pinch', 'closing = pinch');
      assert.strictEqual(classifyPinch({ a: { x: 30, y: 0 }, b: { x: 70, y: 0 } }, { a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }), 'spread', 'opening = spread');
      assert.strictEqual(classifyPinch({ a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }, { a: { x: 2, y: 0 }, b: { x: 98, y: 0 } }), 'none', 'a tiny change is neither');

      // swipe direction
      assert.strictEqual(swipeDir({ points: [{ x: 0, y: 0, t: 0 }, { x: 200, y: 0, t: 100 }] }), 'right');
      assert.strictEqual(swipeDir({ points: [{ x: 0, y: 0, t: 0 }, { x: 0, y: -200, t: 100 }] }), 'up');

      console.log('🟢 jellyforge-gestures PASS — tap/swipe/drag/pinch/spread/direction');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeGestures = API;
})(typeof window !== 'undefined' ? window : globalThis);
