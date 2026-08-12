'use strict';
/* inputcheck.js — INPUT capability probe. The sibling of gpucheck.js: pure detection, mounts no UI.
 * Answers "what can this person actually control the field WITH?" so a scape can adapt instead of
 * assuming a mouse.
 *
 *   InputCheck.snapshot()          -> what is present RIGHT NOW (sync, cheap)
 *   await InputCheck.probe()       -> the same plus XR session-support questions (async)
 *   InputCheck.scheme(snap)        -> the recommended control scheme + why  (PURE, node-testable)
 *   InputCheck.watch(cb)           -> cb on gamepad connect/disconnect and XR session change
 *
 * ── THREE TRAPS THIS HANDLES, because each one produces a CONFIDENT WRONG ANSWER ────────────────
 *
 * 1. navigator.getGamepads() RETURNS NOTHING UNTIL A BUTTON IS PRESSED. Browsers hide gamepads until
 *    the user interacts, for fingerprinting reasons. So a probe run at page load reports "no
 *    controllers" on a machine with a controller plugged in — and a UI that adapts on that answer
 *    adapts wrongly. `gamepads.trustworthy` is false until we have seen a connect event or a
 *    non-empty poll, and callers are expected to respect it rather than treat 0 as fact.
 *
 * 2. IN AN XR SESSION, CONTROLLERS DO NOT COME THROUGH getGamepads(). They arrive as
 *    session.inputSources with a targetRayMode and a profile list. A Quest with both controllers up
 *    can therefore report zero gamepads and still be fully controllable. XR input is read separately
 *    and never inferred from the Gamepad API.
 *
 * 3. TOUCH SUPPORT IS NOT A TOUCH DEVICE. maxTouchPoints > 0 is true on plenty of laptops with
 *    touchscreens and on some desktops with none, and hasTouch says nothing about whether the person
 *    is USING touch. It is reported as a capability and never as an identity.
 *
 * Node self-test: `node public/farmforge/lib/inputcheck.js`
 */
(function (root) {
  var API = {};

  // ── the pure part: given a snapshot, what should the UI do? node-testable, no browser needed ─────
  // Ordered by DIRECTNESS — the most embodied input a person actually has present wins, because
  // someone holding Quest controllers does not want a mouse cursor even though a mouse also exists.
  function scheme(s) {
    s = s || {};
    if (s.xr && s.xr.active) {
      if (s.xr.hands > 0) {
        return { id: 'xr-hands', label: 'hand tracking',
          why: 'an XR session is running and ' + s.xr.hands + ' hand(s) are tracked',
          pointer: 'pinch', move: 'gaze + pinch-drag', ui: 'in-world panels at arm\'s length' };
      }
      if (s.xr.controllers > 0) {
        return { id: 'xr-controllers', label: 'XR controllers',
          why: 'an XR session is running with ' + s.xr.controllers + ' tracked controller(s)',
          pointer: 'ray + trigger', move: 'thumbstick', ui: 'in-world panels, thumbstick locomotion' };
      }
      return { id: 'xr-gaze', label: 'gaze only',
        why: 'an XR session is running but no hands or controllers are tracked',
        pointer: 'gaze dwell', move: 'teleport targets', ui: 'large targets, no small controls' };
    }
    // Not in a session. A headset browsing flatscreen still deserves the VR entry offered.
    if (s.gamepads && s.gamepads.count > 0) {
      return { id: 'gamepad', label: 'gamepad',
        why: (s.gamepads.ids[0] || 'a gamepad') + ' is connected',
        pointer: 'stick + A', move: 'left stick', ui: 'focus ring, no hover-only affordances' };
    }
    if (s.coarsePointer && s.maxTouchPoints > 0) {
      return { id: 'touch', label: 'touch',
        why: 'the primary pointer is coarse and the screen reports touch points',
        pointer: 'tap', move: 'drag', ui: '44px targets, nothing hover-only' };
    }
    return { id: 'pointer', label: 'mouse + keyboard',
      why: 'a fine pointer is present and no more direct input was found',
      pointer: 'click', move: 'WASD / drag', ui: 'hover affordances are safe here' };
  }

  API.scheme = scheme;

  // ── the browser half ────────────────────────────────────────────────────────────────────────────
  if (typeof navigator !== 'undefined' && typeof window !== 'undefined') {
    var sawGamepadEvent = false;
    try {
      window.addEventListener('gamepadconnected', function () { sawGamepadEvent = true; });
      window.addEventListener('gamepaddisconnected', function () { sawGamepadEvent = true; });
    } catch (e) { /* non-issue on exotic browsers */ }

    function pads() {
      var list = [];
      try {
        var gp = navigator.getGamepads ? navigator.getGamepads() : [];
        for (var i = 0; i < gp.length; i++) if (gp[i]) list.push(gp[i]);
      } catch (e) { /* some browsers throw before a gesture */ }
      return list;
    }

    function xrNow() {
      // A live session is the only place XR controllers/hands can be counted from.
      var s = root.__xrSession || (root.renderer && root.renderer.xr && root.renderer.xr.getSession
        && root.renderer.xr.getSession()) || null;
      if (!s || !s.inputSources) return { active: false, controllers: 0, hands: 0, profiles: [] };
      var controllers = 0, hands = 0, profiles = [];
      try {
        Array.prototype.forEach.call(s.inputSources, function (src) {
          if (src.hand) hands++;
          else if (src.targetRayMode === 'tracked-pointer') controllers++;
          if (src.profiles && src.profiles.length) profiles.push(src.profiles[0]);
        });
      } catch (e) { /* inputSources can be live-collection-odd mid-frame */ }
      return { active: true, controllers: controllers, hands: hands, profiles: profiles };
    }

    API.snapshot = function () {
      var gp = pads();
      var mq = function (q) { try { return window.matchMedia(q).matches; } catch (e) { return false; } };
      return {
        xr: xrNow(),
        gamepads: {
          count: gp.length,
          ids: gp.map(function (g) { return String(g.id || '').slice(0, 60); }),
          // See trap 1. Zero gamepads is only a FACT once the browser has had reason to tell us.
          trustworthy: sawGamepadEvent || gp.length > 0
        },
        maxTouchPoints: navigator.maxTouchPoints || 0,
        coarsePointer: mq('(pointer: coarse)'),
        finePointer: mq('(pointer: fine)'),
        hover: mq('(hover: hover)'),
        ua: { mobile: !!(navigator.userAgentData && navigator.userAgentData.mobile) },
        at: Date.now()
      };
    };

    API.probe = async function () {
      var snap = API.snapshot();
      snap.xrSupport = { vr: false, ar: false, checked: false };
      if (navigator.xr && navigator.xr.isSessionSupported) {
        try {
          snap.xrSupport.vr = await navigator.xr.isSessionSupported('immersive-vr');
          snap.xrSupport.ar = await navigator.xr.isSessionSupported('immersive-ar');
          snap.xrSupport.checked = true;
        } catch (e) { /* leave checked:false rather than claim an answer we did not get */ }
      }
      snap.scheme = scheme(snap);
      return snap;
    };

    API.watch = function (cb) {
      if (typeof cb !== 'function') return function () {};
      var fire = function () { try { cb(API.snapshot()); } catch (e) {} };
      window.addEventListener('gamepadconnected', fire);
      window.addEventListener('gamepaddisconnected', fire);
      var iv = setInterval(function () {
        // XR session changes fire no window event we can rely on across browsers, so this polls —
        // slowly, because it is only reading a boolean and two counts.
        fire();
      }, 4000);
      return function () {
        window.removeEventListener('gamepadconnected', fire);
        window.removeEventListener('gamepaddisconnected', fire);
        clearInterval(iv);
      };
    };

    root.InputCheck = API;
  }

  // ── node self-test — the scheme logic is pure, so it can be proven without a headset ─────────────
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      assert.strictEqual(scheme({ xr: { active: true, hands: 2, controllers: 0 } }).id, 'xr-hands',
        'tracked hands win inside a session');
      assert.strictEqual(scheme({ xr: { active: true, hands: 0, controllers: 2 } }).id, 'xr-controllers',
        'controllers are used when no hands are tracked');
      assert.strictEqual(scheme({ xr: { active: true, hands: 0, controllers: 0 } }).id, 'xr-gaze',
        'a session with neither still gets a usable scheme rather than falling through to mouse');

      // THE ONE THAT MATTERS ON A QUEST: in a session, controllers do NOT appear in getGamepads().
      // A snapshot with 0 gamepads and 2 XR controllers must not be called "mouse and keyboard".
      var quest = { xr: { active: true, hands: 0, controllers: 2 }, gamepads: { count: 0, ids: [], trustworthy: false },
        finePointer: true, hover: true };
      assert.strictEqual(scheme(quest).id, 'xr-controllers',
        'XR controllers are read from the session, never inferred from the Gamepad API');

      assert.strictEqual(scheme({ gamepads: { count: 1, ids: ['Xbox Wireless Controller'] } }).id, 'gamepad',
        'a connected pad outranks a mouse — it is the more direct input actually present');
      assert.strictEqual(scheme({ coarsePointer: true, maxTouchPoints: 5 }).id, 'touch',
        'coarse pointer + touch points means touch');
      assert.strictEqual(scheme({ finePointer: true, hover: true }).id, 'pointer',
        'and the fallback is mouse + keyboard');
      assert.strictEqual(scheme({}).id, 'pointer', 'an empty snapshot degrades rather than throwing');
      assert.strictEqual(scheme(null).id, 'pointer', 'null degrades too');

      // touch SUPPORT is not a touch DEVICE — a laptop with a touchscreen and a mouse is not "touch"
      assert.strictEqual(scheme({ maxTouchPoints: 10, finePointer: true, hover: true, coarsePointer: false }).id,
        'pointer', 'touch points alone do not make it a touch device — the pointer must be coarse');

      assert.ok(scheme({ gamepads: { count: 1, ids: ['Xbox Wireless Controller'] } }).why.indexOf('Xbox') >= 0,
        'the recommendation says WHY, naming the device it found');

      console.log('🟢 inputcheck PASS — XR hands > XR controllers > gaze > gamepad > touch > pointer, '
        + 'a Quest in-session is never mistaken for a mouse, and touch points alone are not a touch device');
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
