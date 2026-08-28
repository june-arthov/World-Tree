/* barehands-adapter.js — bridges barehands webcam gestures into the Gesture Bus.
 * Phase 2 of Barehands x10. Loaded ONLY when barehands is active.
 * Reads barehands' cursor/item state each frame and fires GestureBus events
 * when state transitions occur (pinch→grab, release→throw, stretch, forcepull, clap).
 *
 * The adapter does NOT modify barehands itself. It observes barehands' public
 * DOM state (cursor elements, item classes) and fires corresponding bus events.
 * This is the x10 alignment: same drain, new source.
 *
 * Mount: var adapter = BarehandsAdapter.mount({ bus: GestureBus, camera: getCameraFn });
 *       // camera fn returns THREE.Camera for screen→world projection (when in a 3D scape)
 * Dispose: adapter.dispose();
 */
(function (root) {
  'use strict';

  function mount(opts) {
    opts = opts || {};
    var bus = opts.bus || (root.GestureBus);
    var getCamera = opts.camera || function () { return null; };
    if (!bus) { console.warn('[barehands-adapter] no GestureBus — not bridging'); return null; }

    // ── State tracking ──────────────────────────────────────────────
    var prevState = [
      { pinched: false, grabbing: null, x: 0, y: 0, vx: 0, vy: 0 },
      { pinched: false, grabbing: null, x: 0, y: 0, vx: 0, vy: 0 }
    ];
    var bothHandsPinching = false;   // stretch detection
    var stretchStart = null;         // { d0, target }
    var clawHeldSince = 0;            // force-pull: claw pose held >2s
    var CLAW_HOLD_MS = 2000;
    var disposed = false;

    // ── Read barehands cursor state from DOM ────────────────────────
    // Barehands renders cursors as div.cursor elements with classes:
    //   .pinched  — thumb-index closed (pinch active)
    //   Items have .grabbed — currently held by a cursor
    // We read the DOM because barehands' internals are in a closure.
    function readCursors() {
      var cursors = document.querySelectorAll('.cursor');
      var state = [];
      for (var i = 0; i < 2; i++) {
        var el = cursors[i];
        if (!el) { state.push({ pinched: false, x: 0, y: 0 }); continue; }
        var rect = el.getBoundingClientRect();
        state.push({
          pinched: el.classList.contains('pinched'),
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2
        });
      }
      return state;
    }

    function findGrabbedItem(handIdx) {
      // Barehands stores which items are grabbed via .grabbedBy array on item objects,
      // but from the DOM we can check for .grabbed items and match by cursor index.
      var grabbed = document.querySelectorAll('.grabbed');
      for (var j = 0; j < grabbed.length; j++) {
        // Check if this item is grabbed by this hand
        var item = grabbed[j];
        if (item._barehandsGrabBy === handIdx) return item;
      }
      return null;
    }

    // ── Project 2D screen coords → 3D world (when in a 3D scape) ────
    function screenToWorld(sx, sy) {
      var cam = getCamera();
      if (!cam) return null;
      // Unproject screen center + depth=5 to get a 3D direction
      var THREE = root.THREE;
      if (!THREE) return null;
      var ndc = new THREE.Vector3((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1, 0.5);
      ndc.unproject(cam);
      var dir = ndc.sub(cam.position).normalize();
      return { origin: cam.position.clone(), dir: dir };
    }

    // ── Per-frame tick ──────────────────────────────────────────────
    function tick() {
      if (disposed) return;

      var cur = readCursors();
      bus.source = bus.SOURCES.WEBCAM;   // declare webcam active

      for (var i = 0; i < 2; i++) {
        var prev = prevState[i];
        var now = cur[i];
        if (!now) continue;

        // Pinch start
        if (now.pinched && !prev.pinched) {
          var wp = screenToWorld(now.x, now.y);
          bus.fire('pinchstart', { hand: i, x: now.x, y: now.y, source: 'webcam', world: wp });
        }

        // Pinch end — velocity from frame delta
        if (!now.pinched && prev.pinched) {
          var vx = now.x - prev.x;
          var vy = now.y - prev.y;
          var wp2 = screenToWorld(now.x, now.y);
          bus.fire('pinchend', { hand: i, x: now.x, y: now.y, vx: vx, vy: vy, source: 'webcam', world: wp2 });
        }

        // Point (while not pinching — cursor moves over scene)
        if (!now.pinched) {
          var wp3 = screenToWorld(now.x, now.y);
          bus.fire('point', { hand: i, x: now.x, y: now.y, source: 'webcam', world: wp3 });
        }

        prev.pinched = now.pinched;
        prev.x = now.x;
        prev.y = now.y;
        prev.vx = (now.x - prev.x) || 0;
        prev.vy = (now.y - prev.y) || 0;
      }

      // ── Stretch detection (two hands pinching same item) ──────────
      var bothPinching = cur[0] && cur[0].pinched && cur[1] && cur[1].pinched;
      if (bothPinching && !bothHandsPinching) {
        var d0 = Math.hypot(cur[1].x - cur[0].x, cur[1].y - cur[0].y);
        stretchStart = { d0: d0, target: null };
        bus.fire('stretchstart', { hands: [0, 1], d0: d0, source: 'webcam' });
        bothHandsPinching = true;
      } else if (bothPinching && bothHandsPinching && stretchStart) {
        var d = Math.hypot(cur[1].x - cur[0].x, cur[1].y - cur[0].y);
        bus.fire('stretchmove', {
          hands: [0, 1], d: d, d0: stretchStart.d0,
          s0: stretchStart.d0 > 0 ? d / stretchStart.d0 : 1,
          source: 'webcam'
        });
      } else if (!bothPinching && bothHandsPinching) {
        bus.fire('stretchend', { hands: [0, 1], target: null, source: 'webcam' });
        bothHandsPinching = false;
        stretchStart = null;
      }

      requestAnimationFrame(tick);
    }

    // ── Clap detection ──────────────────────────────────────────────
    // Barehands fires its own clap internally, but we observe it via DOM:
    // two open palms close together triggers a scene reset.
    // The adapter listens for barehands' clap event on the window.
    function onBarehandsClap(e) {
      bus.fire('clap', { x: (e && e.detail && e.detail.x) || window.innerWidth / 2, y: (e && e.detail && e.detail.y) || window.innerHeight / 2, source: 'webcam' });
    }

    // ── Force-pull detection ────────────────────────────────────────
    // Barehands' claw pose: hand closed with fingers hooked for >2s then
    // snapped open triggers forcepull. We detect it by watching for
    // the claw CSS class on the cursor, or we can listen for barehands'
    // internal event. For Phase 2, we'll use a custom event barehands
    // can dispatch.
    function onBarehandsForcepull(e) {
      bus.fire('forcepull', { hand: (e && e.detail && e.detail.hand) || 0, target: null, source: 'webcam' });
    }

    // ── Grab/release from barehands item state ──────────────────────
    // Barehands fires custom events on grab/release that we can capture.
    function onBarehandsGrab(e) {
      bus.fire('grabstart', { hand: (e && e.detail && e.detail.hand) || 0, target: e && e.detail && e.detail.target, source: 'webcam' });
    }
    function onBarehandsRelease(e) {
      bus.fire('grabend', { hand: (e && e.detail && e.detail.hand) || 0, target: e && e.detail && e.detail.target, vx: e && e.detail && e.detail.vx || 0, vy: e && e.detail && e.detail.vy || 0, source: 'webcam' });
    }

    // ── Subscribe to barehands DOM events ───────────────────────────
    // These are custom events that barehands dispatches (or will dispatch)
    // on window for the adapter to pick up. Phase 2 adds a small dispatch
    // to barehands' own grab/clap/forcepull code paths.
    window.addEventListener('barehands-clap', onBarehandsClap);
    window.addEventListener('barehands-forcepull', onBarehandsForcepull);
    window.addEventListener('barehands-grab', onBarehandsGrab);
    window.addEventListener('barehands-release', onBarehandsRelease);

    // ── Start the per-frame observation ─────────────────────────────
    var rafId = requestAnimationFrame(tick);

    function dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('barehands-clap', onBarehandsClap);
      window.removeEventListener('barehands-forcepull', onBarehandsForcepull);
      window.removeEventListener('barehands-grab', onBarehandsGrab);
      window.removeEventListener('barehands-release', onBarehandsRelease);
      bus.source = bus.SOURCES.NONE;
    }

    return { dispose: dispose, tick: tick };
  }

  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BarehandsAdapter = API;
})(typeof window !== 'undefined' ? window : globalThis);