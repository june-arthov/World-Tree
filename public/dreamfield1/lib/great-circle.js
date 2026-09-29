// great-circle.js — the arc between two points on the field's living Earth.
//
// The top adoption from the living-Earth research (rnd/LIVING-EARTH-RESEARCH.md): the fleet's flights
// and the wish-to-owner links drawn as ARCS hugging the globe — not flat markers. This is the pure
// math: spherical linear interpolation (slerp) between two points on the sphere, bulged to an
// altitude above the surface, returning a polyline of 3D points the overlay can project and draw.
(function (root) {
  'use strict';

  function norm(v) {
    var l = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) || 1;
    return { x: v.x / l, y: v.y / l, z: v.z / l };
  }

  // pure — spherical linear interpolation between two unit vectors (antipodal-safe)
  function slerp(a, b, t) {
    var dot = a.x * b.x + a.y * b.y + a.z * b.z;
    dot = Math.max(-1, Math.min(1, dot));
    var theta = Math.acos(dot);
    if (theta < 1e-6) return { x: a.x, y: a.y, z: a.z };   // coincident
    var s = Math.sin(theta);
    if (s < 1e-6) {
      // antipodal (dot ≈ -1): the arc is ambiguous — rotate around a perpendicular axis
      var perp = norm(Math.abs(a.z) < 0.99 ? { x: -a.y, y: a.x, z: 0 } : { x: 0, y: -a.z, z: a.y });
      var ct = Math.cos(t * theta), st = Math.sin(t * theta);
      return { x: a.x * ct + perp.x * st, y: a.y * ct + perp.y * st, z: a.z * ct + perp.z * st };
    }
    var wa = Math.sin((1 - t) * theta) / s;
    var wb = Math.sin(t * theta) / s;
    return { x: wa * a.x + wb * b.x, y: wa * a.y + wb * b.y, z: wa * a.z + wb * b.z };
  }

  // pure — n+1 points along the great-circle arc from a to b, bulged to alt above radius R
  function greatCircle(a, b, opts) {
    opts = opts || {};
    var R = opts.R || 100, alt = (opts.alt == null) ? 6 : opts.alt, n = opts.n || 32;
    var ua = norm(a), ub = norm(b);
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var p = slerp(ua, ub, i / n);
      pts.push({ x: p.x * (R + alt), y: p.y * (R + alt), z: p.z * (R + alt) });
    }
    return pts;
  }

  root.GreatCircle = { slerp: slerp, greatCircle: greatCircle };
  if (typeof module !== 'undefined' && module.exports) module.exports = { slerp: slerp, greatCircle: greatCircle };

  // node self-test (pure slerp + greatCircle)
  if (typeof require !== 'undefined' && require.main === module) {
    var plusX = { x: 1, y: 0, z: 0 }, minusX = { x: -1, y: 0, z: 0 }, plusZ = { x: 0, y: 0, z: 1 };
    var mid = slerp(plusX, plusZ, 0.5);
    var ok = Math.abs(mid.x - Math.SQRT1_2) < 1e-9 && Math.abs(mid.z - Math.SQRT1_2) < 1e-9 && Math.abs(mid.y) < 1e-9;
    var arc = greatCircle(plusX, minusX, { R: 100, alt: 6, n: 16 });
    ok = ok && arc.length === 17;
    var allOnRadius = arc.every(function (p) { var r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z); return Math.abs(r - 106) < 1e-6; });
    ok = ok && allOnRadius;
    ok = ok && Math.abs(arc[0].x - 106) < 1e-6 && Math.abs(arc[16].x + 106) < 1e-6;   // start +x, end -x
    console.log(ok ? '🟢 great-circle PASS — slerp + bulged arc (17 pts at R+alt)' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
