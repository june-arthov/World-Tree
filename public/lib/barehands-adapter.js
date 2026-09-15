/* barehands-adapter.js — bridges barehands webcam gestures into the Gesture Bus.
 *
 * x10 (Barehands Ph2). Barehands (public/barehands/) runs MediaPipe HandLandmarker with
 * NO WebXR, and already announces its gestures as DOM CustomEvents:
 *   'barehands-grab'       -> grab started          (detail: {hand, target, id})
 *   'barehands-release'    -> grab ended w/ velocity (detail: {hand, target, id, vx, vy})
 *   'barehands-forcepull'  -> force-pull succeeded  (detail: {hand, id})
 *   'barehands-clap'       -> clap / scene reset    (detail: {x, y})
 *
 * This adapter listens for those and forwards them into the SAME Gesture Bus vocabulary
 * the VR hand-input chain emits (grabstart/grabend/forcepull/clap), so Handkit /
 * HandIndicators / scape handlers don't care whether a grab came from a headset or a webcam.
 *
 * It works in BOTH deployment shapes:
 *   - SAME-WINDOW  — barehands' CustomEvents arrive on this window directly.
 *   - CROSS-FRAME  — barehands runs in an iframe; it posts
 *                    { __barehands: { type, detail } } where detail is CLONE-SAFE
 *                    (hand/id/x/y/vx/vy — never a DOM node, which postMessage refuses).
 *
 *   BarehandsAdapter.mount(bus)           -> { dispose(), source() }
 *   BarehandsAdapter.mapEvent(t, d)       -> {evt, data} | null   (pure)
 *   BarehandsAdapter.parseMessage(data)   -> {type, detail} | null (pure)
 *
 * `mapEvent` + `parseMessage` are pure and node-testable: `node barehands-adapter.js`.
 */
(function (root) {
  'use strict';

  function mapEvent(type, detail) {
    detail = detail || {};
    switch (type) {
      case 'barehands-grab':
        return { evt: 'grabstart', data: { hand: detail.hand, target: detail.target, id: detail.id } };
      case 'barehands-release':
        return { evt: 'grabend', data: { hand: detail.hand, target: detail.target, id: detail.id, vx: detail.vx || 0, vy: detail.vy || 0 } };
      case 'barehands-forcepull':
        return { evt: 'forcepull', data: { hand: detail.hand, target: detail.id } };
      case 'barehands-clap':
        return { evt: 'clap', data: { x: detail.x, y: detail.y } };
      default:
        return null;
    }
  }

  // Cross-frame message envelope. `detail` must be clone-safe primitives only — a DOM
  // node here would throw DataCloneError on the postMessage side, so the barehands
  // forwarder strips it before sending.
  function parseMessage(data) {
    if (!data || !data.__barehands) return null;
    var b = data.__barehands;
    return { type: b.type, detail: b.detail || {} };
  }

  function mount(bus) {
    if (!bus || typeof window === 'undefined' || !window.addEventListener) return null;
    if (bus.SOURCES && bus.SOURCES.WEBCAM) bus.source = bus.SOURCES.WEBCAM;
    var handlers = [];
    var forward = function (m) { if (m && bus.fire) bus.fire(m.evt, m.data); };

    // same-window: barehands fires DOM CustomEvents
    ['barehands-grab', 'barehands-release', 'barehands-forcepull', 'barehands-clap'].forEach(function (type) {
      var fn = function (e) { forward(mapEvent(type, e && e.detail)); };
      window.addEventListener(type, fn);
      handlers.push({ kind: 'event', type: type, fn: fn });
    });

    // cross-frame: barehands in an iframe posts {__barehands:{type,detail}}
    var msg = function (e) {
      var p = parseMessage(e && e.data);
      if (p) forward(mapEvent(p.type, p.detail));
    };
    window.addEventListener('message', msg);
    handlers.push({ kind: 'message', fn: msg });

    return {
      dispose: function () {
        handlers.forEach(function (h) {
          if (h.kind === 'event') window.removeEventListener(h.type, h.fn);
          else window.removeEventListener('message', h.fn);
        });
      },
      source: function () { return bus.source; }
    };
  }

  var API = { mapEvent: mapEvent, parseMessage: parseMessage, mount: mount };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var g = API.mapEvent('barehands-grab', { hand: '0', target: { id: 'x' }, id: 'x' });
      assert.ok(g && g.evt === 'grabstart' && g.data.hand === '0' && g.data.id === 'x', 'grabstart mapped');
      var r = API.mapEvent('barehands-release', { hand: '0', vx: 12, vy: -3 });
      assert.ok(r && r.evt === 'grabend' && r.data.vx === 12 && r.data.vy === -3, 'grabend keeps velocity');
      var f = API.mapEvent('barehands-forcepull', { hand: '1', id: 'y' });
      assert.ok(f && f.evt === 'forcepull' && f.data.target === 'y', 'forcepull mapped');
      var c = API.mapEvent('barehands-clap', { x: 5, y: 6 });
      assert.ok(c && c.evt === 'clap' && c.data.x === 5, 'clap mapped');
      assert.strictEqual(API.mapEvent('barehands-unknown', {}), null, 'unknown -> null');
      var pm = API.parseMessage({ __barehands: { type: 'barehands-grab', detail: { hand: '0', id: 'x' } } });
      assert.ok(pm && pm.type === 'barehands-grab' && pm.detail.id === 'x', 'cross-frame message parsed');
      assert.strictEqual(API.parseMessage({ someOther: true }), null, 'foreign message ignored');
      console.log('barehands-adapter self-test: 7/7 OK');
    }
    return;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BarehandsAdapter = API;
})(typeof window !== 'undefined' ? window : globalThis);
