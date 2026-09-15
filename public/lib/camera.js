/* camera.js — WorldCamera: one altitude-adaptive control brain (the unified camera).
 * Consolidates the three half-cameras (descent orbit / earth orbit / field fly) into one
 * mode ladder: high = ORBIT the land, mid = FLY over it, low = WALK on it.
 * Pure helpers (no THREE dep) so the math is headlessly testable. Dual-mode export.
 */
(function (root) {
  'use strict';

  // altitude thresholds (meters) — mirrors the coords.js tile-level ladder
  var BANDS = [
    { mode: 'orbit', minAlt: 2000 },   // far: orbit a target, see the whole land
    { mode: 'fly',   minAlt: 8 },      // mid: free-fly (WASD / thumbstick)
    { mode: 'walk',  minAlt: 0 },      // near: ground-clamped walk
  ];

  function pickMode(altitudeMeters) {
    for (var i = 0; i < BANDS.length; i++) if (altitudeMeters >= BANDS[i].minAlt) return BANDS[i].mode;
    return 'walk';
  }

  // orbit camera position from yaw/pitch/radius around a target [x,y,z]
  function orbitPosition(target, yaw, pitch, radius) {
    var cp = Math.cos(pitch);
    return [
      target[0] + Math.sin(yaw) * cp * radius,
      target[1] + Math.sin(pitch) * radius,
      target[2] + Math.cos(yaw) * cp * radius,
    ];
  }

  // integrate a fly step: pos += (forward·fz + right·rx) * speed*dt, then damp
  // dir = yaw/pitch look; keys = {f,b,l,r,up,down}; returns new velocity (caller adds to pos)
  function flyVelocity(vel, yaw, pitch, keys, speed, dt) {
    var fx = Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch);
    var rx = Math.sin(yaw + Math.PI / 2), rz = Math.cos(yaw + Math.PI / 2);
    var s = speed * dt;
    if (keys.f) { vel[0] -= fx * s; vel[1] += fy * s; vel[2] -= fz * s; }   // forward (−Z look)
    if (keys.b) { vel[0] += fx * s; vel[1] -= fy * s; vel[2] += fz * s; }
    if (keys.l) { vel[0] -= rx * s; vel[2] -= rz * s; }
    if (keys.r) { vel[0] += rx * s; vel[2] += rz * s; }
    if (keys.up) vel[1] += s; if (keys.down) vel[1] -= s;
    return vel;
  }

  // smooth scalar lerp for mode transitions (e.g. blend orbit→fly)
  function damp(cur, target, lambda, dt) { return cur + (target - cur) * (1 - Math.exp(-lambda * dt)); }

  var API = { BANDS: BANDS, pickMode: pickMode, orbitPosition: orbitPosition, flyVelocity: flyVelocity, damp: damp };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.WorldCamera = API;
})(typeof window !== 'undefined' ? window : globalThis);
