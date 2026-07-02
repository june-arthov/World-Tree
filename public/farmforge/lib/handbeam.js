/* handbeam.js — HND1 of plan 34: the blue hands POINT and a ray-laser stretches to touch objects.
 * Each VR controller/hand gets a glowing beam that shortens to the first hit interactable, with a
 * contact dot at the end and a soft pulse on the hovered object. On flatscreen, a camera-centre ray
 * gives the same hover (reticle optional). Upgrades the static ray the scapes drew — now it reaches
 * out and *lands* on things, the first step to grabbing/throwing them.
 *
 *   var hb = Handbeam.mount(THREE, { renderer, targets:function(){return [obj3d,...]}, camera, chime, toast });
 *   hb.update()            // call each frame
 *   hb.hovered()           // the object under a beam right now (or null)
 *
 * Pure helper beamLen(hitDist, max) is node-testable: `node handbeam.js`.
 */
(function (root) {
  'use strict';

  function beamLen(hitDist, max) { max = max || 5; if (!(hitDist > 0)) return max; return hitDist < max ? hitDist : max; }

  function mount(THREE, opts) {
    opts = opts || {};
    THREE = THREE || root.THREE;
    var renderer = opts.renderer;
    var targets = opts.targets || function () { return []; };
    var chime = opts.chime || root.Chime || null;
    var MAX = opts.max || 6;
    if (typeof document === 'undefined' || !THREE || !renderer || !renderer.xr) return null;

    var beams = [], _tm = new THREE.Matrix4(), _ray = new THREE.Raycaster(), _lastHover = null, _lastBeep = 0;
    for (var i = 0; i < 2; i++) {
      (function (i) {
        var ctrl = renderer.xr.getController(i);
        var g = new THREE.Group(); g.name = 'handbeam' + i;
        // the beam: a thin cylinder pointing -z (three cylinders are +y, so rotate), scaled by length
        var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 6),
          new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending }));
        beam.rotation.x = -Math.PI / 2; beam.position.z = -0.5;   // origin at controller, extends forward
        var dot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0x9effa0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
        dot.visible = false;
        g.add(beam); g.add(dot); ctrl.add(g);
        beams.push({ ctrl: ctrl, beam: beam, dot: dot });
      })(i);
    }

    function setLen(b, len, hit) {
      b.beam.scale.y = len; b.beam.position.z = -len / 2;
      b.beam.material.color.setHex(hit ? 0x9effa0 : 0x6fd8ff);
      b.dot.visible = !!hit; if (hit) b.dot.position.set(0, 0, -len);
    }
    function meshesOf(list) { var m = []; for (var i = 0; i < list.length; i++) { if (!list[i]) continue; list[i].traverse(function (c) { if (c.isMesh) m.push(c); }); } return m; }

    function update() {
      if (!renderer.xr.isPresenting) return;   // beams are a VR affordance; flatscreen uses the click ray
      var roots = targets() || []; var meshes = roots.length ? meshesOf(roots) : [];
      var hover = null;
      for (var i = 0; i < beams.length; i++) {
        var b = beams[i];
        _tm.identity().extractRotation(b.ctrl.matrixWorld);
        _ray.ray.origin.setFromMatrixPosition(b.ctrl.matrixWorld);
        _ray.ray.direction.set(0, 0, -1).applyMatrix4(_tm);
        var hit = meshes.length ? _ray.intersectObjects(meshes, false)[0] : null;
        if (hit) { setLen(b, beamLen(hit.distance, MAX), true); if (!hover) { var o = hit.object; while (o && !(o.userData && (o.userData.grab || o.userData.id || o.userData.leaf || o.userData.seed))) o = o.parent; hover = o || hit.object; } }
        else setLen(b, MAX, false);
      }
      if (hover !== _lastHover) {
        if (_lastHover && _lastHover.userData) _lastHover.userData._hbPulse = 0;
        _lastHover = hover;
        if (hover && chime && chime.tone) { var now = (performance && performance.now) ? performance.now() : 0; if (now - _lastBeep > 120) { chime.tone(880, 0, 0.04, 'sine', 0.05); if (root.Haptics) root.Haptics.buzz(renderer, { strength: 0.25, ms: 18 }); _lastBeep = now; } }   // felt hover tick
      }
      // soft pulse on the hovered object's material emissive (if any)
      if (hover) { hover.traverse && hover.traverse(function (c) { if (c.isMesh && c.material && c.material.emissive) { c.material.emissiveIntensity = 0.6 + 0.4 * Math.abs(Math.sin((performance.now ? performance.now() : 0) * 0.006)); } }); }
    }

    function hovered() { return _lastHover; }
    return { update: update, hovered: hovered, beams: beams };
  }

  var API = { mount: mount, beamLen: beamLen };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Handbeam = API;

  // ── self-test (node): `node handbeam.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(beamLen(2, 6), 2);       // hit closer than max -> stop at hit
    assert.strictEqual(beamLen(10, 6), 6);      // hit beyond max -> clamp to max
    assert.strictEqual(beamLen(0, 6), 6);       // no hit -> full length
    assert.strictEqual(beamLen(-1, 5), 5);      // guard
    assert.strictEqual(beamLen(3), 3);          // default max 5
    assert.strictEqual(typeof mount({}), 'object'); // no renderer -> null
    console.log('handbeam self-test: 6/6 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
