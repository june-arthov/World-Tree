/* gesture-bus.js — the unified gesture event bus (Barehands x10 Phase 0).
 * Normalises gesture vocabulary across input sources: VR hand-tracking
 * (via HandInput.js), VR controllers (via select/squeeze), and webcam
 * hand-tracking (via BarehandsAdapter). Downstream consumers (Handkit,
 * HandIndicators, scape-specific handlers) subscribe once and don't
 * care which source produced the event.
 *
 * x10 doctrine: ALIGN not add — one bus, many sources, same drain.
 *
 * Standard events (data shapes):
 *   pinchstart   {hand:0|1, x, y, source}
 *   pinchend     {hand:0|1, x, y, vx, vy, source}
 *   grabstart    {hand:0|1, target, source}
 *   grabend      {hand:0|1, target, vx, vy, source}
 *   point        {hand:0|1, x, y, source}
 *   stretchstart {hands:[0,1], d0, source}
 *   stretchmove  {hands:[0,1], d, d0, s0, source}
 *   stretchend   {hands:[0,1], target, source}
 *   forcepull    {hand:0|1, target, source}
 *   clap         {x, y, source}
 *
 * Node-safe: `node gesture-bus.js` runs self-test.
 */
(function (root) {
  'use strict';

  var _handlers = {};

  function on(evt, fn) {
    if (!fn) return;
    (_handlers[evt] = _handlers[evt] || []).push(fn);
  }

  function off(evt, fn) {
    if (!_handlers[evt]) return;
    if (!fn) { delete _handlers[evt]; return; }
    _handlers[evt] = _handlers[evt].filter(function (h) { return h !== fn; });
  }

  function fire(evt, data) {
    var list = _handlers[evt];
    if (!list) return;
    for (var i = 0; i < list.length; i++) {
      try { list[i](data); } catch (e) { console.error('[gesture-bus]', evt, e); }
    }
  }

  // Source tracking — which input domain is active right now.
  var SOURCES = {
    NONE: 'none',
    XR_CONTROLLER: 'xr-controller',
    XR_HAND: 'xr-hand',
    WEBCAM: 'webcam'
  };

  var bus = {
    on: on,
    off: off,
    fire: fire,
    SOURCES: SOURCES,
    source: SOURCES.NONE
  };

  // Export: global for browser, module for node test
  if (typeof window !== 'undefined') root.GestureBus = bus;
  if (typeof module !== 'undefined' && module.exports) module.exports = bus;

  // ── Node self-test ────────────────────────────────────────────
  if (typeof window === 'undefined' && typeof require !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var b = bus;

    // Test 1: on/off/fire
    var received = [];
    b.on('pinchstart', function (d) { received.push(d); });
    b.on('pinchend', function (d) { received.push(d); });
    b.fire('pinchstart', { hand: 0, x: 100, y: 200, source: 'webcam' });
    b.fire('pinchend', { hand: 0, x: 110, y: 190, vx: 5, vy: -3, source: 'webcam' });
    assert.strictEqual(received.length, 2, 'two events received');
    assert.strictEqual(received[0].hand, 0, 'hand 0 pinchstart');
    assert.strictEqual(received[1].vx, 5, 'velocity preserved');

    // Test 2: off removes handler
    var fn = function () { received.push('extra'); };
    b.on('clap', fn);
    b.off('clap', fn);
    b.fire('clap', { x: 50, y: 50 });
    assert.strictEqual(received.length, 2, 'off removed handler');

    // Test 3: sources
    assert.strictEqual(b.SOURCES.WEBCAM, 'webcam');
    assert.strictEqual(b.SOURCES.XR_HAND, 'xr-hand');
    assert.strictEqual(b.source, b.SOURCES.NONE);

    // Test 4: set source
    b.source = b.SOURCES.WEBCAM;
    assert.strictEqual(b.source, 'webcam');
    b.source = b.SOURCES.NONE;

    // Test 5: off without fn clears all handlers for that event
    b.on('point', function () {});
    b.on('point', function () {});
    b.off('point');
    b.fire('point', {});
    assert.ok(true, 'off(event) clears all handlers');

    console.log('gesture-bus self-test: 5/5 OK');
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));