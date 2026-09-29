/* jellyforge-whispers.js — the mythos told at each stage (pure, dual-mode).
 *
 * The story is not a menu — it is a whisper that arrives when you grow. Each stage has one line,
 * from the fractured memory that tutors the jelly. The same words the team heard, now spoken to
 * the player at the moment they earn the next name.
 */
(function (root) {
  'use strict';

  var WHISPERS = {
    Spark:       'Little one. You are small now, smaller than a thought. But you eat light, and fear, and hope, and static. Roll through the frequencies. Grow. Or be scattered.',
    Flicker:     'Space is never empty. It hums with threads your eyes cannot see — forgotten prayers, stray emotion, static from dead stars.',
    Drifter:     'Not yet, little forge. You cannot eat the cage. Eat what lives inside it first.',
    Shaper:      'Union is not loss. Union is leverage. Your combined mass multiplies, for a little while.',
    Weaver:      'You grow by what you love. You shrink by what you fear.',
    Vessel:      'You become powerful when you find others who hum your same frequency.',
    Forge:       'The Moon is not rock. She is a fossilized soul — the first being the Weave ever captured, asleep four billion years.',
    Crucible:    'Eat me, little forge. Not to destroy. To remember.',
    'Moon-Kissed': 'Now. Let us untangle Earth.',
    'World-Jelly': 'Come. I will show you how to eat a star.'
  };

  function whisperFor(stage) { return WHISPERS[stage] || ''; }

  // the stages that have a whisper, in order (for a "chapter" index)
  function chapters() { return Object.keys(WHISPERS); }

  var API = { WHISPERS: WHISPERS, whisperFor: whisperFor, chapters: chapters };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      assert.ok(WHISPERS.Spark.indexOf('scattered') >= 0, 'the Spark whisper is the opening line');
      assert.ok(WHISPERS.Shaper.indexOf('leverage') >= 0, 'the Shaper whisper teaches union');
      assert.ok(WHISPERS.Forge.indexOf('fossilized') >= 0, 'the Forge whisper names the Moon');
      assert.strictEqual(WHISPERS['World-Jelly'].indexOf('eat a star') >= 0, true, 'the last whisper closes the loop');
      assert.strictEqual(whisperFor('Nonsense'), '', 'an unknown stage has no whisper');
      assert.strictEqual(chapters().length, 10, 'ten stages, ten whispers');
      assert.strictEqual(chapters()[0], 'Spark', 'the chapters begin at Spark');

      console.log('🟢 jellyforge-whispers PASS — ten stages, ten whispers, the mythos told in order');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeWhispers = API;
})(typeof window !== 'undefined' ? window : globalThis);
