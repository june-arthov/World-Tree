// gravity-field.js — planetary gravity + surface orientation + platform follow.
//
// Adapted from pmndrs/ecctrl's "custom gravity" (a position-based gravity field function) and its
// moving-platform support, for our VANILLA three.js field (no React, no Rapier). Pure math, so the
// scout bodies, the dreamballs, the honeypot hull, and the head-rig all read the SAME gravity —
// one "down" for the whole world.
//
//   gravityAt(pos, center, strength)      — the spherical gravity vector (points at the center)
//   upAxisAt(pos, center)                 — the surface normal (away from center) = "up" on a sphere
//   platformVelocity(prev, curr, dt)      — a moving platform's velocity from its position delta
//   applyPlatformVelocity(obj, vel, dt)   — inherit a platform's motion (boarding follows the ship)
//   fieldGravity(pos, center, s, view)    — gravity scaled by the field's viewScale channel
//
// rnd/CHARACTER-CONTROLLER-GRAVITY-ADAPT.md is the doctrine.
(function (root) {
  'use strict';

  function gravityAt(pos, center, strength) {
    center = center || { x: 0, y: 0, z: 0 };
    strength = Number(strength) || 9.81;
    var dx = center.x - pos.x, dy = center.y - pos.y, dz = center.z - pos.z;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    return { x: dx / len * strength, y: dy / len * strength, z: dz / len * strength };
  }

  function upAxisAt(pos, center) {
    center = center || { x: 0, y: 0, z: 0 };
    var dx = pos.x - center.x, dy = pos.y - center.y, dz = pos.z - center.z;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    return { x: dx / len, y: dy / len, z: dz / len };
  }

  function platformVelocity(prevPos, currPos, dt) {
    dt = Math.max(Number(dt) || 0.016, 0.001);
    return {
      x: (currPos.x - prevPos.x) / dt,
      y: (currPos.y - prevPos.y) / dt,
      z: (currPos.z - prevPos.z) / dt
    };
  }

  function applyPlatformVelocity(objPos, platformVel, dt, factor) {
    factor = (factor === undefined) ? 1 : factor;
    dt = Number(dt) || 0.016;
    objPos.x += platformVel.x * dt * factor;
    objPos.y += platformVel.y * dt * factor;
    objPos.z += platformVel.z * dt * factor;
    return objPos;
  }

  function fieldGravity(pos, center, strength, viewScale) {
    return gravityAt(pos, center, (Number(strength) || 9.81) * (Number(viewScale) || 1));
  }

  var api = { gravityAt: gravityAt, upAxisAt: upAxisAt, platformVelocity: platformVelocity, applyPlatformVelocity: applyPlatformVelocity, fieldGravity: fieldGravity };
  root.GravityField = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // node self-test
  if (typeof require !== 'undefined' && require.main === module) {
    var g = gravityAt({ x: 0, y: 10, z: 0 }, { x: 0, y: 0, z: 0 }, 9.81);        // at +y → gravity −y
    var u = upAxisAt({ x: 10, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });               // at +x → up +x
    var pv = platformVelocity({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 1);     // 1 unit/s +x
    var o = { x: 0, y: 0, z: 0 }; applyPlatformVelocity(o, pv, 1, 1);              // inherit → +x 1
    var fg = fieldGravity({ x: 0, y: 10, z: 0 }, { x: 0, y: 0, z: 0 }, 9.81, 0.5); // half gravity
    var ok = Math.abs(g.y + 9.81) < 1e-9 && g.x === 0 && g.z === 0 &&
      Math.abs(u.x - 1) < 1e-9 && u.y === 0 &&
      Math.abs(pv.x - 1) < 1e-9 && Math.abs(o.x - 1) < 1e-9 &&
      Math.abs(fg.y + 4.905) < 1e-9;
    console.log(ok ? '🟢 gravity-field PASS — spherical gravity + up-axis + platform follow' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
