/* jellyforge-audio.js — the frequency hum + absorption chimes (pure + browser audio).
 *
 * The jelly HUMS — and its pitch is its size. Bigger = deeper (a whale's register), so you can
 * hear yourself grow without looking. Pure part is the pitch mapping; the browser half is WebAudio.
 */
(function (root) {
  'use strict';

  var BASE_HZ = 220;   // A3 — the Spark's hum

  // the hum pitch: bigger = deeper. 2cm ≈ 177 Hz, 1m ≈ 17 Hz (subsonic, clamped by the browser)
  function freqForRadius(radius) {
    var r = Math.max(0, +radius || 0);
    return BASE_HZ / (1 + r * 12);
  }

  // the chime pitch for an absorbed frequency (each colour has its own note, high = good)
  var CHIME = { gold: 880, silver: 440, black: 110, violet: 660, azure: 523, green: 587, white: 784, gray: 392 };
  function chimeFor(frequency) { return CHIME[frequency] || 440; }

  // browser audio: a live hum oscillator that tracks the jelly's radius + a chime() for absorption
  function mount(opts) {
    opts = opts || {};
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    var ctx = new AC();
    var osc = null, gain = null;
    var api = {
      ctx: ctx,
      // start/update the hum — call whenever the radius changes
      hum: function (radius, volume) {
        if (!osc) {
          osc = ctx.createOscillator();
          gain = ctx.createGain();
          osc.type = 'sine';
          gain.gain.value = volume != null ? volume : 0.05;
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start();
        }
        osc.frequency.setTargetAtTime(Math.max(20, freqForRadius(radius)), ctx.currentTime, 0.1);
        if (volume != null) gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.1);
      },
      // a short chime when you absorb a frequency
      chime: function (frequency, volume) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = chimeFor(frequency);
        g.gain.value = volume != null ? volume : 0.2;
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        o.connect(g); g.connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + 0.4);
      },
      stop: function () { if (osc) { try { osc.stop(); } catch (e) {} osc = null; } }
    };
    return api;
  }

  var API = { BASE_HZ: BASE_HZ, CHIME: CHIME, freqForRadius: freqForRadius, chimeFor: chimeFor, mount: mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // bigger = deeper, monotonically
      assert.ok(freqForRadius(0.02) > freqForRadius(1), 'a 2cm Spark hums higher than a 1m Shaper');
      assert.ok(freqForRadius(1) > freqForRadius(100), 'and a Shaper hums higher than a World-Jelly');
      assert.ok(freqForRadius(0) === BASE_HZ, 'zero radius is the base hum');
      assert.ok(freqForRadius(0.02) < BASE_HZ, 'any size drops below the base');

      // chimes: gold rings high, black tolls low
      assert.ok(chimeFor('gold') > chimeFor('black'), 'hope chimes high, trauma tolls low');
      assert.strictEqual(chimeFor('nonsense'), 440, 'unknown frequencies default to A4');

      console.log('🟢 jellyforge-audio PASS — the hum pitch is the size, gold chimes high, black tolls low');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeAudio = API;
})(typeof window !== 'undefined' ? window : globalThis);
