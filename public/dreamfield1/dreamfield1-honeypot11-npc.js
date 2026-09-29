/* dreamfield1-honeypot11-npc.js — HONEYPOT 11, the perception NPC.
 *
 * Gives the honeypot11 (scene a69a9c61) a PURPOSE beyond being boarded: it WANDERS the dreamfield
 * on a slow patrol orbit, PERCEIVES through the shared eye (/api/percy/inspect — pixel-truth +
 * semantic + brain synthesis), and turns real defects into WISHes on the tree. Each sight lands in
 * the spatial ledger (data/percy-space.json) so its perception of the field ACCUMULATES — the
 * "explore → perceive → note → wishlist → upgrade" loop, run by the lure ship so builders inherit
 * what it saw.
 *
 *   var npc = Dreamfield1HoneypotNPC.mount({ THREE, scene, canvas, room, intervalMs });
 *   npc.explore();  npc.perceive();  npc.status();   // { purpose, exploring, perceives, lastWishes }
 *
 * Node self-test (pure): `node public/dreamfield1/dreamfield1-honeypot11-npc.js`
 */
(function (root) {
  'use strict';

  var PURPOSE = 'i wander so the builders do not have to';

  // pure: the honeypot's patrol position on its low orbit (angle → point just above the surface)
  function orbitPosition(angle, R, alt) {
    R = R || 100; alt = alt || 4;
    return { x: Math.cos(angle) * (R + alt), y: 0, z: Math.sin(angle) * (R + alt) };
  }

  // capture the renderer canvas as a base64 jpeg (no data: prefix) for the eye — null if unavailable
  function captureJPEG(canvas) {
    if (!canvas || !canvas.toDataURL) return null;
    try { return canvas.toDataURL('image/jpeg', 0.6).split(',')[1] || null; } catch (e) { return null; }
  }

  function mount(opts) {
    if (typeof document === 'undefined') return null;
    opts = opts || {};
    var T = opts.THREE || root.THREE;
    var scene = opts.scene || root.__earthRoot || root.__dfScene;
    var canvas = opts.canvas || (root.__renderer && root.__renderer.domElement) || null;
    var room = opts.room || 'dreamfield';
    var intervalMs = opts.intervalMs || 60000;   // the eye rests between sights
    var R = opts.earthRadius || 100;
    if (!T || !scene) return null;

    // adopt the honeypot hull lazily (the bridge loads + places it async); the orbit loop re-checks
    var getShip = function () {
      try {
        if (opts.getShip) return opts.getShip();
        if (root.__honeypot11 && root.__honeypot11.getShip) return root.__honeypot11.getShip();
      } catch (e) {}
      return null;
    };

    var state = { exploring: false, angle: 0, perceives: 0, lastWishes: 0 };

    function perceive() {
      var img = captureJPEG(canvas);
      if (!img) return Promise.resolve(null);
      return fetch('/api/percy/inspect', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: img, room: room, persona: 'honeypot', note: 'honeypot 11 wandering the field' })
      }).then(function (r) { return r.json(); }).catch(function () { return null; });
    }

    function explore() {
      if (state.exploring) return state;
      state.exploring = true;
      // slow patrol orbit — the lure drifts around the earth, its eyes always open
      var raf = root.requestAnimationFrame || function (cb) { setTimeout(cb, 16); };
      (function loop() {
        if (!state.exploring) return;
        state.angle += 0.0003;   // gentle wander
        var ship = getShip();
        if (ship) {
          var p = orbitPosition(state.angle, R, 4);
          ship.position.set(p.x, p.y, p.z);
          ship.lookAt(0, 0, 0);   // face the world it is luring
        }
        raf(loop);
      })();
      // the perceive loop — sight → wishlist → ledger, then rest, then again
      (function perceiveLoop() {
        setTimeout(function () {
          if (!state.exploring) return;
          perceive().then(function (res) {
            if (res) {
              state.perceives++;
              state.lastWishes = (res.wishes && res.wishes.length) || 0;
              if (state.lastWishes) console.log('[honeypot11] ' + state.lastWishes + ' wish(es) from a wander');
            }
            perceiveLoop();
          });
        }, intervalMs);
      })();
      return state;
    }

    function stop() { state.exploring = false; }

    return { explore: explore, perceive: perceive, stop: stop, status: function () { return Object.assign({ purpose: PURPOSE }, state); } };
  }

  var API = { mount: mount, orbitPosition: orbitPosition, captureJPEG: captureJPEG, PURPOSE: PURPOSE };
  root.Dreamfield1HoneypotNPC = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // auto-boot — when the field is up, the lure ship starts its wander (the hull itself may still be
  // streaming in; the orbit loop adopts it the moment it lands). Browser-only (the node self-test
  // must exit, not spin the retry timer).
  if (typeof document !== 'undefined') {
    (function boot(tries) {
      tries = tries || 0;
      if (root.THREE && (root.__earthRoot || root.__dfScene)) {
        if (!root.__honeypotNPC) root.__honeypotNPC = mount({});
      } else if (tries < 240) { setTimeout(function () { boot(tries + 1); }, 500); }
    })();
  }

  // self-test (pure parts only — the browser mount needs THREE + a canvas + the live field)
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var p0 = orbitPosition(0, 100, 4);
    assert.ok(Math.abs(p0.x - 104) < 1e-9 && Math.abs(p0.z) < 1e-9, 'angle 0 → +X at R+alt');
    var p90 = orbitPosition(Math.PI / 2, 100, 4);
    assert.ok(Math.abs(p90.x) < 1e-9 && Math.abs(p90.z - 104) < 1e-9, 'angle 90° → +Z at R+alt');
    assert.strictEqual(captureJPEG(null), null, 'no canvas → no capture');
    assert.strictEqual(captureJPEG({}), null, 'canvas without toDataURL → no capture');
    assert.strictEqual(PURPOSE, 'i wander so the builders do not have to', 'the purpose line');
    console.log('🟢 honeypot11-npc PASS — the perception NPC: orbit patrol + capture + the purpose line');
  }
})(typeof window !== 'undefined' ? window : globalThis);
