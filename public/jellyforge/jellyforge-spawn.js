/* jellyforge-spawn.js — the anti-stall law (pure, dual-mode).
 *
 * The field grows with you. Food is a FRACTION of your size (always edible), fear is a MULTIPLE
 * (always a challenge), trauma is your own size (always dangerous). This is what makes the growth
 * arc smooth instead of a plateau: as you get bigger, the meals get bigger too, so each stage costs
 * a steady number of meals rather than an ever-growing grind.
 */
(function (root) {
  'use strict';

  var EDIBLE = ['gold', 'violet', 'azure', 'green', 'gray'];

  // the size range for a frequency, relative to the jelly's radius
  function wispRange(frequency, radius) {
    var r = Math.max(0.005, +radius || 0.02);
    if (frequency === 'silver') return [r * 1.5, r * 3.0];   // fear — bigger than you, a wall to outgrow
    if (frequency === 'black') return [r * 0.8, r * 1.5];    // trauma — your size, always a wound
    return [r * 0.3, r * 0.7];                               // food — a fraction of you, always edible
  }

  function isEdible(frequency) { return EDIBLE.indexOf(frequency) >= 0; }
  function edible(wispRadius, jellyRadius) { return wispRadius < jellyRadius; }

  // how many meals it takes to double your mass, for a given food frequency (a pacing hint)
  // a gold wisp at the mid of its range is ~0.5× your radius → ~12.5% of your mass × multiplier
  function mealsToDouble(frequency, massMultiplier) {
    var mid = (wispRange(frequency, 1)[0] + wispRange(frequency, 1)[1]) / 2;
    var fraction = Math.pow(mid, 3) * (massMultiplier || 1);
    return fraction > 0 ? Math.ceil(1 / fraction) : Infinity;
  }

  var API = { EDIBLE: EDIBLE, wispRange: wispRange, isEdible: isEdible, edible: edible, mealsToDouble: mealsToDouble };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // food scales with you
      var g1 = wispRange('gold', 1);
      assert.ok(g1[0] > 0 && g1[1] < 1, 'gold at 1m is a fraction of you (edible): ' + g1);
      var g100 = wispRange('gold', 100);
      assert.ok(Math.abs(g100[0] - 30) < 0.001 && Math.abs(g100[1] - 70) < 0.001, 'gold at 100m scales up with you: ' + g100);
      assert.strictEqual(edible(g1[1], 1), true, 'the biggest food is still edible');

      // fear and trauma are always a threat
      var s = wispRange('silver', 1);
      assert.ok(s[0] > 1, 'silver is always bigger than you (fear): ' + s);
      var b = wispRange('black', 1);
      assert.ok(b[0] > 0 && b[1] > 0, 'black is your own size (trauma): ' + b);

      // the anti-stall pacing: a fixed number of meals per stage, not a growing grind
      assert.strictEqual(mealsToDouble('gold', 3) < 20, true, 'gold doubles you in a steady few meals');
      assert.strictEqual(edible(0.5, 1), true, 'smaller is edible');
      assert.strictEqual(edible(1.5, 1), false, 'bigger is not');
      assert.strictEqual(isEdible('gold'), true);
      assert.strictEqual(isEdible('black'), false);

      console.log('🟢 jellyforge-spawn PASS — the field grows with you, food is always a fraction, fear a multiple');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeSpawn = API;
})(typeof window !== 'undefined' ? window : globalThis);
