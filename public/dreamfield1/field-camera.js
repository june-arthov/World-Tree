/* field-camera.js — the dreamfield's camera geometry (pure, dual-mode).
 *
 * Ports Kornia's geometric-vision core (NOT its PyTorch/differentiable half — the field renders, it
 * doesn't train) into one testable JS module: pinhole intrinsics, project/unproject, angular size,
 * depth-from-disparity, and stereo triangulation. This is the readable reference the perception,
 * the stereo, the splats and the graticule all keep re-deriving by hand.
 *
 * One camera model: Three.js stays the renderer; this module is the source of truth for what the
 * camera MEANS (K, depth, angular size) so "Percy sees geometry", the splats and the angular framing
 * all agree.
 */
(function (root) {
  'use strict';

  // ── intrinsics ─────────────────────────────────────────────────────────────
  // pinhole K from a vertical FOV + aspect. Image coords are NORMALISED: x ∈ [0, aspect], y ∈ [0, 1]
  // (so f is in "image-height units" — the same trick Kornia's camera module uses before pixels).
  function intrinsics(vfovDeg, aspect) {
    var half = (+vfovDeg || 60) * Math.PI / 360;   // half the vertical FOV in radians
    var f = 1 / (2 * Math.tan(half));              // focal in image-height units (square pixels)
    var cx = (+aspect || 1) / 2, cy = 0.5;
    return { K: [[f, 0, cx], [0, f, cy], [0, 0, 1]], f: f, cx: cx, cy: cy, vfovDeg: +vfovDeg || 60, aspect: +aspect || 1 };
  }

  // ── project / unproject (the pinhole) ─────────────────────────────────────
  // camera-space point (x right, y up, z forward) -> pixel [u, v] via K
  function projectCam(p, K) {
    if (!p || !p.z) return null;
    return [ K[0][0] * p.x / p.z + K[0][2], K[1][1] * p.y / p.z + K[1][2] ];
  }
  // pixel [u, v] + depth -> camera-space point (the ray through the pixel at that depth)
  function unproject(u, v, depth, K) {
    return { x: (u - K[0][2]) * depth / K[0][0], y: (v - K[1][2]) * depth / K[1][1], z: depth };
  }

  // ── angular size (the field-lexicon framing, in the same camera model) ─────
  function angularSize(sizeM, distM) {
    if (!(distM > 0)) return { rad: 0, deg: 0 };
    var rad = 2 * Math.atan((+sizeM || 0) / (2 * distM));
    return { rad: rad, deg: rad * 180 / Math.PI };
  }

  // ── depth + stereo ─────────────────────────────────────────────────────────
  // disparity (pixels) -> depth, given a focal (image-height units) + baseline (metres)
  function depthFromDisparity(disparity, baseline, focal) {
    if (!(disparity > 0)) return Infinity;
    return focal * baseline / disparity;
  }
  // rectified two-view triangulation: a match at (uL, uR, v) in a pair with baseline -> camera-space point
  function triangulate(uL, uR, v, baseline, K) {
    var disp = uL - uR;
    if (!(disp > 0)) return null;
    var z = K[0][0] * baseline / disp;
    return unproject(uL, v, z, K);
  }

  var API = { intrinsics: intrinsics, projectCam: projectCam, unproject: unproject, angularSize: angularSize, depthFromDisparity: depthFromDisparity, triangulate: triangulate };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // intrinsics: 90° vertical FOV, aspect 1 -> f = 0.5 image-heights, principal point centred
      var c = intrinsics(90, 1);
      assert.ok(Math.abs(c.f - 0.5) < 1e-9, '90° vfov -> focal 0.5');
      assert.ok(Math.abs(c.cx - 0.5) < 1e-9 && Math.abs(c.cy - 0.5) < 1e-9, 'principal point centred');

      // project: a point on the principal axis (camera forward) lands on the image centre
      var uv = projectCam({ x: 0, y: 0, z: 1 }, c.K);
      assert.ok(Math.abs(uv[0] - 0.5) < 1e-9 && Math.abs(uv[1] - 0.5) < 1e-9, 'principal axis -> centre');

      // unproject is the inverse of project: (centre, depth 1) -> (0,0,1)
      var q = unproject(0.5, 0.5, 1, c.K);
      assert.ok(Math.abs(q.x) < 1e-9 && Math.abs(q.y) < 1e-9 && Math.abs(q.z - 1) < 1e-9, 'unproject inverts project');

      // angular size: 1 m object at 1 m fills 2·atan(0.5) ≈ 53.13°
      var a = angularSize(1, 1);
      assert.ok(Math.abs(a.deg - 53.13) < 0.05, '1 m at 1 m ≈ 53.13°');

      // depth-from-disparity: f=0.5, baseline=0.1, disp=0.05 -> depth 1.0
      assert.ok(Math.abs(depthFromDisparity(0.05, 0.1, 0.5) - 1.0) < 1e-9, 'disparity -> depth');
      assert.strictEqual(depthFromDisparity(0, 0.1, 0.5), Infinity, 'zero disparity = infinity');

      // triangulate: a rectified match with disp 0.05 -> the point on the axis at depth 1
      var t = triangulate(0.5 + 0.025, 0.5 - 0.025, 0.5, 0.1, c.K);
      assert.ok(t && Math.abs(t.z - 1.0) < 1e-6, 'stereo triangulation recovers depth 1');

      console.log('🟢 field-camera PASS — the camera geometry: intrinsics, project/unproject, angular size, depth, stereo');
      return;
    }
  }

  if (typeof window !== 'undefined') root.FieldCamera = API;
})(typeof window !== 'undefined' ? window : globalThis);
