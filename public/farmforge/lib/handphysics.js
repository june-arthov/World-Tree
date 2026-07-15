/* handphysics.js — HND3 of plan 34: throw grabbed objects with light physics + sound.
 * No physics engine (cannon-es refused, plan 32) — a small hand-rolled integrator: on release the
 * grab hands us the object + the hand's velocity; we fly it under gravity, bounce it off the floor
 * (with damping), let thrown things bump each other (sphere-sphere), and rest them. chime gives a
 * whoosh on throw and a thud on landing. The moving object re-broadcasts onMove so peers see the arc.
 *
 *   var hp = Handphysics.mount(THREE, { scene, chime, floorY, onMove:fn(id,[x,y,z]), toast });
 *   hp.throwObj(obj3d, [vx,vy,vz], id)   // called by grab.onRelease when the throw is fast enough
 *   hp.update(dt)                         // call each frame
 *
 * Pure helpers integrate / floorBounce / speedOf are node-testable: `node handphysics.js`.
 */
(function (root) {
  'use strict';

  var G = -9.8;   // m/s^2, human-scale scenes
  // mutate p,v by one step of gravity; returns p
  function integrate(p, v, dt, g) { g = (g == null ? G : g); v.y += g * dt; p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; return p; }
  // bounce off a floor plane at floorY with restitution + ground friction; returns true if it bounced
  function floorBounce(p, v, floorY, rest) {
    if (p.y > floorY) return false;
    p.y = floorY; if (v.y < 0) v.y = -v.y * (rest == null ? 0.45 : rest); v.x *= 0.6; v.z *= 0.6; return true;
  }
  function speedOf(v) { return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z); }

  function mount(THREE, opts) {
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene;
    var chime = opts.chime || root.Chime || null;
    var floorY = (opts.floorY == null ? 0.12 : opts.floorY);
    var onMove = opts.onMove || function () {};
    var toast = opts.toast || function () {};
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var flying = [];   // { obj, vel(Vector3), id, rest, r, rest_ticks, syncAcc }
    var cfg = { gravity: G, bounce: 0.45 };   // live-tunable (VR panel)
    function setCfg(o) { if (!o) return; if (o.gravity != null) cfg.gravity = +o.gravity; if (o.bounce != null) cfg.bounce = Math.max(0, Math.min(0.95, +o.bounce)); }
    function getCfg() { return { gravity: cfg.gravity, bounce: cfg.bounce }; }
    function whoosh() { if (chime && chime.tone) { chime.tone(520, 0, 0.12, 'sawtooth', 0.05); chime.tone(300, 0.06, 0.14, 'sawtooth', 0.04); } }
    function thud() { if (chime && chime.tone) chime.tone(90, 0, 0.11, 'sine', 0.09); }

    function throwObj(obj, vel, id) {
      if (!obj) return;
      var v = new THREE.Vector3(vel[0] || 0, vel[1] || 0, vel[2] || 0);
      // clamp absurd velocities (tracking glitches) so nothing rockets to infinity
      if (speedOf(v) > 12) v.multiplyScalar(12 / speedOf(v));
      flying.push({ obj: obj, vel: v, id: id || null, rest: cfg.bounce, r: 0.2, rests: 0, syncAcc: 0 });
      whoosh();
    }

    function update(dt) {
      dt = Math.min(dt || 0.016, 0.05);   // clamp big frame gaps (no tunneling)
      for (var i = flying.length - 1; i >= 0; i--) {
        var f = flying[i], p = f.obj.position;
        integrate(p, f.vel, dt, cfg.gravity);
        if (floorBounce(p, f.vel, floorY, f.rest)) { if (Math.abs(f.vel.y) > 0.6) thud(); }
        // cheap pairwise collision between thrown objects (few at a time)
        for (var j = i - 1; j >= 0; j--) { var g2 = flying[j], dp = p.clone().sub(g2.obj.position), d = dp.length(), min = f.r + g2.r;
          if (d > 0 && d < min) { var n = dp.multiplyScalar(1 / d); var push = (min - d) / 2; p.addScaledVector(n, push); g2.obj.position.addScaledVector(n, -push); var relax = 0.5; f.vel.addScaledVector(n, relax); g2.vel.addScaledVector(n, -relax); thud(); }
        }
        var sp = speedOf(f.vel);
        if (p.y <= floorY + 0.01 && sp < 0.4) { f.rests++; f.vel.set(0, 0, 0); }   // coming to rest
        f.syncAcc += dt; if (f.syncAcc > 0.12 && f.id) { f.syncAcc = 0; try { onMove(f.id, [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]); } catch (e) {} }
        if (f.rests > 6) { if (f.id) { try { onMove(f.id, [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]); } catch (e) {} } flying.splice(i, 1); }   // settled -> final sync + drop from sim
      }
    }

    return { throwObj: throwObj, update: update, count: function () { return flying.length; }, setCfg: setCfg, getCfg: getCfg };
  }

  var API = { mount: mount, integrate: integrate, floorBounce: floorBounce, speedOf: speedOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Handphysics = API;

  // ── self-test (node): `node handphysics.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var p = { x: 0, y: 5, z: 0 }, v = { x: 1, y: 0, z: 0 };
    integrate(p, v, 1, -10); assert.strictEqual(p.y, -5); assert.strictEqual(v.y, -10); assert.strictEqual(p.x, 1); // fell + moved
    var p2 = { x: 0, y: -0.5, z: 0 }, v2 = { x: 2, y: -3, z: 0 };
    assert.strictEqual(floorBounce(p2, v2, 0, 0.5), true); assert.strictEqual(p2.y, 0); assert.strictEqual(v2.y, 1.5); // bounced up at half
    assert.ok(v2.x < 2);                                  // ground friction
    assert.strictEqual(floorBounce({ x: 0, y: 2, z: 0 }, { x: 0, y: -1, z: 0 }, 0), false); // above floor -> no bounce
    assert.strictEqual(speedOf({ x: 3, y: 4, z: 0 }), 5);
    assert.strictEqual(typeof mount({}), 'object');       // headless -> null
    console.log('handphysics self-test: 6/6 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
