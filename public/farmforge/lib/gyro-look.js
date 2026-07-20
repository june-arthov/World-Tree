/* gyro-look.js — look about with the phone's gyroscope (rnd/MOBILE-GYRO-LOOK.md P1).
 *
 * Auto-detects a device-orientation-capable device; when enabled, tilting/turning the phone drives
 * the camera's look direction. Reuses the proven quaternion math from app.js's mobile gaze-look:
 *   euler(beta, alpha, -gamma, 'YXZ') → camera.quaternion → × q0(-90°X) → × q1(-screenOrient Z).
 *
 * iOS/iPadOS 13+ requires a USER GESTURE + DeviceOrientationEvent.requestPermission() — so enable()
 * must be called from a click/tap. The choice is persisted; default OFF (never hijack look silently).
 * recenter() makes whichever way you're facing "forward". Kill via disable().
 *
 *   GyroLook.mount(THREE, { getCamera, onEnable, onDisable, persistKey })
 *     -> { available, isOn, enable, disable, toggle, recenter, wantsOn }
 */
(function (root) {
  'use strict';
  function stub() { return { available: false, isOn: function () { return false; }, enable: function () { return Promise.resolve(false); }, disable: function () {}, toggle: function () { return Promise.resolve(false); }, recenter: function () {}, wantsOn: function () { return false; } }; }
  if (typeof window === 'undefined') { root.GyroLook = { mount: function () { return stub(); } }; if (typeof module !== 'undefined' && module.exports) module.exports = root.GyroLook; return; }

  function mount(THREE, opts) {
    opts = opts || {};
    var getCam = opts.getCamera || function () { return opts.camera || null; };
    var onEnable = opts.onEnable || function () {};
    var onDisable = opts.onDisable || function () {};
    var KEY = opts.persistKey || 'gyroLookOn';

    var available = !!(THREE && typeof window.DeviceOrientationEvent !== 'undefined');
    if (!available) return stub();

    var on = false, handler = null, asked = false;
    var euler = new THREE.Euler(0, 0, 0, 'YXZ');
    var q0 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));   // -90° around X (device→world)
    var q1 = new THREE.Quaternion();
    var zAxis = new THREE.Vector3(0, 0, 1);
    var _lastA = 0, _lastB = 0, _lastG = 0;          // last raw radians (for recenter)
    var a0 = 0, b0 = 0, g0 = 0;                       // recenter baseline (look centers here)
    // x10 options (persisted per device)
    var gain = 1, invertY = false;
    // P3: EMA smoothing + dead-zone — kill phone-gyro jitter. smooth = slerp factor toward the target
    // each event (1 = raw/instant, lower = smoother but laggier); deadzone (rad) skips micro-tremor
    // when you hold still. Persisted per device.
    var smooth = 0.35, deadzone = 0.006;
    var qT = new THREE.Quaternion();   // reusable target quaternion (no per-event alloc)
    try { var pg = parseFloat(localStorage.getItem(KEY + ':gain')); if (pg > 0) gain = Math.max(0.3, Math.min(4, pg)); } catch (e) {}
    try { invertY = localStorage.getItem(KEY + ':invY') === '1'; } catch (e) {}
    try { var psm = parseFloat(localStorage.getItem(KEY + ':smooth')); if (psm > 0) smooth = Math.max(0.08, Math.min(1, psm)); } catch (e) {}
    function wrap(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

    async function requestPermission() {
      if (asked) return true;
      asked = true;
      if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
        try { return (await window.DeviceOrientationEvent.requestPermission()) === 'granted'; }
        catch (e) { return false; }
      }
      return true;   // Android / non-gated
    }

    function apply(ev) {
      var cam = getCam(); if (!cam) return;
      var alpha = ev.alpha ? THREE.MathUtils.degToRad(ev.alpha) : 0;
      var beta = ev.beta ? THREE.MathUtils.degToRad(ev.beta) : 0;
      var gamma = ev.gamma ? THREE.MathUtils.degToRad(ev.gamma) : 0;
      var orient = window.orientation ? THREE.MathUtils.degToRad(window.orientation) : 0;
      _lastA = alpha; _lastB = beta; _lastG = gamma;
      // look = baseline + gain × (deviation from recenter point); invertY flips pitch. gain 1 +
      // zero baseline == the original absolute head-tracking behavior.
      var a = a0 + wrap(alpha - a0) * gain + yawNudge;   // + P3 touch-drag yaw nudge
      var b = b0 + (beta - b0) * gain * (invertY ? -1 : 1);
      var g = g0 + wrap(gamma - g0) * gain;
      euler.set(b, a, -g, 'YXZ');
      qT.setFromEuler(euler);          // build the TARGET orientation, don't write the camera yet
      qT.multiply(q0);
      q1.setFromAxisAngle(zAxis, -orient);
      qT.multiply(q1);
      // P3: dead-zone (ignore micro-tremor while holding still) + EMA slerp (low-pass the rest)
      if (cam.quaternion.angleTo(qT) < deadzone) return;
      if (smooth >= 1) cam.quaternion.copy(qT); else cam.quaternion.slerp(qT, smooth);
    }

    // P3 touch-blend: a horizontal touch-drag nudges YAW on top of gyro (turn past your shoulder
    // without turning your body). Guarded — ignores touches that start on UI (buttons/inputs/links)
    // so the rest of the interface keeps working. Only active while gyro is ON.
    var yawNudge = 0, touchBlend = true, _touchX = null;
    try { touchBlend = localStorage.getItem(KEY + ':touch') !== '0'; } catch (e) {}
    function _isUI(t) { try { return !!(t && t.closest && t.closest('button,input,select,textarea,a,[data-no-gyro]')); } catch (e) { return false; } }
    function _tStart(e) { if (!on || !touchBlend || !e.touches || e.touches.length !== 1 || _isUI(e.target)) { _touchX = null; return; } _touchX = e.touches[0].clientX; }
    function _tMove(e) { if (_touchX == null || !e.touches || !e.touches.length) return; var x = e.touches[0].clientX; yawNudge += (x - _touchX) * 0.005; _touchX = x; }   // ~0.005 rad/px
    function _tEnd() { _touchX = null; }
    function _touchOn(add) { var m = add ? 'addEventListener' : 'removeEventListener'; window[m]('touchstart', _tStart, { passive: true }); window[m]('touchmove', _tMove, { passive: true }); window[m]('touchend', _tEnd, { passive: true }); window[m]('touchcancel', _tEnd, { passive: true }); }
    function setTouchBlend(b) { touchBlend = !!b; try { localStorage.setItem(KEY + ':touch', touchBlend ? '1' : '0'); } catch (e) {} }

    async function enable() {
      if (on) return true;
      var ok = await requestPermission();
      if (!ok) { try { localStorage.setItem(KEY, '0'); } catch (e) {} return false; }
      handler = apply;
      window.addEventListener('deviceorientation', handler, true);
      _touchOn(true);
      on = true;
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
      try { onEnable(); } catch (e) {}
      return true;
    }
    function disable() {
      if (!on) return;
      if (handler) window.removeEventListener('deviceorientation', handler, true);
      _touchOn(false); yawNudge = 0;
      handler = null; on = false;
      try { localStorage.setItem(KEY, '0'); } catch (e) {}
      try { onDisable(); } catch (e) {}
    }
    function toggle() { return on ? (disable(), Promise.resolve(false)) : enable(); }
    function recenter() { a0 = _lastA; b0 = _lastB; g0 = _lastG; yawNudge = 0; }   // face-forward = wherever you point now (clears touch nudge)
    function setGain(v) { gain = Math.max(0.3, Math.min(4, +v || 1)); try { localStorage.setItem(KEY + ':gain', String(gain)); } catch (e) {} }
    function setInvertY(b) { invertY = !!b; try { localStorage.setItem(KEY + ':invY', invertY ? '1' : '0'); } catch (e) {} }
    function setSmooth(v) { smooth = Math.max(0.08, Math.min(1, +v || 0.35)); try { localStorage.setItem(KEY + ':smooth', String(smooth)); } catch (e) {} }   // P3: 1=raw, lower=smoother

    var api = {
      available: true,
      isOn: function () { return on; },
      enable: enable, disable: disable, toggle: toggle, recenter: recenter,
      setGain: setGain, getGain: function () { return gain; },
      setInvertY: setInvertY, getInvertY: function () { return invertY; },
      setSmooth: setSmooth, getSmooth: function () { return smooth; },
      setTouchBlend: setTouchBlend, getTouchBlend: function () { return touchBlend; },
      wantsOn: function () { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } },
    };
    root.__gyroLook = api;
    return api;
  }

  root.GyroLook = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.GyroLook;
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/gyro-look.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  var s = module.exports.mount(null, {});
  assert.strictEqual(s.available, false, 'headless → not available, no throw');
  assert.strictEqual(s.isOn(), false);
  console.log('gyro-look self-test: 3/3 OK');
}
