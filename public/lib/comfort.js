/* comfort.js — 🥽 K10: the VR COMFORT LAYER (rnd/FUTURE-ARCHITECTURE-UTOPIA.md; Nature 2025:
 * unmitigated smooth locomotion sickens 40-70% of users within 15 minutes; dynamic FOV vignette
 * is the cheapest effective mitigation; snap turn is the shipped-platform standard; USER CHOICE
 * is the law).
 *
 * Two comforts, both persisted, both default ON (safety is opt-out):
 *   1. VIGNETTE: a soft radial tunnel (canvas gradient on a camera-child quad) that fades IN
 *      while you smooth-move and OUT when you stop — peripheral motion is what sickens.
 *   2. SNAP TURN: right-stick X snaps yaw ±45° edge-triggered (fires once past 0.7, re-arms
 *      below 0.3) — continuous artificial rotation is the worst offender, so we never do it.
 *
 *   var comfort = Comfort.mount(THREE, { camera, dolly, toast });
 *   comfort.update(dt, moveSpeed01)          — call each XR frame with normalized move magnitude
 *   comfort.snapAxis(x)                      — feed right-stick X; applies ±45° to dolly when armed
 *   comfort.vigOn()/snapOn()/toggleVig()/toggleSnap()
 * Pure helpers snapStep / vigTarget are node-testable: `node comfort.js`.
 */
(function (root) {
  'use strict';

  // pure: edge-triggered snap from a stick axis. state = {armed}; returns -1|0|+1 and mutates state.
  function snapStep(axis, state, hi, lo) {
    hi = hi || 0.7; lo = lo || 0.3;
    if (!state.hasOwnProperty('armed')) state.armed = true;
    if (state.armed && axis >= hi) { state.armed = false; return 1; }
    if (state.armed && axis <= -hi) { state.armed = false; return -1; }
    if (!state.armed && Math.abs(axis) <= lo) state.armed = true;
    return 0;
  }
  // pure: vignette opacity target from normalized move speed (0..1) — eases in fast, caps at 0.55
  function vigTarget(speed01, enabled) {
    if (!enabled) return 0;
    var s = Math.max(0, Math.min(1, +speed01 || 0));
    return s < 0.05 ? 0 : 0.25 + s * 0.3;
  }

  var API = { snapStep: snapStep, vigTarget: vigTarget };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var st = {};
      assert.strictEqual(snapStep(0.9, st), 1, 'fires on push');
      assert.strictEqual(snapStep(0.9, st), 0, 'held stick fires ONCE');
      assert.strictEqual(snapStep(0.1, st), 0, 're-arms silently');
      assert.strictEqual(snapStep(-0.9, st), -1, 'fires the other way after re-arm');
      assert.strictEqual(snapStep(-0.5, st), 0, 'half-return does NOT re-arm (0.3 hysteresis)');
      assert.strictEqual(vigTarget(0, true), 0, 'still = no tunnel');
      assert.ok(vigTarget(1, true) <= 0.56 && vigTarget(1, true) > 0.5, 'full speed capped');
      assert.strictEqual(vigTarget(1, false), 0, 'disabled = never');
      console.log('comfort self-test: 8/8 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var camera = opts.camera, dolly = opts.dolly;
    var toast = opts.toast || function () {};
    if (!THREE || !camera) return null;
    var vig = (function () { try { return localStorage.getItem('wt_comfort_vig') !== '0'; } catch (e) { return true; } })();
    var snap = (function () { try { return localStorage.getItem('wt_comfort_snap') !== '0'; } catch (e) { return true; } })();

    // the tunnel: radial gradient (clear center -> black edge) on a camera-child quad
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    var g = cv.getContext('2d');
    var grad = g.createRadialGradient(128, 128, 52, 128, 128, 128);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.72, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    var mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    var quad = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), mat);
    quad.position.set(0, 0, -0.4); quad.renderOrder = 99990; quad.visible = false;
    camera.add(quad);

    var snapState = {};
    function update(dt, speed01) {
      var t = vigTarget(speed01, vig);
      var k = Math.min(1, dt * 8);
      mat.opacity += (t - mat.opacity) * k;
      quad.visible = mat.opacity > 0.02;
    }
    function snapAxis(x) {
      if (!snap || !dolly) return 0;
      var dir = snapStep(+x || 0, snapState);
      if (dir) { dolly.rotation.y -= dir * Math.PI / 4; if (root.Chime) try { root.Chime.ping(); } catch (e) {} }
      return dir;
    }
    function toggleVig() { vig = !vig; try { localStorage.setItem('wt_comfort_vig', vig ? '1' : '0'); } catch (e) {} toast('🥽 comfort vignette ' + (vig ? 'on' : 'off')); return vig; }
    function toggleSnap() { snap = !snap; try { localStorage.setItem('wt_comfort_snap', snap ? '1' : '0'); } catch (e) {} toast('🥽 snap turn ' + (snap ? 'on' : 'off')); return snap; }

    return { update: update, snapAxis: snapAxis, vigOn: function () { return vig; }, snapOn: function () { return snap; }, toggleVig: toggleVig, toggleSnap: toggleSnap, quad: quad };
  }

  API.mount = mount;
  root.Comfort = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
