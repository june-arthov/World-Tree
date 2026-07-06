/* hand-thrust.js — two-handed "swim through space" locomotion (plan 55 / the dolphin fly-mode wish).
 * Both hands OPEN + pushed FORWARD (out to reach) → thrust ramps, you glide forward along the hands.
 * Both hands FIST + pulled BACK to the hips → reverse. Neutral → thrust decays, you coast to a stop.
 * A PUMP not a toggle: push-open, pull-fist, push again = strokes that build speed (like breaststroke).
 * Reuses handinput (open/fist) + getHand joints + the dolly. The FEEL is entirely in the two pure fns
 * classifyThrust / stepThrust — node-testable: `node hand-thrust.js`.
 */
(function (root) {
  'use strict';

  var DEF = { reachFwd: 0.32, backZ: -0.02, hipDown: 0.35, rampUp: 2.2, decay: 3.0, maxSpeed: 4, revSpeed: 2.2, damp: 0.92 };

  // hands = [{gesture:'open'|'fist'|..., forward:m in front of head (+fwd), down:m below head}, {...}]
  // → 'fwd' (both open + both reached forward) | 'rev' (both fist + both pulled back/low) | 'idle'
  function classifyThrust(hands, cfg) {
    cfg = cfg || DEF; if (!hands || hands.length < 2 || !hands[0] || !hands[1]) return { mode: 'idle', reach: 0 };
    var L = hands[0], R = hands[1];
    var bothOpen = L.gesture === 'open' && R.gesture === 'open';
    var bothFwd = (L.forward || 0) >= cfg.reachFwd && (R.forward || 0) >= cfg.reachFwd;
    if (bothOpen && bothFwd) return { mode: 'fwd', reach: Math.min(L.forward, R.forward) };
    var bothFist = L.gesture === 'fist' && R.gesture === 'fist';
    var bothBack = ((L.forward || 0) <= cfg.backZ || (L.down || 0) >= cfg.hipDown) && ((R.forward || 0) <= cfg.backZ || (R.down || 0) >= cfg.hipDown);
    if (bothFist && bothBack) return { mode: 'rev', reach: 1 };
    return { mode: 'idle', reach: 0 };
  }

  // advance the signed velocity (accel while gesturing, damped glide otherwise). state={thrust,vel}.
  function stepThrust(state, mode, dt, cfg) {
    cfg = cfg || DEF; state = state || { thrust: 0, vel: 0 }; dt = Math.max(0, Math.min(0.1, dt || 0));
    if (mode === 'fwd') { state.thrust = Math.min(1, state.thrust + cfg.rampUp * dt); state.vel += state.thrust * cfg.maxSpeed * dt; }
    else if (mode === 'rev') { state.thrust = Math.min(1, state.thrust + cfg.rampUp * dt); state.vel -= state.thrust * cfg.revSpeed * dt; }
    else { state.thrust = Math.max(0, state.thrust - cfg.decay * dt); }
    state.vel *= Math.pow(cfg.damp, dt * 60);                       // frame-rate-independent glide/damping
    if (Math.abs(state.vel) < 0.001) state.vel = 0;                 // dead-stop threshold
    state.vel = Math.max(-cfg.revSpeed, Math.min(cfg.maxSpeed, state.vel));  // hard safety clamp
    return state;
  }

  if (typeof document === 'undefined') {
    var API0 = { classifyThrust: classifyThrust, stepThrust: stepThrust, DEF: DEF };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(classifyThrust([{ gesture: 'open', forward: 0.4 }, { gesture: 'open', forward: 0.5 }]).mode, 'fwd');
      assert.strictEqual(classifyThrust([{ gesture: 'open', forward: 0.1 }, { gesture: 'open', forward: 0.5 }]).mode, 'idle'); // one hand not reached
      assert.strictEqual(classifyThrust([{ gesture: 'fist', forward: -0.1, down: 0.5 }, { gesture: 'fist', forward: -0.1, down: 0.5 }]).mode, 'rev');
      assert.strictEqual(classifyThrust([{ gesture: 'fist', forward: 0.4 }, { gesture: 'open', forward: 0.4 }]).mode, 'idle'); // mixed
      assert.strictEqual(classifyThrust(null).mode, 'idle');
      // ramp: forward accelerates then a release decays + glides down toward 0
      var s = { thrust: 0, vel: 0 };
      for (var i = 0; i < 30; i++) stepThrust(s, 'fwd', 1 / 30);
      assert.ok(s.vel > 0 && s.vel <= DEF.maxSpeed, 'forward builds speed, capped');
      var v0 = s.vel; for (var j = 0; j < 60; j++) stepThrust(s, 'idle', 1 / 30);
      assert.ok(s.vel < v0, 'idle glides down');
      // reverse goes negative
      var r = { thrust: 0, vel: 0 }; for (var k = 0; k < 30; k++) stepThrust(r, 'rev', 1 / 30);
      assert.ok(r.vel < 0 && r.vel >= -DEF.revSpeed, 'reverse builds negative speed, capped');
      console.log('hand-thrust self-test: 8/8 OK');
    }
    return;
  }

  // ── LT2 driver (headset-tuned): read hands → move the dolly along the hand-average forward ──
  function mount(THREE, opts) {
    opts = opts || {}; THREE = THREE || root.THREE;
    var renderer = opts.renderer, dolly = opts.dolly, hi = opts.handinput || null, camGet = opts.camera || function () { return null; };
    var cfg = Object.assign({}, DEF, opts.cfg || {}), levelFlight = opts.levelFlight !== false;
    if (!THREE || !renderer || !dolly) return null;
    // track gesture per hand from handinput events
    var gest = ['open', 'open'];
    if (hi && hi.on) { hi.on('grabstart', function (e) { if (e.hand === 0 || e.hand === 1) gest[e.hand] = 'fist'; }); hi.on('grabend', function (e) { if (e.hand === 0 || e.hand === 1) gest[e.hand] = 'open'; }); }
    var state = { thrust: 0, vel: 0 }, _h = new THREE.Vector3(), _hd = new THREE.Vector3(), _fwd = new THREE.Vector3(), enabled = opts.enabled !== false;
    function handInfo(i, head, headFwd) {
      var hand = renderer.xr.getHand && renderer.xr.getHand(i); if (!hand || !hand.joints) return null;
      var w = hand.joints['wrist']; if (!w || !w.getWorldPosition) return null; w.getWorldPosition(_h);
      var rel = _h.clone().sub(head);
      return { gesture: gest[i], forward: rel.dot(headFwd), down: -rel.y, dir: _h.clone() };
    }
    function update(dt) {
      if (!enabled || !(renderer.xr && renderer.xr.isPresenting)) { state.vel = 0; return; }
      var cam = camGet(); if (!cam) return;
      cam.getWorldPosition(_hd); cam.getWorldDirection(_fwd); if (levelFlight) { _fwd.y = 0; if (_fwd.lengthSq() < 1e-4) _fwd.set(0, 0, -1); _fwd.normalize(); }
      var l = handInfo(0, _hd, _fwd), r = handInfo(1, _hd, _fwd); if (!l || !r) { state.vel *= 0.9; return; }
      var c = classifyThrust([l, r], cfg); stepThrust(state, c.mode, dt, cfg);
      if (state.vel) dolly.position.addScaledVector(_fwd, state.vel * dt);
    }
    return { update: update, setEnabled: function (b) { enabled = !!b; }, state: state, classifyThrust: classifyThrust, stepThrust: stepThrust };
  }

  var API = { mount: mount, classifyThrust: classifyThrust, stepThrust: stepThrust, DEF: DEF };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.HandThrust = API;
})(typeof window !== 'undefined' ? window : globalThis);
