// spatial-node.js — camera-aware Gaussian markers for far-away points.
//
// A far-away thing (a scout, a ship, a wish, a traveler) needn't be a full mesh. It can be a
// SPATIAL NODE: one point that knows its relation to the camera — distance (→ scale/fade), whether
// it is in front and in the view cone (→ visibility), how centered it is (→ emphasis), and its
// screen-space direction (→ off-screen pointing). Rendered as a cheap glowing marker whose Gaussian
// sigma grows as you approach, it is the "efficient spatial node" the dreamfield uses for the
// fleet, the wishes, and any far point. Pure + node-testable.
//
//   relation(pos, camPos, camFwd, fovDeg)  — distance / inFront / angle / inCone / viewFactor
//   screenDir(pos, camPos, camFwd, camUp)  — screen-space direction (x=right, y=up, forward=depth)
//   sigma(distance, near, far)             — the Gaussian falloff: near = big/bright, far = dim
//   markerStyle(rel, opts)                 — the UI/UX marker: {show, size, opacity, color}
(function (root) {
  'use strict';

  function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
  function len(v) { return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) || 1; }
  function norm(v) { var l = len(v); return { x: v.x / l, y: v.y / l, z: v.z / l }; }
  function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }

  // the camera relation of a world point — the "intelligence" a marker needs
  function relation(pos, camPos, camFwd, fovDeg) {
    var d = norm(sub(pos, camPos));
    var f = norm(camFwd || { x: 0, y: 0, z: -1 });
    var fwd = dot(d, f);
    var inFront = fwd > 0;
    var angleDeg = Math.acos(Math.max(-1, Math.min(1, fwd))) * 180 / Math.PI;
    var halfFov = (fovDeg || 70) / 2;
    var inCone = angleDeg <= halfFov;
    var viewFactor = Math.max(0, Math.min(1, 1 - angleDeg / halfFov));   // 1 = dead center, 0 = cone edge
    return { distance: len(sub(pos, camPos)), inFront: inFront, angleDeg: angleDeg, inCone: inCone, viewFactor: viewFactor };
  }

  // screen-space direction (x = right, y = up, forward = depth) — for off-screen edge markers
  function screenDir(pos, camPos, camFwd, camUp) {
    var d = norm(sub(pos, camPos));
    var f = norm(camFwd || { x: 0, y: 0, z: -1 });
    var u = norm(camUp || { x: 0, y: 1, z: 0 });
    var r = cross(f, u);
    return { x: dot(d, r), y: dot(d, u), forward: dot(d, f) };
  }

  // the Gaussian falloff with distance — the "sigma" of the marker
  function sigma(distance, near, far) {
    near = near || 10; far = far || 200;
    var t = Math.max(0, Math.min(1, (distance - near) / (far - near)));
    return { scale: 1 - 0.7 * t, opacity: Math.exp(-3 * t) };
  }

  // the UI/UX marker style from a relation
  function markerStyle(rel, opts) {
    opts = opts || {};
    var color = opts.color || '#d4af37';
    if (!rel.inFront || !rel.inCone) return { show: false, size: 0, opacity: 0, color: color, distance: rel.distance };
    var s = sigma(rel.distance, opts.near, opts.far);
    var baseSize = opts.baseSize || 10;
    return {
      show: true,
      size: baseSize * s.scale,
      opacity: s.opacity * (0.35 + 0.65 * rel.viewFactor),
      color: color,
      distance: rel.distance
    };
  }

  var api = { relation: relation, screenDir: screenDir, sigma: sigma, markerStyle: markerStyle };
  root.SpatialNode = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // node self-test
  if (typeof require !== 'undefined' && require.main === module) {
    var cam = { x: 0, y: 0, z: 0 }, fwd = { x: 0, y: 0, z: -1 };
    var ahead = relation({ x: 0, y: 0, z: -50 }, cam, fwd, 70);      // dead ahead
    var side = relation({ x: 100, y: 0, z: 0 }, cam, fwd, 70);       // hard right (out of 35° cone)
    var behind = relation({ x: 0, y: 0, z: 50 }, cam, fwd, 70);      // behind
    var ok = ahead.inFront && ahead.inCone && ahead.viewFactor > 0.99 && ahead.distance === 50;
    ok = ok && side.inFront === false && side.inCone === false;       // hard right: not in front, not in cone
    ok = ok && behind.inFront === false;
    var s = sigma(10, 10, 200); var sFar = sigma(200, 10, 200);
    ok = ok && s.opacity === 1 && sFar.opacity < 0.1;                 // near bright, far dim
    var m = markerStyle({ distance: 10, inFront: true, inCone: true, viewFactor: 1 }, { near: 10, far: 200 });
    ok = ok && m.show && m.size > 0 && m.opacity > 0.9;          // near → bright
    var off = markerStyle(behind, { near: 10, far: 200 });
    ok = ok && !off.show;
    var sd = screenDir({ x: 1, y: 0, z: -1 }, cam, fwd, { x: 0, y: 1, z: 0 });
    ok = ok && sd.x > 0.5;                                            // right side
    console.log(ok ? '🟢 spatial-node PASS — camera relation + sigma + marker style' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
