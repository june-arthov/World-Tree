/* dreamfield1-camera-clip.js — automated near/far clipping + Earth-view geometry.
 *
 * The fixed camera (near 0.01 / far 50000) had two problems:
 *   1. far=50000 is ~4.5× the farthest drawn thing — the camera-locked star dome at R·110 = 11,000
 *      units (Sun at R·104, Moon at R·60, planet shell at 4200). The 0.01→50000 ratio (5e6) sits
 *      at the edge of float32's 24-bit mantissa, inviting z-fighting.
 *   2. near=0.01 is FIXED, so flying far out leaves a pointlessly small near plane that amplifies
 *      depth error at the far end.
 *
 * This module makes both dynamic, and carries the geometry that answers "how far away is the
 * 50%-of-view shot": d = R / sin(θ/2). Earth subtending θ° means the camera sits d units from the
 * CENTRE, so altitude = d − R. For θ=60° (Earth fills half a 120° view): d = 2R, altitude = 1R.
 *
 * Scale law (field-lexicon.js, rnd/WORLDSCALE.md): 1 unit = 63.71 km, Earth R = 100 units = 6371 km.
 *
 * Pure (node-testable): earthViewDistance, clipPlanes, visibleSurfacePct.
 * Node self-test: `node public/dreamfield1/dreamfield1-camera-clip.js`
 */
(function (root) {
  'use strict';

  var KM_PER_UNIT = 63.71;      // 6371 km / 100 units — the observer frame
  var R = 100;                  // Earth radius, units (mean 6371 km)
  var SKY_R = 11000;            // star dome radius (R·110), camera-locked — the outer drawn bound

  // Fraction of a sphere's TOTAL surface visible from distance d (units) from its centre.
  // (1 − R/d)/2 — never more than 50% (the far hemisphere is always hidden), approaching 50% at ∞.
  function visibleSurfacePct(d, earthR) {
    var r = earthR || R;
    d = +d;
    if (!isFinite(d) || d <= r) return 0;         // on/inside the surface: no "limb" to see
    return 100 * (1 - r / d) / 2;
  }

  // Where must the camera sit (distance from CENTRE, units) for Earth to subtend angularDeg°?
  // Returns distances in units AND km, plus the fraction of the surface actually visible.
  function earthViewDistance(angularDeg, opts) {
    opts = opts || {};
    var r = opts.earthR || R;
    var th = +angularDeg;
    if (!isFinite(th) || th <= 0 || th >= 180) return null;
    var half = th * Math.PI / 360;               // θ/2 in radians
    var d = r / Math.sin(half);
    var alt = Math.max(0, d - r);
    return {
      angularDeg: th,
      distFromCenterUnits: d,
      distFromCenterKm: d * KM_PER_UNIT,
      altitudeUnits: alt,
      altitudeKm: alt * KM_PER_UNIT,
      visibleSurfacePct: visibleSurfacePct(d, r)
    };
  }

  // Dynamic near/far from the camera's distance to Earth centre (units).
  //   near — scales UP with altitude (you can't resolve sub-unit detail hundreds of units away),
  //          floored at the helmet-interior scale, never closer than nearFloor.
  //   far  — always the star dome + margin (the outer bound is FIXED and camera-locked), so the
  //          whole sky + Sun + Moon always fit; no waste.
  //   ratio guard — float32 24-bit mantissa is comfortable to ~1e6; clamp so z-fighting stays away.
  function clipPlanes(distToEarth, opts) {
    opts = opts || {};
    var r = opts.earthR || R;
    var sky = opts.skyR || SKY_R;
    var floor = opts.nearFloor != null ? opts.nearFloor : 0.01;
    var alt = Math.max(0, (+distToEarth || 0) - r);
    var near = Math.max(floor, alt * 0.02);
    var far = Math.max(sky + 1000, (alt + r) * 6);
    if (far / near > 1e6) near = far / 1e6;
    return { near: +near.toFixed(6), far: +far.toFixed(1), altitudeUnits: alt };
  }

  var API = {
    R: R, SKY_R: SKY_R, KM_PER_UNIT: KM_PER_UNIT,
    visibleSurfacePct: visibleSurfacePct,
    earthViewDistance: earthViewDistance,
    clipPlanes: clipPlanes
  };

  // ── browser: apply the clip planes each frame from the live camera pose ──
  API.mount = function (opts) {
    opts = opts || {};
    var T = opts.THREE || root.THREE;
    var cam = opts.camera || root.__dfCam;
    var getCenter = opts.getEarthCenter || function () { return { x: 0, y: 0, z: 0 }; };
    if (!T || !cam) return null;
    var _v = new T.Vector3();
    function update() {
      try {
        var c = getCenter();
        cam.getWorldPosition(_v);
        var d = Math.sqrt((_v.x - c.x) * (_v.x - c.x) + (_v.y - c.y) * (_v.y - c.y) + (_v.z - c.z) * (_v.z - c.z));
        var p = clipPlanes(d, opts);
        if (Math.abs(cam.near - p.near) > 1e-4 || Math.abs(cam.far - p.far) > 0.5) {
          cam.near = p.near; cam.far = p.far; cam.updateProjectionMatrix();
        }
        return p;
      } catch (e) { return null; }
    }
    root.__cameraClip = { update: update, clipPlanes: clipPlanes, earthViewDistance: earthViewDistance };
    return root.__cameraClip;
  };

  root.Dreamfield1CameraClip = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    // surface visibility is (1−R/d)/2, approaching 50% only at infinity
    assert.ok(Math.abs(visibleSurfacePct(2 * R) - 25) < 1e-9, 'd=2R sees exactly 25% of the total surface');
    assert.ok(Math.abs(visibleSurfacePct(1000 * R) - 50) < 0.1, 'far out approaches 50%');
    assert.strictEqual(visibleSurfacePct(R), 0, 'on the surface sees no limb');

    // Earth filling 60° (half a 120° view) → camera at 2R from centre, altitude 1R
    var v60 = earthViewDistance(60);
    assert.ok(Math.abs(v60.distFromCenterUnits - 200) < 1e-6, '60° → 2R = 200 units from centre');
    assert.ok(Math.abs(v60.altitudeUnits - 100) < 1e-6, '→ altitude 1R = 100 units');
    assert.ok(Math.abs(v60.altitudeKm - 6371) < 1, '→ 6371 km (mean radius)');
    assert.ok(Math.abs(v60.distFromCenterKm - 12742) < 1, '→ 12,742 km from centre (1 diameter)');

    // Earth at the Moon's apparent size (0.53°) → ~216 R out = 21,620 units (3.6× the Moon's distance,
    // exactly because Earth is 3.6× the Moon's diameter — the same reason total eclipses fit).
    var vMoon = earthViewDistance(0.53);
    assert.ok(Math.abs(vMoon.distFromCenterUnits - 21620) < 60, 'Earth subtending 0.53° is ~21,620 units out');

    // degenerate inputs refused
    assert.strictEqual(earthViewDistance(0), null);
    assert.strictEqual(earthViewDistance(180), null);
    assert.strictEqual(earthViewDistance(NaN), null);

    // clip planes: far is always the star dome, near scales with altitude, ratio bounded
    var atSurface = clipPlanes(100);
    assert.ok(atSurface.near <= 0.05, 'at the surface near stays helmet-scale');
    assert.ok(atSurface.far >= SKY_R, 'far always includes the star dome');
    var at50 = clipPlanes(200);
    assert.ok(at50.near > atSurface.near, 'near rises with altitude');
    var farOut = clipPlanes(5000);
    assert.ok(farOut.near > at50.near && farOut.near < farOut.far, 'far out: near stays sane');
    [100, 200, 662, 5000, 20000].forEach(function (d) {
      var p = clipPlanes(d);
      assert.ok(p.far / p.near <= 1e6 + 1e-3, 'ratio bounded at d=' + d);
      assert.ok(p.near > 0 && p.far > p.near, 'ordered at d=' + d);
    });

    console.log('🟢 dreamfield1-camera-clip PASS — 60°=2R=200u/6371km, surface=(1−R/d)/2, far locks to the star dome, near scales with altitude');
  }
})(typeof window !== 'undefined' ? window : globalThis);
