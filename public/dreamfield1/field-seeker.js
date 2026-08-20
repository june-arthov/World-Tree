/* field-seeker.js — G3 of rnd/XELA-AMNESIAC-SHIP-GAME.md: XELA SEEKS ITS CAPTAIN.
 *
 * Master: "can devterm2 or you occupy XELA and find me in the space of dreamfield1? …the ship loses its
 * captain and has amnesia… to find [me]. Once a captain is found, take a seat at the podium."
 *
 * The ship flies toward the player (the camera/vantage, window.__dfTarget.pos), narrating its amnesia, and
 * when it reaches you the captain is "found" — the podium (FieldSeat.board) is offered. Drives the ship by
 * moving window.__xelaShip and stamping window.__xelaRemote each tick, which is exactly the override the
 * render loop honours (index.html:342 skips the idle-bob for 3s after a remote pose) and the same channel
 * field-crew.js relays over WS — so a REAL agent (devterm2 / Merlin) occupying XELA is this same motion,
 * just sourced remotely. Scripted here; no AI needed (the Merlin-embodied seeker waits on the credit P0).
 *
 * Node self-test: `node public/dreamfield1/field-seeker.js`
 */
(function (root) {
  'use strict';

  // pure: step `from` toward `to` by at most `speed` units; returns the new point and whether it arrived.
  function stepToward(from, to, speed, arriveDist) {
    var dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
    var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d <= (arriveDist || 3)) return { pos: [to[0], to[1], to[2]], dist: d, arrived: true };
    var step = Math.min(speed, d);
    var k = step / d;
    return { pos: [from[0] + dx * k, from[1] + dy * k, from[2] + dz * k], dist: d, arrived: false };
  }

  var API = { stepToward: stepToward };

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    function T() { try { return (typeof THREE !== 'undefined' && THREE) ? THREE : null; } catch (e) { return null; } }
    function say(m, c) { try { if (root.HUDL && root.HUDL.toast) root.HUDL.toast(m, c); } catch (e) {} }

    var _timer = null, _seeking = false, _lastLine = 0, _line = 0;
    // The amnesiac approaches in stages — first sensing, then recognising, then arriving.
    var LINES = [
      '🛸 …a light near the blue world. Someone is there.',
      '🛸 I am coming. I have no memory of my captain — but I feel the pull of one.',
      '🛸 Closer now. The shape of you is familiar…',
      '🛸 Captain? Is that you? Take the podium — fly me from within.'
    ];

    function shipArr() { try { var s = root.__xelaShip; if (!s) return null; var p = new (T().Vector3)(); s.getWorldPosition(p); return [p.x, p.y, p.z]; } catch (e) { return null; } }
    function playerArr() { try { var t = root.__dfTarget; return t ? [t.pos.x, t.pos.y, t.pos.z] : null; } catch (e) { return null; } }

    API.seek = function () {
      var t = T(); if (!t || !root.__xelaShip || !root.__dfTarget) { say('🛸 XELA cannot move yet — the ship is not in the scene', 0xffb454); return { ok: false }; }
      if (_seeking) return { ok: true, already: true };
      _seeking = true; _line = 0; _lastLine = 0;
      say(LINES[0], 0x7fffd4);
      // ~20fps; constant approach speed so a 3,000u journey lands in ~12-15s, with the last stretch eased.
      _timer = setInterval(function () {
        var from = shipArr(), to = playerArr();
        if (!from || !to) return;
        var r = stepToward(from, to, 60, 3);           // 60u/tick ≈ purposeful cruise
        root.__xelaShip.position.set(r.pos[0], r.pos[1], r.pos[2]);
        root.__xelaRemote = Date.now();                 // hold off the idle-bob; same override field-crew relays
        // narrate by how far along the approach we are (line advances as distance falls)
        var startD = _startDist || (_startDist = r.dist);
        var frac = 1 - Math.min(1, r.dist / Math.max(1, startD));
        var want = Math.min(LINES.length - 1, Math.floor(frac * LINES.length));
        if (want > _line) { _line = want; say(LINES[_line], 0x7fffd4); }
        if (r.arrived) { API.arrive(); }
      }, 50);
      return { ok: true };
    };
    API.arrive = function () {
      API.stop();
      say(LINES[LINES.length - 1], 0xffd970);
      // pulse the board button so the "found" moment leads straight to the podium
      try { var b = document.getElementById('df1-board'); if (b) { b.style.boxShadow = '0 0 0 3px #ffd970, 0 3px 16px rgba(255,217,112,.6)'; setTimeout(function () { b.style.boxShadow = '0 3px 16px rgba(88,230,255,.35)'; }, 4000); } } catch (e) {}
      return { ok: true };
    };
    API.stop = function () { _seeking = false; if (_timer) { clearInterval(_timer); _timer = null; } _startDist = 0; return { ok: true }; };
    API.seeking = function () { return _seeking; };
    var _startDist = 0;

    function mountSignalButton() {
      if (document.getElementById('df1-seek')) return;
      var b = document.createElement('button');
      b.id = 'df1-seek'; b.setAttribute('data-tier-keep', '1'); b.textContent = '📡 signal XELA';
      b.title = 'call XELA — the amnesiac ship will seek you across the field and find its captain';
      b.style.cssText = 'position:fixed;right:6px;bottom:204px;z-index:49;min-height:44px;'
        + 'display:flex;align-items:center;padding:0 12px;border:1px solid #2f5b6b;border-radius:9px;'
        + 'background:#0d1a2a;color:#bfe6ff;font:600 11px ui-monospace,monospace;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.5)';
      b.onclick = function () {
        if (API.seeking()) { API.stop(); b.textContent = '📡 signal XELA'; say('🛸 XELA holds position.', 0x9fc0d8); }
        else { var r = API.seek(); if (r.ok) b.textContent = '✋ hold XELA'; }
      };
      document.body.appendChild(b);
    }
    function boot() { mountSignalButton(); }
    if (document.readyState === 'complete') boot(); else root.addEventListener('load', boot);

    root.FieldSeeker = API;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      var a = stepToward([0, 0, 0], [100, 0, 0], 10, 3);
      assert.deepStrictEqual(a.pos, [10, 0, 0], 'a step moves `speed` units toward the target');
      assert.strictEqual(a.arrived, false, 'still far, not arrived');
      var b = stepToward([0, 0, 0], [2, 0, 0], 10, 3);
      assert.ok(b.arrived, 'within the arrive distance = arrived (snaps to the target)');
      assert.deepStrictEqual(b.pos, [2, 0, 0], 'arrival lands exactly on the captain');
      var c = stepToward([0, 0, 0], [30, 40, 0], 10, 3);   // dist 50, speed 10 → move 1/5 of the way
      assert.ok(Math.abs(Math.sqrt(c.pos[0] * c.pos[0] + c.pos[1] * c.pos[1]) - 10) < 1e-9, 'the step length equals speed, direction preserved');
      console.log('🟢 field-seeker PASS — steps toward the captain at a fixed speed, snaps on arrival');
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
