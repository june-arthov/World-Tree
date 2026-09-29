/* jellyforge-moon.js — the Moon endgame (pure + render).
 *
 * The goal: grow to World-Jelly and EAT the Moon — not to destroy her, but to remember. The Moon
 * is a fossilized soul, the first being the Weave ever captured, asleep four billion years. Eat
 * her, and the Oasis transformation: violet becomes lavender-gold, craters become eyes, and you
 * shrink — by choice — to teach a newborn how to eat a star.
 */
(function (root) {
  'use strict';
  var C = (typeof module !== 'undefined' && module.exports) ? require('./jellyforge-core.js') : root.JellyforgeCore;

  var MOON_EAT_RADIUS = 100000;   // World-Jelly — the same threshold the core's won() uses

  // how close the jelly is to eating the Moon, 0..1, on a LOG scale (growth is exponential, so
  // linear progress would sit at ~0 forever and leap at the end)
  function progressToMoon(radius) {
    var start = 0.02, moon = MOON_EAT_RADIUS;
    var r = Math.max(start, +radius || 0);
    var p = Math.log(r / start) / Math.log(moon / start);
    return Math.max(0, Math.min(1, p));
  }

  // the Moon's relationship to you right now
  function moonStatus(radius) {
    var p = progressToMoon(radius);
    if (p >= 1) return { state: 'eatable', progress: 1, message: '🌕 the Moon is yours — eat her!' };
    if (p >= 0.85) return { state: 'close', progress: p, message: '🌕 the Moon is near… she is waiting' };
    return { state: 'distant', progress: p, message: '🌕 a pale face watches from far away' };
  }

  function canEatMoon(jelly) { return !!jelly && jelly.radius >= MOON_EAT_RADIUS; }

  // eat the Moon — the Oasis transformation (the win state)
  function eatMoon(jelly) {
    if (!canEatMoon(jelly)) return { error: 'not-big-enough', need: MOON_EAT_RADIUS, have: jelly.radius };
    jelly.won = true;
    jelly.frequency = 'lavender-gold';
    return { type: 'sanctuary', won: true, frequency: 'lavender-gold',
      message: 'the Moon opens her ancient lids and smiles. Now let us untangle Earth.' };
  }

  // mount the Moon into a THREE scene (browser) — a pale, distant sphere that slowly draws near as you grow
  function mount(scene, T, opts) {
    opts = opts || {};
    if (!scene || !T) return null;
    var R = opts.radius || 6;
    var moon = new T.Mesh(
      new T.SphereGeometry(R, 48, 48),
      new T.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.9, emissive: 0x1a1a2e, emissiveIntensity: 0.4 })
    );
    moon.position.set(opts.x != null ? opts.x : 0, opts.y != null ? opts.y : 40, opts.z != null ? opts.z : -60);
    scene.add(moon);
    // the "eye" — a faint glow that wakes when she is eaten
    var eye = new T.Mesh(new T.SphereGeometry(R * 0.28, 24, 24),
      new T.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0 }));
    moon.add(eye);
    return {
      mesh: moon, eye: eye,
      update: function (radius) {
        var s = moonStatus(radius);
        // the Moon draws nearer as you grow (narrative scale, not physical)
        var nearness = 1 - s.progress;
        moon.position.y = 40 - nearness * 28;
        moon.position.z = -60 + nearness * 40;
        eye.material.opacity = s.state === 'eatable' ? 0.9 : (s.state === 'close' ? 0.35 : 0);
        return s;
      }
    };
  }

  var API = { MOON_EAT_RADIUS: MOON_EAT_RADIUS, progressToMoon: progressToMoon, moonStatus: moonStatus, canEatMoon: canEatMoon, eatMoon: eatMoon, mount: mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // progress is log-scaled: monotonic, 0 at the start, 1 at the Moon
      assert.strictEqual(progressToMoon(0.02), 0, 'a Spark is 0% to the Moon');
      assert.strictEqual(progressToMoon(MOON_EAT_RADIUS), 1, 'a World-Jelly is 100%');
      assert.ok(progressToMoon(2) > progressToMoon(0.02), 'progress is monotonic');
      assert.ok(progressToMoon(2) > 0.25, 'a Shaper (2m) is already a meaningful fraction (log scale)');

      // the Moon's states
      assert.strictEqual(moonStatus(0.02).state, 'distant', 'a Spark sees a distant Moon');
      assert.ok(moonStatus(2).progress < 0.85, 'a Shaper is not yet close');
      assert.strictEqual(moonStatus(MOON_EAT_RADIUS).state, 'eatable', 'a World-Jelly can eat the Moon');

      // the Oasis transformation
      var jelly = C.makeJelly({ radius: MOON_EAT_RADIUS });
      var win = eatMoon(jelly);
      assert.strictEqual(win.type, 'sanctuary', 'eating the Moon is the sanctuary state');
      assert.strictEqual(jelly.won, true, 'and it is the win');
      assert.strictEqual(jelly.frequency, 'lavender-gold', 'violet becomes lavender-gold');
      assert.strictEqual(eatMoon(C.makeJelly({ radius: 0.02 })).error, 'not-big-enough', 'a Spark cannot eat the Moon');

      console.log('🟢 jellyforge-moon PASS — log-scaled progress, distant→close→eatable, the Oasis win');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeMoon = API;
})(typeof window !== 'undefined' ? window : globalThis);
