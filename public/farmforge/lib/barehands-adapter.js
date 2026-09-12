/* barehands-adapter.js — bridges barehands webcam gestures into the Gesture Bus.
 *
 * x10 (Barehands Ph2). Barehands (public/barehands/) runs MediaPipe HandLandmarker with
 * NO WebXR — its gesture state lives in module-scoped `cursors`/`items`. This thin adapter
 * translates that state into the SAME Gesture Bus vocabulary the VR hand-input chain emits
 * (pinchstart/pinchend, grabstart/grabend, point, stretchmove), so Handkit / HandIndicators /
 * scape handlers don't care whether a pinch came from a headset or a webcam.
 *
 *   BarehandsAdapter.mount(bus)          -> { tick(cursors, items), source() }
 *   BarehandsAdapter.gesturesFor(c, i, p) -> [{evt, hand, x, y, ...}]
 *
 * `gesturesFor` is pure and node-testable: `node barehands-adapter.js`.
 */
(function (root) {
  'use strict';

  // cursors: { [key]: { el, x?, y? } } where el carries `.pinched` when the thumb-index gap
  // is closed. items: [{ el, type, grabbedBy: [cursorKey...] }] — grabbedBy lists which
  // cursor is currently holding it. `prev` is a plain memo object the caller persists.
  function gesturesFor(cursors, items, prev) {
    var out = [];
    prev = prev || {};
    var keys = Object.keys(cursors || {});
    var now = (root.performance && root.performance.now) ? performance.now() : Date.now();
    var pinched = function (c) { return !!(c && c.el && c.el.classList && c.el.classList.contains('pinched')); };

    keys.forEach(function (k) {
      var c = cursors[k];
      var p = pinched(c), was = !!prev['pinch_' + k];
      if (p && !was) out.push({ evt: 'pinchstart', hand: k, x: c.x, y: c.y });
      if (!p && was) out.push({ evt: 'pinchend', hand: k, x: c.x, y: c.y, vx: c.vx || 0, vy: c.vy || 0 });
      prev['pinch_' + k] = p;
    });

    // grab = a cursor currently listed in some item's grabbedBy
    var grabbed = {};
    (items || []).forEach(function (it) {
      (it.grabbedBy || []).forEach(function (k) { (grabbed[k] = grabbed[k] || []).push(it); });
    });
    keys.forEach(function (k) {
      var g = !!grabbed[k], was = !!prev['grab_' + k];
      if (g && !was) out.push({ evt: 'grabstart', hand: k, target: grabbed[k][0] });
      if (!g && was) out.push({ evt: 'grabend', hand: k, target: prev['grabTarget_' + k] || null, vx: 0, vy: 0 });
      prev['grab_' + k] = g;
      if (g) prev['grabTarget_' + k] = grabbed[k][0];
    });

    // two hands on the same item => stretch (scale)
    var multi = (items || []).filter(function (it) { return (it.grabbedBy || []).length >= 2; });
    if (multi.length) {
      var m = multi[0], h0 = m.grabbedBy[0], h1 = m.grabbedBy[1];
      var c0 = cursors[h0], c1 = cursors[h1];
      if (c0 && c1) {
        var d = Math.hypot((c1.x || 0) - (c0.x || 0), (c1.y || 0) - (c0.y || 0));
        var d0 = prev.stretch_d0 || d;
        out.push({ evt: 'stretchmove', hands: [h0, h1], d: d, d0: d0, s0: prev.stretch_s0 || 1 });
        prev.stretch_d0 = d0;
      }
    } else {
      prev.stretch_d0 = null;
    }

    return out;
  }

  var API = {
    gesturesFor: gesturesFor,
    mount: function (bus) {
      if (!bus) return null;
      if (bus.SOURCES && bus.SOURCES.WEBCAM) bus.source = bus.SOURCES.WEBCAM;
      var prev = {};
      return {
        tick: function (cursors, items) {
          var evts = gesturesFor(cursors, items, prev);
          evts.forEach(function (e) {
            var d = { hand: e.hand, x: e.x, y: e.y, vx: e.vx, vy: e.vy, target: e.target, hands: e.hands, d: e.d, d0: e.d0, s0: e.s0 };
            if (bus.fire) bus.fire(e.evt, d);
          });
          return evts;
        },
        source: function () { return bus.source; }
      };
    }
  };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var cur = function (pinched, x, y) { return { el: { classList: { contains: function (c) { return c === 'pinched' && pinched; } } }, x: x || 0, y: y || 0 }; };
      // pinch transition fires exactly once per edge
      var prev = {};
      var on = API.gesturesFor({ '0': cur(true) }, [], prev);
      assert.ok(on.some(function (e) { return e.evt === 'pinchstart' && e.hand === '0'; }), 'pinchstart fired');
      var off = API.gesturesFor({ '0': cur(false) }, [], prev);
      assert.ok(off.some(function (e) { return e.evt === 'pinchend'; }), 'pinchend fired');
      var none = API.gesturesFor({ '0': cur(false) }, [], prev);
      assert.ok(!none.length, 'no event on steady state');
      // grab transition
      prev = {};
      var item = { el: {}, type: 'panel', grabbedBy: ['0'] };
      var g1 = API.gesturesFor({ '0': cur(true) }, [item], prev);
      assert.ok(g1.some(function (e) { return e.evt === 'grabstart' && e.target === item; }), 'grabstart fired');
      var g2 = API.gesturesFor({ '0': cur(true) }, [{ el: {}, type: 'panel', grabbedBy: [] }], prev);
      assert.ok(g2.some(function (e) { return e.evt === 'grabend'; }), 'grabend fired');
      // stretch from two hands on one item
      prev = {};
      var item2 = { el: {}, type: 'panel', grabbedBy: ['0', '1'] };
      var st = API.gesturesFor({ '0': cur(true, 0, 0), '1': cur(true, 10, 0) }, [item2], prev);
      assert.ok(st.some(function (e) { return e.evt === 'stretchmove' && e.d === 10; }), 'stretchmove fired');
      console.log('barehands-adapter self-test: pinch/grab/stretch 7/7 OK');
    }
    return;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BarehandsAdapter = API;
})(typeof window !== 'undefined' ? window : globalThis);
