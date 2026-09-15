/* hand-indicators.js — VR gesture feedback for HANDS (plan 53; the hand half of controller-indicators).
 * Hand-tracking exposes NO gamepad, so the controller dots are blank in hand mode. This gives hands the
 * same visual language: a small RING at each wrist that GLOWS GOLD on the active gesture, with a label
 * classifying its function — pinch=SELECT · fist=GRAB · point=AIM · open=idle. Reuses handinput.js
 * (already classifies pinch/fist/point with hysteresis + fires events). Only visible while presenting.
 *
 *   HandIndicators.mount(THREE, { renderer, handinput, camera }) -> { update(), dispose() }
 *
 * Pure helper gestureAction(g) is node-testable: `node hand-indicators.js`.
 */
(function (root) {
  'use strict';
  var DIM = 0x2a5a78, HOT = 0xffc078;
  var LABEL = { pinch: 'SELECT', grab: 'GRAB', point: 'AIM', open: '—' };
  function gestureAction(g) { return LABEL[g] || '—'; }

  if (typeof document === 'undefined') {
    var API0 = { gestureAction: gestureAction };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(gestureAction('pinch'), 'SELECT');
      assert.strictEqual(gestureAction('grab'), 'GRAB');
      assert.strictEqual(gestureAction('point'), 'AIM');
      assert.strictEqual(gestureAction('open'), '—');
      assert.strictEqual(gestureAction('nonsense'), '—');
      console.log('hand-indicators self-test: 5/5 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {}; THREE = THREE || root.THREE;
    var renderer = opts.renderer, hi = opts.handinput || root.__handinput || null, camGet = opts.camera || function () { return null; };
    if (!THREE || !renderer) return null;

    // per-hand gesture state, driven by handinput events (pinch/grab are start/end; point is momentary).
    // x10 (Barehands Ph4): in webcam mode the GestureBus carries the same vocabulary, so we subscribe
    // to both — whichever source fires updates the state; the label classification is source-agnostic.
    var st = [{ pinch: false, grab: false, pt: 0 }, { pinch: false, grab: false, pt: 0 }];
    var bus = root.GestureBus, busHooks = [];
    var _pinchOn = function (e) { if (st[e.hand]) st[e.hand].pinch = true; };
    var _pinchOff = function (e) { if (st[e.hand]) st[e.hand].pinch = false; };
    var _grabOn = function (e) { if (st[e.hand]) st[e.hand].grab = true; };
    var _grabOff = function (e) { if (st[e.hand]) st[e.hand].grab = false; };
    var _point = function (e) { if (st[e.hand]) st[e.hand].pt = (root.performance ? performance.now() : Date.now()); };
    function bind() {
      var ok = false;
      if (hi && hi.on) {
        hi.on('pinchstart', _pinchOn); hi.on('pinchend', _pinchOff);
        hi.on('grabstart', _grabOn); hi.on('grabend', _grabOff);
        hi.on('point', _point);
        ok = true;
      }
      if (bus && bus.on && !busHooks.length) {
        [['pinchstart', _pinchOn], ['pinchend', _pinchOff],
         ['grabstart', _grabOn], ['grabend', _grabOff],
         ['point', _point]].forEach(function (h) { bus.on(h[0], h[1]); busHooks.push(h); });
        ok = true;
      }
      return ok;
    }
    var bound = bind();
    function curGesture(i, now) { var s = st[i]; if (!s) return 'open'; if (s.pinch) return 'pinch'; if (s.grab) return 'grab'; if (now - s.pt < 220) return 'point'; return 'open'; }

    function labelTex(text) {
      var cv = document.createElement('canvas'); cv.width = 128; cv.height = 40; var c = cv.getContext('2d');
      c.fillStyle = 'rgba(6,18,26,.85)'; c.fillRect(0, 0, 128, 40);
      c.fillStyle = '#cfe9ff'; c.font = 'bold 22px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 64, 21);
      return new THREE.CanvasTexture(cv);
    }
    var rigs = [];
    for (var i = 0; i < 2; i++) {
      var g = new THREE.Group(); g.visible = false;
      var ring = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.03, 22), new THREE.MeshBasicMaterial({ color: DIM, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false }));
      ring.renderOrder = 22;
      var lt = labelTex('—');
      var lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.019), new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthTest: false }));
      lbl.position.y = -0.04; lbl.renderOrder = 22;
      g.add(ring); g.add(lbl); scene_add(g);
      rigs.push({ g: g, ring: ring, lbl: lbl, tex: lt, last: '' });
    }
    function scene_add(o) { var s = opts.scene || (renderer.xr && null); if (opts.scene) opts.scene.add(o); else { var c = camGet(); if (c && c.parent) c.parent.add(o); } }

    var _wp = new THREE.Vector3();
    function jointWorld(hand, name, out) { try { var j = hand && hand.joints && hand.joints[name]; if (j && j.getWorldPosition) { j.getWorldPosition(out); return (out.lengthSq() > 1e-6) ? out : null; } } catch (e) {} return null; }

    function update() {
      if (!bound) bound = bind();
      var presenting = renderer.xr && renderer.xr.isPresenting;
      var now = root.performance ? performance.now() : Date.now();
      for (var i = 0; i < 2; i++) {
        var rig = rigs[i], hand = renderer.xr.getHand && renderer.xr.getHand(i);
        var wp = presenting && hand ? jointWorld(hand, 'wrist', _wp) : null;
        if (!wp) { rig.g.visible = false; continue; }
        rig.g.visible = true; rig.g.position.copy(wp);
        var cam = camGet(); if (cam) rig.g.lookAt(cam.getWorldPosition(new THREE.Vector3()));
        var gest = curGesture(i, now), active = gest !== 'open';
        rig.ring.material.color.setHex(active ? HOT : DIM);
        rig.ring.scale.setScalar(active ? 1.3 : 1);
        var lab = gestureAction(gest);
        if (lab !== rig.last) { rig.last = lab; rig.tex.image = labelTex(lab).image; rig.tex.needsUpdate = true; rig.lbl.visible = active; }
      }
    }
    function dispose() {
      if (busHooks.length && bus && bus.off) busHooks.forEach(function (h) { try { bus.off(h[0], h[1]); } catch (e) {} });
      busHooks = [];
      rigs.forEach(function (r) { try { r.g.parent && r.g.parent.remove(r.g); } catch (e) {} });
    }

    return { update: update, dispose: dispose, gestureAction: gestureAction };
  }

  var API = { mount: mount, gestureAction: gestureAction };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.HandIndicators = API;
})(typeof window !== 'undefined' ? window : globalThis);
