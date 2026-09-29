/* jellyforge-steer.js — analogue steering (pure, dual-mode).
 *
 * The child-friendly control model: the jelly SWIMS toward where you point (mouse / finger /
 * device tilt), with smooth acceleration and damping — not 8-way digital snaps. Analogue means
 * the push scales with how far the pointer is, and the body coasts when you let go.
 */
(function (root) {
  'use strict';

  var DEFAULTS = { accel: 8, damping: 0.9, maxSpeed: 6, arrive: 3 };

  function accelToward(vel, dir, accel, dt) {
    return { x: vel.x + dir.x * accel * dt, y: vel.y + dir.y * accel * dt, z: vel.z + dir.z * accel * dt };
  }

  // exponential damping at a 60fps reference — no input means coast to a stop
  function damp(vel, damping, dt) {
    var k = Math.pow(Math.max(0, Math.min(1, damping)), dt * 60);
    return { x: vel.x * k, y: vel.y * k, z: vel.z * k };
  }

  function magnitude(v) { return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z); }

  function clampSpeed(vel, maxSpeed) {
    var m = magnitude(vel);
    if (m > maxSpeed) { var s = maxSpeed / m; return { x: vel.x * s, y: vel.y * s, z: vel.z * s }; }
    return vel;
  }

  // one analogue steer tick: seek-with-arrival toward the pointer (null = coast).
  // state = { pos:{x,y,z}, vel:{x,y,z} }. Returns the mutated state.
  function steerTick(state, pointer, dt, opts) {
    opts = opts || {};
    var accel = opts.accel != null ? opts.accel : DEFAULTS.accel;
    var damping = opts.damping != null ? opts.damping : DEFAULTS.damping;
    var maxSpeed = opts.maxSpeed != null ? opts.maxSpeed : DEFAULTS.maxSpeed;
    var arrive = opts.arrive != null ? opts.arrive : DEFAULTS.arrive;

    var vel = state.vel;
    if (pointer) {
      var dx = pointer.x - state.pos.x, dy = pointer.y - state.pos.y, dz = pointer.z - state.pos.z;
      var m = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (m > 0.001) {
        var dirX = dx / m, dirY = dy / m, dirZ = dz / m;
        var speed = maxSpeed;
        if (m < arrive) speed = maxSpeed * Math.max(0.15, m / arrive);   // arrival: slow to land, no overshoot
        vel = {
          x: vel.x + (dirX * speed - vel.x) * accel * dt,
          y: vel.y + (dirY * speed - vel.y) * accel * dt,
          z: vel.z + (dirZ * speed - vel.z) * accel * dt
        };
      }
    } else {
      vel = damp(vel, damping, dt);
    }
    vel = clampSpeed(vel, maxSpeed);
    state.vel = vel;
    state.pos = { x: state.pos.x + vel.x * dt, y: state.pos.y + vel.y * dt, z: state.pos.z + vel.z * dt };
    return state;
  }

  // device tilt → steering direction. gamma (left/right) → x, beta (front/back) → z, both clamped.
  function tiltToDir(beta, gamma, limit) {
    var lim = limit != null ? limit : 0.5;   // radians of full deflection
    var x = Math.max(-1, Math.min(1, gamma / lim));
    var z = Math.max(-1, Math.min(1, beta / lim));
    var m = Math.sqrt(x * x + z * z);
    if (m > 1) { x /= m; z /= m; }           // keep the direction on the unit circle
    return { x: x, y: 0, z: z };
  }

  var API = { DEFAULTS: DEFAULTS, accelToward: accelToward, damp: damp, magnitude: magnitude, clampSpeed: clampSpeed, steerTick: steerTick, tiltToDir: tiltToDir };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // accel pushes along the direction; damp shrinks the magnitude
      var v = accelToward({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 10, 1);
      assert.ok(v.x > 0 && v.y === 0 && v.z === 0, 'accel is along the direction');
      var d = damp({ x: 10, y: 0, z: 0 }, 0.9, 1);
      assert.ok(Math.abs(d.x) < 10, 'damp reduces the magnitude');
      assert.strictEqual(magnitude({ x: 3, y: 4, z: 0 }), 5, 'magnitude is the 3-4-5 hypotenuse');

      // clamp caps the speed, never below
      var c = clampSpeed({ x: 100, y: 0, z: 0 }, 6);
      assert.ok(Math.abs(magnitude(c) - 6) < 1e-9, 'clamp caps at maxSpeed');
      assert.strictEqual(clampSpeed({ x: 1, y: 0, z: 0 }, 6).x, 1, 'a slow velocity is untouched');

      // a full steer tick: with a pointer the jelly turns toward it and moves
      var state = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
      steerTick(state, { x: 10, y: 0, z: 0 }, 0.1);
      assert.ok(state.vel.x > 0, 'steer pushes toward the pointer');
      assert.ok(state.pos.x > 0, 'and the body moves');
      assert.ok(magnitude(state.vel) <= DEFAULTS.maxSpeed + 1e-9, 'max speed is never exceeded');

      // no pointer → coast and decay to a stop
      var coast = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 5, y: 0, z: 0 } };
      for (var i = 0; i < 200; i++) steerTick(coast, null, 1 / 60);
      assert.ok(magnitude(coast.vel) < 0.1, 'with no pointer the jelly coasts to a stop');

      // arrival: the jelly LANDS on the target, it does not orbit
      var land = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
      for (var i2 = 0; i2 < 300; i2++) steerTick(land, { x: 5, y: 0, z: 0 }, 1 / 60);
      assert.ok(Math.abs(land.pos.x - 5) < 1, 'seek-with-arrival lands on the target (no orbit), got dist ' + Math.abs(land.pos.x - 5).toFixed(2));

      // tilt: full left = -x, full forward = -z (screen convention), and it clamps to the unit circle
      assert.ok(tiltToDir(0, -0.5).x < -0.99, 'full left tilt steers left');
      assert.ok(tiltToDir(0.5, 0).z > 0.99, 'full forward tilt steers forward');
      assert.ok(magnitude(tiltToDir(0.5, 0.5)) <= 1.0000001, 'diagonal tilt stays on the unit circle');

      console.log('🟢 jellyforge-steer PASS — analogue accel/damp/clamp, pointer-follow, tilt-to-dir');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeSteer = API;
})(typeof window !== 'undefined' ? window : globalThis);
