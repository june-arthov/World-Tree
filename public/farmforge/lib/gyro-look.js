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

    var on = false, handler = null, asked = false, yawOffset = 0;
    var euler = new THREE.Euler(0, 0, 0, 'YXZ');
    var q0 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));   // -90° around X (device→world)
    var q1 = new THREE.Quaternion();
    var zAxis = new THREE.Vector3(0, 0, 1);
    var _lastAlpha = 0;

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
      _lastAlpha = alpha;
      euler.set(beta, alpha - yawOffset, -gamma, 'YXZ');
      cam.quaternion.setFromEuler(euler);
      cam.quaternion.multiply(q0);
      q1.setFromAxisAngle(zAxis, -orient);
      cam.quaternion.multiply(q1);
    }

    async function enable() {
      if (on) return true;
      var ok = await requestPermission();
      if (!ok) { try { localStorage.setItem(KEY, '0'); } catch (e) {} return false; }
      handler = apply;
      window.addEventListener('deviceorientation', handler, true);
      on = true;
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
      try { onEnable(); } catch (e) {}
      return true;
    }
    function disable() {
      if (!on) return;
      if (handler) window.removeEventListener('deviceorientation', handler, true);
      handler = null; on = false;
      try { localStorage.setItem(KEY, '0'); } catch (e) {}
      try { onDisable(); } catch (e) {}
    }
    function toggle() { return on ? (disable(), Promise.resolve(false)) : enable(); }
    function recenter() { yawOffset = _lastAlpha; }   // face-forward = wherever you're pointing now

    var api = {
      available: true,
      isOn: function () { return on; },
      enable: enable, disable: disable, toggle: toggle, recenter: recenter,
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
