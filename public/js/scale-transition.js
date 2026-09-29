/* scale-transition.js — Phase 3: the scale-domain transition. This is the "the planet shrinks
   under you" mechanic (No Man's Sky's seamless scale): every local object — Percy's head-ship,
   XELA, the scouts — carries TWO sizes, an orbit size (inflated so it's visible from space) and a
   real size. As the camera descends toward the surface, each object crossfades from orbit size to
   real size, so a ship that reads as a country in orbit resolves to a head as you close in.

   Driven by camera ALTITUDE (distance from Earth centre − R), not per-object distance, so the whole
   fleet transitions coherently — the "planet shrinks under you" feel.

   real sizes come from window.SCALE.real (the scale ladder, Phase 1); they are floored at 0.005
   units (≈ 318 m) because below that float32 starts to jitter near the planet — true 0.2 m heads
   need Phase 4 (floating origin). See rnd/SCALE-SYSTEMS-RND.md.
*/
(function () {
  'use strict';
  var objects = [];
  var running = false;
  var NEAR_ALT = 10;   // ≤ 10 units (~637 km) above surface → full local size
  var FAR_ALT = 100;   // ≥ 100 units (~6,371 km) up → full orbit size
  var FLOOR = 0.005;   // precision floor in field units (~318 m)

  function clamp01(x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }
  function smoothstep(a, b, x) { var t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }

  // 0 (orbit) → 1 (local) as the camera descends from farAlt to nearAlt
  function transitionFactor(alt) { return 1 - smoothstep(NEAR_ALT, FAR_ALT, alt); }

  // the render scale at a given altitude (pure, testable)
  function computeScale(orbitSize, realSize, alt) {
    return orbitSize + (realSize - orbitSize) * transitionFactor(alt);
  }

  function register(obj3d, opts) {
    opts = opts || {};
    if (!obj3d || !obj3d.scale) return;
    var orbitSize = opts.orbitSize != null ? opts.orbitSize : (obj3d.scale.x || 1);
    var realSize = Math.max(opts.realSize != null ? opts.realSize : FLOOR, FLOOR);
    objects.push({ obj: obj3d, orbitSize: orbitSize, realSize: realSize });
    if (!running) start();
  }

  function unregister(obj3d) { objects = objects.filter(function (o) { return o.obj !== obj3d; }); }

  function start() {
    running = true;
    function tick() {
      try {
        var cam = window.__dfCam;
        if (cam && window.THREE) {
          var v = new window.THREE.Vector3();
          cam.getWorldPosition(v);
          var R = window.SCALE ? window.SCALE.R : 100;
          var alt = v.length() - R;
          var t = transitionFactor(alt);
          objects.forEach(function (o) {
            if (o.obj && o.obj.scale) o.obj.scale.setScalar(o.orbitSize + (o.realSize - o.orbitSize) * t);
          });
        }
      } catch (e) {}
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // auto-register the known local objects as they appear (they're created by other modules)
  function discover() {
    var S = window.SCALE;
    if (!S) return;
    if (window.DreamfieldSplats && window.DreamfieldSplats.get && window.DreamfieldSplats.get('percy')) {
      var g = window.DreamfieldSplats.get('percy').group;
      if (g && !g.__scaleReg) { g.__scaleReg = true; register(g, { realSize: S.renderUnits('percy') }); }
    }
    if (window.__xelaShip && !window.__xelaShip.__scaleReg) {
      window.__xelaShip.__scaleReg = true;
      register(window.__xelaShip, { realSize: S.renderUnits('xela') });
    }
    if (window.__dfScene) {
      var fleet = window.__dfScene.getObjectByName('fleet-avatars');
      if (fleet && !fleet.__scaleReg) {
        fleet.__scaleReg = true;
        fleet.children.forEach(function (c) { if (c && c.scale) register(c, { realSize: S.renderUnits('scout') }); });
      }
    }
  }
  setInterval(discover, 2500);

  var API = {
    register: register, unregister: unregister,
    transitionFactor: transitionFactor, computeScale: computeScale,
    NEAR_ALT: NEAR_ALT, FAR_ALT: FAR_ALT, FLOOR: FLOOR,
    list: function () { return objects.map(function (o) { return { orbitSize: o.orbitSize, realSize: o.realSize, cur: o.obj.scale.x }; }); }
  };
  window.SCALETRANSITION = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
