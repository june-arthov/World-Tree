// cinematic-orbit.js — camera 2 in motion: the passive auto-orbit.
//
// The "cinematic" mode is not a static camera — it is a slow, floating orbit around the focus
// point, driven by the cog's POSITION settings (orbitSpeed / orbitDistance / orbitHeight /
// damping). When the settings mode is 'cinematic', this module advances the orbit angle each frame
// and lazily settles the live camera onto the orbit path (heavy damping = floaty; the settings'
// damping value IS the lerp factor). Non-obliterating: it reads `root.__camSettings.state` and the
// live camera, edits neither.
(function (root) {
  'use strict';

  // pure — the camera's orbit position for an angle / radius / height around a focus point
  function orbitTarget(angle, radius, height, focus) {
    focus = focus || { x: 0, y: 0, z: 0 };
    return {
      x: focus.x + radius * Math.cos(angle),
      y: focus.y + height,
      z: focus.z + radius * Math.sin(angle)
    };
  }

  // pure — advance the orbit angle (radians) by the speed × delta-time
  function step(angle, orbitSpeed, dt) {
    return angle + (Number(orbitSpeed) || 0) * (Number(dt) || 0.016);
  }

  var _raf = null, _angle = 0, _last = 0;

  function mount(opts) {
    opts = opts || {};
    if (_raf) return { stop: function () { cancelAnimationFrame(_raf); _raf = null; } };

    function tick(t) {
      _raf = requestAnimationFrame(tick);
      if (!_last) { _last = t; return; }
      var dt = Math.min((t - _last) / 1000, 0.1);
      _last = t;
      var s = root.__camSettings && root.__camSettings.state;
      if (!s || s.mode !== 'cinematic') return;             // only the cinematic pass auto-orbits
      var cam = root.__dfCam || opts.camera;
      if (!cam) return;
      var p = s.position;
      var focus = opts.focus || (root.__dfTarget && root.__dfTarget.pos) || { x: 0, y: 0, z: 0 };
      _angle = step(_angle, p.orbitSpeed, dt);
      var R = (opts.radius || 60) * (p.orbitDistance || 1);
      var tgt = orbitTarget(_angle, R, p.orbitHeight || 30, focus);
      var d = p.damping || 0.06;
      cam.position.x += (tgt.x - cam.position.x) * d;
      cam.position.y += (tgt.y - cam.position.y) * d;
      cam.position.z += (tgt.z - cam.position.z) * d;
      if (cam.lookAt) cam.lookAt(focus.x, focus.y, focus.z);
    }

    _raf = requestAnimationFrame(tick);
    return { stop: function () { cancelAnimationFrame(_raf); _raf = null; } };
  }

  root.CinematicOrbit = { mount: mount, orbitTarget: orbitTarget, step: step };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount, orbitTarget: orbitTarget, step: step };

  // self-boot (the camera settings mount after the head-rig; we wait for both)
  var _tries = 0;
  (function boot() {
    if (root.__camSettings && root.__dfCam) {
      if (!root.__cinematicOrbit) root.__cinematicOrbit = mount({});
    } else if (++_tries < 300) setTimeout(boot, 500);
  })();

  // node self-test (pure math)
  if (typeof require !== 'undefined' && require.main === module) {
    var t = orbitTarget(0, 10, 5, { x: 0, y: 0, z: 0 });      // angle 0 → +x
    var t2 = orbitTarget(Math.PI / 2, 10, 0, { x: 0, y: 0, z: 0 }); // 90° → +z
    var s = step(0, 0.02, 1);                                  // 0.02 rad after 1s
    var ok = Math.abs(t.x - 10) < 1e-9 && t.y === 5 && Math.abs(t.z) < 1e-9 &&
      Math.abs(t2.z - 10) < 1e-9 && Math.abs(t2.x) < 1e-9 &&
      Math.abs(s - 0.02) < 1e-9;
    console.log(ok ? '🟢 cinematic-orbit PASS — orbitTarget + step' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
