/* jellyforge-oasis.js — the Oasis, the final beat (pure, dual-mode).
 *
 * The story does not end with the win — it loops. After you eat the Moon and become the Oasis, you
 * SHRINK BY CHOICE (not from loss) back to a Spark, keeping your wisdom and your unions — and a
 * newborn Jellyforge appears for you to teach. "Come. I will show you how to eat a star." The win
 * is not a stop, it is a turn of the wheel.
 */
(function (root) {
  'use strict';
  var C = (typeof module !== 'undefined' && module.exports) ? require('./jellyforge-core.js') : root.JellyforgeCore;

  // shrink by choice — the win resets to a Spark, but the wisdom and the unions are kept (new game+)
  function shrinkByChoice(jelly) {
    var kept = { wisdom: jelly.intelligence, unions: jelly.unionCount, memory: jelly.absorbed ? jelly.absorbed.length : 0 };
    jelly.radius = 0.02;
    jelly.mass = C.massFromRadius(0.02, jelly.density);
    jelly.frequency = 'lavender-gold';
    jelly.oasis = true;
    jelly.shrunk = true;
    jelly.cycles = (jelly.cycles || 0) + 1;
    return { kept: kept, message: 'you shrink by choice, and remember. the cycle begins again.' };
  }

  // the newborn that appears, for you to teach
  function newborn() {
    return C.makeJelly({ radius: 0.02, frequency: 'violet' });
  }

  // the teaching — the last line, passed on
  function teach(newbornJelly) {
    return { newborn: newbornJelly, message: 'come. I will show you how to eat a star.' };
  }

  var API = { shrinkByChoice: shrinkByChoice, newborn: newborn, teach: teach };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // the win resets to a Spark, but the wisdom is kept
      var jelly = C.makeJelly({ radius: 100000, intelligence: 400, unionCount: 8 });
      var r = shrinkByChoice(jelly);
      assert.ok(Math.abs(jelly.radius - 0.02) < 1e-12, 'you shrink back to a Spark');
      assert.strictEqual(r.kept.wisdom, 400, 'the wisdom is kept');
      assert.strictEqual(r.kept.unions, 8, 'the unions are kept');
      assert.strictEqual(jelly.frequency, 'lavender-gold', 'you carry the Oasis colour');
      assert.strictEqual(jelly.cycles, 1, 'the cycle counts');

      // the cycle: a newborn appears, and you teach it the last line
      var nb = newborn();
      assert.ok(Math.abs(nb.radius - 0.02) < 1e-12, 'the newborn is a Spark');
      assert.strictEqual(nb.frequency, 'violet', 'and it is violet, as you once were');
      assert.ok(teach(nb).message.indexOf('eat a star') >= 0, 'the teaching is the last line');

      console.log('🟢 jellyforge-oasis PASS — the win loops: shrink by choice, keep wisdom, teach a newborn');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeOasis = API;
})(typeof window !== 'undefined' ? window : globalThis);
