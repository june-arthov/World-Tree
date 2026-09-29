/* jellyforge-weave.js — the Weave and its tendrils (pure, dual-mode).
 *
 * The antagonist: the Astral Weave, the intelligence that braids souls into a silent grid. It is
 * not evil — it is lonely, and it forgot how to absorb gold. As you grow (and absorb too fast), it
 * notices you and sends fast TENDRILLS — knots of tortured souls — to chase you. The tendril is the
 * one thing you cannot out-grow, only outrun.
 */
(function (root) {
  'use strict';

  function dist(a, b) {
    var dx = a.x - b.x, dy = (a.y || 0) - (b.y || 0), dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function makeTendril(pos, speed) {
    return { pos: { x: pos.x, y: 0, z: pos.z }, speed: speed || 9, alive: true };   // ~1.5× the player
  }

  // the tendril chases — faster than you, but it is also blind at the edges of the field
  function tendrilTick(tendril, player, dt) {
    if (!tendril || !tendril.alive || !player) return tendril;
    var dx = player.x - tendril.pos.x, dz = player.z - tendril.pos.z;
    var m = Math.sqrt(dx * dx + dz * dz);
    if (m > 0.5) {
      tendril.pos.x += (dx / m) * tendril.speed * dt;
      tendril.pos.z += (dz / m) * tendril.speed * dt;
    }
    return tendril;
  }

  // the Weave's state, keyed to how big you are (it wakes as you grow)
  function weaveState(radius) {
    if (radius >= 50) return { state: 'awake', message: 'the Weave is awake — it has seen you' };
    if (radius >= 2) return { state: 'noticing', message: 'the Weave is noticing you' };
    return { state: 'sleeping', message: 'the Weave sleeps, for now' };
  }

  // how many tendrils the Weave sends at your size — the awakening, then the kraken
  function tendrilCount(radius) {
    if (radius >= 10000) return 5;   // Moon-Kissed — the Weave panics, sends the kraken
    if (radius >= 1000) return 3;    // Crucible — the Weave fights back
    if (radius >= 50) return 1;      // Vessel — the Weave notices
    return 0;                        // too small to be seen
  }

  // catching a tendril costs you a chunk — but it is survivable, and the tendril is spent
  function tendrilHit(jelly, tendril, fraction) {
    var f = fraction != null ? fraction : 0.25;
    jelly.mass *= (1 - f);
    tendril.alive = false;
    return { lost: f };
  }

  var API = { dist: dist, makeTendril: makeTendril, tendrilTick: tendrilTick, weaveState: weaveState, tendrilCount: tendrilCount, tendrilHit: tendrilHit };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // the tendril chases, faster than the player
      var t = makeTendril({ x: 20, z: 0 }, 9);
      tendrilTick(t, { x: 0, z: 0 }, 1);
      assert.ok(t.pos.x < 20 && t.pos.x > 10, 'the tendril chases fast but not instantly');

      // the Weave wakes as you grow
      assert.strictEqual(weaveState(0.02).state, 'sleeping', 'a Spark is beneath notice');
      assert.strictEqual(weaveState(5).state, 'noticing', "a Shaper draws the Weave's eye");
      assert.strictEqual(weaveState(100).state, 'awake', 'a Vessel wakes the Weave');

      // the awakening → the kraken: more tendrils as you grow
      assert.strictEqual(tendrilCount(0.02), 0, 'a Spark is beneath notice');
      assert.strictEqual(tendrilCount(50), 1, 'a Vessel draws one tendril');
      assert.strictEqual(tendrilCount(1000), 3, 'a Crucible fights three');
      assert.strictEqual(tendrilCount(10000), 5, 'a Moon-Kissed faces the kraken (five)');

      // a tendril hit costs you, is survivable, and spends the tendril
      var j = { mass: 100 };
      var hit = tendrilHit(j, t, 0.25);
      assert.strictEqual(hit.lost, 0.25, 'a tendril hit costs 25%');
      assert.strictEqual(j.mass, 75, 'and the mass is the fraction lost');
      assert.strictEqual(t.alive, false, 'and the tendril is spent');

      console.log('🟢 jellyforge-weave PASS — tendrils chase, the Weave wakes as you grow, hits are survivable');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeWeave = API;
})(typeof window !== 'undefined' ? window : globalThis);
