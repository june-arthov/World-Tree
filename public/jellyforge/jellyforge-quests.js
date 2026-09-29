/* jellyforge-quests.js — the objectives, told plainly (pure, dual-mode).
 *
 * A child needs a next thing to do, not a stat screen. Six quests, in order, each a sentence —
 * grow, join, grow more, the Weave notices, the Weave wakes, eat the Moon. `currentQuest` is the
 * one unfinished objective; the HUD shows it as the single line of "what now".
 */
(function (root) {
  'use strict';

  var QUESTS = [
    { id: 'reach-flicker', text: 'Grow to a Flicker — eat the golden ⭐', done: function (j) { return j.radius >= 0.1; } },
    { id: 'first-union',   text: 'Join a friend — swim to the green ally and press E', done: function (j) { return j.unionCount >= 1; } },
    { id: 'reach-drifter', text: 'Grow to a Drifter — keep eating', done: function (j) { return j.radius >= 0.5; } },
    { id: 'reach-shaper',  text: 'Grow to a Shaper — the Weave will notice you', done: function (j) { return j.radius >= 2; } },
    { id: 'reach-vessel',  text: 'Grow to a Vessel — the Weave wakes', done: function (j) { return j.radius >= 50; } },
    { id: 'eat-moon',      text: 'Grow to a World-Jelly and eat the Moon 🌕', done: function (j) { return j.radius >= 100000; } }
  ];

  // the one unfinished objective (or null when all done)
  function currentQuest(jelly) {
    for (var i = 0; i < QUESTS.length; i++) if (!QUESTS[i].done(jelly)) return QUESTS[i];
    return null;
  }

  function doneCount(jelly) {
    var n = 0;
    for (var i = 0; i < QUESTS.length; i++) if (QUESTS[i].done(jelly)) n++;
    return n;
  }

  var API = { QUESTS: QUESTS, currentQuest: currentQuest, doneCount: doneCount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      var spark = { radius: 0.02, unionCount: 0 };
      assert.strictEqual(currentQuest(spark).id, 'reach-flicker', 'a Spark is told to grow first');
      assert.strictEqual(doneCount(spark), 0, 'a Spark has done nothing');

      var flicker = { radius: 0.2, unionCount: 0 };
      assert.strictEqual(currentQuest(flicker).id, 'first-union', 'a Flicker is told to join a friend');

      var joined = { radius: 0.2, unionCount: 1 };
      assert.strictEqual(currentQuest(joined).id, 'reach-drifter', 'after union, grow to a Drifter');

      var worldJelly = { radius: 100000, unionCount: 5 };
      assert.strictEqual(currentQuest(worldJelly), null, 'a World-Jelly has no quest left');
      assert.strictEqual(doneCount(worldJelly), QUESTS.length, 'and has done them all');

      console.log('🟢 jellyforge-quests PASS — six objectives, in order, one plain sentence each');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeQuests = API;
})(typeof window !== 'undefined' ? window : globalThis);
