/* xrpointer.js — the universal VR interactor (plan 51 P1). WebXR-standard "target and select": every
 * input source (controller trigger OR hand pinch) gets a LASER from its targetRaySpace + a RETICLE at the
 * hit, HOVER-highlights registered UI meshes, and CLICKS the hovered one on the source's `select` event.
 * ONE code path → controllers and hands both work, no gamepad.buttons required. This is what every headset
 * app does (Meta Home, Babylon, r3f/xr). Reticle/hover are the missing feedback that made our UI feel dead.
 *
 *   var xp = XRPointer.mount(THREE, { renderer, scene, camera, maxDist });
 *   xp.register(mesh, { onSelect, onHover });   // make a mesh clickable
 *   xp.unregister(mesh) · xp.update() (call each frame) · xp.setEnabled(b) · xp.dispose()
 *
 * Pure helpers firstRegistered / laserLen are node-testable: `node xrpointer.js`.
 */
(function (root) {
  'use strict';

  // first intersection whose object (or an ancestor) is in the registered set → {entry, hit} or null
  function firstRegistered(intersects, regOf) {
    for (var i = 0; i < (intersects || []).length; i++) {
      var o = intersects[i].object;
      while (o) { var e = regOf(o); if (e) return { entry: e, hit: intersects[i], target: o }; o = o.parent; }
    }
    return null;
  }
  function laserLen(hitDist, maxDist) { maxDist = maxDist || 5; if (hitDist == null || hitDist < 0) return maxDist; return Math.min(hitDist, maxDist); }
  // near/poke: press when the tip is within `cm`; re-arm only after it leaves past 1.6× (hysteresis)
  function pokeState(distM, wasPoked, cm) { var on = (cm || 4) / 100; if (distM <= on) return true; if (wasPoked && distM > on * 1.6) return false; return wasPoked; }

  if (typeof document === 'undefined') {
    var API0 = { firstRegistered: firstRegistered, laserLen: laserLen, pokeState: pokeState };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var reg = { a: 1 };
      var r = firstRegistered([{ object: { id: 'x' } }, { object: { id: 'a' } }], function (o) { return reg[o.id]; });
      assert.ok(r && r.target.id === 'a');
      assert.strictEqual(firstRegistered([{ object: { id: 'z' } }], function () { return null; }), null);
      // ancestor walk: child of a registered parent counts
      var parent = { id: 'a' }; var child = { id: 'c', parent: parent };
      var r2 = firstRegistered([{ object: child }], function (o) { return reg[o.id]; });
      assert.ok(r2 && r2.entry === 1);
      assert.strictEqual(laserLen(2, 5), 2);
      assert.strictEqual(laserLen(9, 5), 5);
      assert.strictEqual(laserLen(null, 5), 5);
      // poke: press within 4cm; stays pressed until it leaves past 6.4cm (hysteresis)
      assert.strictEqual(pokeState(0.03, false, 4), true);
      assert.strictEqual(pokeState(0.05, true, 4), true);    // in the dead-band → holds
      assert.strictEqual(pokeState(0.08, true, 4), false);   // past 1.6× → releases
      assert.strictEqual(pokeState(0.08, false, 4), false);
      console.log('xrpointer self-test: 9/9 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {}; THREE = THREE || root.THREE;
    var renderer = opts.renderer, scene = opts.scene, camGet = opts.camera || function () { return null; };
    if (!THREE || !renderer || !scene) return null;
    var maxDist = opts.maxDist || 5;
    var entries = [];                       // { mesh, onSelect, onHover, hovered }
    var regMap = {};                        // mesh.uuid -> entry
    function regOf(o) { return o && regMap[o.uuid]; }
    var enabled = true;

    var raycaster = new THREE.Raycaster(); raycaster.far = maxDist;
    var tmpM = new THREE.Matrix4(), tipV = new THREE.Vector3(), worldV = new THREE.Vector3();
    var pointers = [];                      // per-source { ctrl, laser, reticle, hover }
    var POKE_CM = opts.pokeCm || 4;
    // the tip to poke with: the index fingertip (hands) or the controller position
    function getTip(i) {
      try { var h = renderer.xr.getHand && renderer.xr.getHand(i); if (h && h.joints) { var j = h.joints['index-finger-tip']; if (j && j.getWorldPosition) { j.getWorldPosition(tipV); if (tipV.lengthSq() > 1e-6) return tipV; } } } catch (e) {}
      var c = pointers[i] && pointers[i].ctrl; if (c) { c.getWorldPosition(tipV); return tipV; } return null;
    }
    function pulse(i) { try { var s = renderer.xr.getSession && renderer.xr.getSession(); var src = s && s.inputSources[i]; var act = src && src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators[0]; if (act && act.pulse) act.pulse(0.4, 25); } catch (e) {} }

    function makeLaser() {
      var g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
      var m = new THREE.LineBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.8, depthTest: false });
      var line = new THREE.Line(g, m); line.name = 'xrp-laser'; line.renderOrder = 20; return line;
    }
    function makeReticle() {
      var ring = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.02, 20),
        new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
      ring.name = 'xrp-reticle'; ring.visible = false; ring.renderOrder = 21; scene.add(ring); return ring;
    }

    for (var i = 0; i < 2; i++) {
      (function (i) {
        var ctrl = renderer.xr.getController(i);   // target-ray space (controller trigger AND hand pinch)
        var laser = makeLaser(); laser.scale.z = maxDist; ctrl.add(laser);
        var reticle = makeReticle();
        var p = { ctrl: ctrl, laser: laser, reticle: reticle, hover: null };
        pointers.push(p);
        ctrl.addEventListener('select', function () {           // trigger OR pinch → click hovered
          if (!enabled || !p.hover) return;
          try { if (p.hover.onSelect) p.hover.onSelect(p.hover.mesh); } catch (e) {}
        });
      })(i);
    }

    function setHover(entry, on) {
      if (!entry || entry.hovered === on) return; entry.hovered = on;
      if (entry.onHover) { try { entry.onHover(on, entry.mesh); } catch (e) {} return; }
      // default feedback: gentle scale (works for panels/buttons without a custom handler)
      try { entry.mesh.scale.setScalar(on ? (entry._base * 1.12) : entry._base); } catch (e) {}
    }

    function update() {
      var presenting = renderer.xr && renderer.xr.isPresenting;
      for (var i = 0; i < pointers.length; i++) {
        var p = pointers[i];
        if (!enabled || !presenting) { p.laser.visible = false; p.reticle.visible = false; if (p.hover) { setHover(p.hover, false); p.hover = null; } continue; }
        p.laser.visible = true;
        tmpM.identity().extractRotation(p.ctrl.matrixWorld);
        raycaster.ray.origin.setFromMatrixPosition(p.ctrl.matrixWorld);
        raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
        var meshes = entries.map(function (e) { return e.mesh; });
        var hits = raycaster.intersectObjects(meshes, true);
        var found = firstRegistered(hits, regOf);
        var newHover = found ? found.entry : null;
        if (p.hover && p.hover !== newHover) setHover(p.hover, false);
        if (newHover) setHover(newHover, true);
        p.hover = newHover;
        var d = found ? found.hit.distance : maxDist;
        p.laser.scale.z = laserLen(d, maxDist);
        if (found) { p.reticle.visible = true; p.reticle.position.copy(found.hit.point); var cam = camGet(); if (cam) p.reticle.lookAt(cam.getWorldPosition(new THREE.Vector3())); }
        else p.reticle.visible = false;

        // near/poke: press a registered mesh when the tip comes within POKE_CM of it
        var tip = getTip(i);
        if (tip) {
          for (var k = 0; k < entries.length; k++) {
            var e2 = entries[k]; if (!e2.mesh.visible && e2.mesh.parent && !e2.mesh.parent.visible) continue;
            e2.mesh.getWorldPosition(worldV);
            var was = !!e2._poked, now = pokeState(tip.distanceTo(worldV), was, POKE_CM);
            if (now && !was) { try { if (e2.onSelect) e2.onSelect(e2.mesh); } catch (x) {} pulse(i); }
            e2._poked = now;
          }
        }
      }
    }

    function register(mesh, o) {
      if (!mesh) return; o = o || {};
      var entry = { mesh: mesh, onSelect: o.onSelect, onHover: o.onHover, hovered: false, _base: (mesh.scale && mesh.scale.x) || 1 };
      entries.push(entry); regMap[mesh.uuid] = entry; return entry;
    }
    function unregister(mesh) { if (!mesh) return; delete regMap[mesh.uuid]; for (var i = entries.length - 1; i >= 0; i--) if (entries[i].mesh === mesh) entries.splice(i, 1); }
    function setEnabled(b) { enabled = !!b; }
    function dispose() { for (var i = 0; i < pointers.length; i++) { try { pointers[i].ctrl.remove(pointers[i].laser); scene.remove(pointers[i].reticle); } catch (e) {} } entries = []; regMap = {}; }

    return { register: register, unregister: unregister, update: update, setEnabled: setEnabled, dispose: dispose, firstRegistered: firstRegistered, laserLen: laserLen };
  }

  var API = { mount: mount, firstRegistered: firstRegistered, laserLen: laserLen, pokeState: pokeState };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.XRPointer = API;
})(typeof window !== 'undefined' ? window : globalThis);
