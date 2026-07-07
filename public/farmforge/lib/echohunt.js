/* echohunt.js — 🎯 ECHO HUNT (plan 63 E9): the first audio GAME — find the hidden chirp by ear alone.
 * A beacon (pure oscillator, no file deps) chirps from a random point on a ring around you, routed
 * through an HRTF panner on the SFX bus: turn your head, walk toward the sound, get within the win
 * radius. Rising arpeggio + time on win. Trains real spatial hearing; built ONLY on Audiobus
 * primitives. Solo v1 (your hunt, your ears).
 *
 *   var hunt = Echohunt.mount({ listener(){...}, toast });
 *   hunt.start() · hunt.update() (each frame) · hunt.stop() · hunt.active()
 * Pure helpers ringSpot/isWin are node-testable: `node echohunt.js`.
 */
(function (root) {
  'use strict';

  var WIN_R = 2.5, MIN_D = 8, MAX_D = 22, CHIRP_EVERY = 1.4;

  // a random point on a ring [MIN_D..MAX_D] around p (y kept near head height)
  function ringSpot(p, rnd) {
    rnd = rnd || Math.random;
    var a = rnd() * Math.PI * 2, d = MIN_D + rnd() * (MAX_D - MIN_D);
    return { x: p.x + Math.cos(a) * d, y: p.y, z: p.z + Math.sin(a) * d };
  }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); }
  function isWin(me, spot) { return dist(me, spot) <= WIN_R; }

  var API = { ringSpot: ringSpot, isWin: isWin, dist: dist, WIN_R: WIN_R };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var p = { x: 10, y: 1.6, z: -5 };
      var s = ringSpot(p, function () { return 0.5; });
      var d = dist(p, s);
      assert.ok(d >= MIN_D - 0.01 && d <= MAX_D + 0.01, 'ring distance in bounds: ' + d);
      assert.strictEqual(s.y, p.y);
      assert.strictEqual(isWin(p, { x: p.x + 1, y: p.y, z: p.z }), true);
      assert.strictEqual(isWin(p, { x: p.x + 9, y: p.y, z: p.z }), false);
      assert.strictEqual(dist({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }), 5);
      console.log('echohunt self-test: 5/5 OK');
    }
    return;
  }

  function mount(opts) {
    opts = opts || {};
    if (!root.Audiobus) return null;
    var AB = root.Audiobus;
    var listener = opts.listener || function () { return null; };
    var toast = opts.toast || function () {};
    var spot = null, t0 = 0, chirpT = null, pan = null, lastHint = 0;

    function chirp() {
      var ctx = AB.ctx(); if (!ctx || !spot) return;
      if (!pan) {
        pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse';
        pan.refDistance = 2; pan.maxDistance = 60; pan.rolloffFactor = 1.2;
        pan.connect(AB.bus('sfx'));
      }
      pan.setPosition(spot.x, spot.y, spot.z);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = 1180; o.connect(g); g.connect(pan);
      var t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.start(t); o.stop(t + 0.4);
    }
    function fanfare() {
      var ctx = AB.ctx(); if (!ctx) return;
      [523, 659, 784, 1047].forEach(function (f, i) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(AB.bus('sfx'));
        var t = ctx.currentTime + i * 0.12;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.start(t); o.stop(t + 0.55);
      });
    }

    function start() {
      var me = listener(); if (!me || !me.pos) { toast('no position yet'); return false; }
      AB.resume();
      spot = ringSpot(me.pos); t0 = Date.now();
      chirp(); clearInterval(chirpT); chirpT = setInterval(chirp, CHIRP_EVERY * 1000);
      toast('🎯 ECHO HUNT — a sound hides nearby. Find it by ear.');
      return true;
    }
    function stop(silent) { clearInterval(chirpT); chirpT = null; spot = null; if (!silent) toast('echo hunt off'); }
    function update() {
      if (!spot) return;
      var me = listener(); if (!me || !me.pos) return;
      if (isWin(me.pos, spot)) {
        var secs = ((Date.now() - t0) / 1000).toFixed(1);
        stop(true); fanfare(); toast('🎯 FOUND in ' + secs + 's — your ears are sharp');
        if (opts.onWin) try { opts.onWin(secs); } catch (e) {}
        return;
      }
      var now = Date.now();   // soft hint every 6s: hot/cold by distance
      if (now - lastHint > 6000) { lastHint = now; var d = dist(me.pos, spot); toast(d < 6 ? '🔥 close…' : (d < 12 ? '🌤 warm' : '🧊 cold')); }
    }
    return { start: start, stop: stop, update: update, active: function () { return !!spot; } };
  }

  API.mount = mount;
  root.Echohunt = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
