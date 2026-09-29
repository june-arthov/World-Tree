/* jellyforge-wisdom.js — intelligence unlocks perception, and transmutation (pure, dual-mode).
 *
 * The original brief: "becoming super smart and intelligent over time." Here that is mechanical.
 * INTELLIGENCE → PERCEPTION: as you learn, you can SEE more of the field (silver at 10, azure at 25,
 * white at 50, everything at 100 — before that, those frequencies are invisible to you). And
 * TRANSMUTATION: with enough mass, you can touch a black thorn and turn trauma into hope — the
 * story's alchemical core, "transmute the Weave, do not destroy it."
 */
(function (root) {
  'use strict';

  var PERCEPTION = [
    { intel: 0,   label: 'baby',    sees: { gold: 1, gray: 1, black: 1 } },
    { intel: 10,  label: 'curious', sees: { silver: 1 } },
    { intel: 25,  label: 'aware',   sees: { azure: 1 } },
    { intel: 50,  label: 'wise',    sees: { white: 1 } },
    { intel: 100, label: 'elder',   sees: { all: 1 } }
  ];

  function perceptionLevel(intelligence) {
    var lvl = PERCEPTION[0];
    for (var i = 0; i < PERCEPTION.length; i++) if ((+intelligence || 0) >= PERCEPTION[i].intel) lvl = PERCEPTION[i];
    return lvl;
  }

  function canSee(intelligence, frequency) {
    var lvl = perceptionLevel(intelligence);
    if (lvl.sees.all) return true;
    return !!lvl.sees[frequency];
  }

  // transmutation: with 3× the thorn's mass, convert trauma → hope
  function canTransmute(jelly, thorn) {
    return !!thorn && thorn.frequency === 'black' && (jelly.mass || 0) >= (thorn.mass || 0) * 3;
  }

  function transmute(jelly, thorn) {
    if (!canTransmute(jelly, thorn)) return { error: 'not-ready' };
    var cost = (thorn.mass || 0) * 3;
    jelly.mass -= cost;
    jelly.intelligence += 2;   // transmuting is wisdom
    return { converted: thorn.frequency, cost: cost, gained: thorn.mass, message: 'you transmuted the thorn — trauma became hope' };
  }

  var API = { PERCEPTION: PERCEPTION, perceptionLevel: perceptionLevel, canSee: canSee, canTransmute: canTransmute, transmute: transmute };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // intelligence → perception: each threshold reveals a new frequency
      assert.strictEqual(perceptionLevel(0).label, 'baby');
      assert.strictEqual(perceptionLevel(10).label, 'curious');
      assert.strictEqual(perceptionLevel(25).label, 'aware');
      assert.strictEqual(perceptionLevel(50).label, 'wise');
      assert.strictEqual(perceptionLevel(100).label, 'elder');
      assert.strictEqual(canSee(0, 'gold'), true, 'a baby sees gold');
      assert.strictEqual(canSee(0, 'silver'), false, 'but not silver');
      assert.strictEqual(canSee(50, 'white'), true, 'a wise jelly sees white (dreams)');
      assert.strictEqual(canSee(100, 'anything'), true, 'an elder sees everything');

      // transmutation: needs 3× the thorn's mass, converts trauma to hope, grows wisdom
      var jelly = { mass: 100, intelligence: 10 };
      var smallThorn = { frequency: 'black', mass: 20 };
      var bigThorn = { frequency: 'black', mass: 50 };
      assert.strictEqual(canTransmute(jelly, bigThorn), false, 'too little mass to transmute');
      assert.strictEqual(canTransmute(jelly, smallThorn), true, '3× mass can transmute');
      var r = transmute(jelly, smallThorn);
      assert.strictEqual(r.converted, 'black', 'the thorn is converted');
      assert.strictEqual(jelly.mass, 40, 'it costs 3× the thorn (100 − 60)');
      assert.strictEqual(jelly.intelligence, 12, 'and transmuting is wisdom (+2)');
      assert.strictEqual(transmute({ mass: 1 }, smallThorn).error, 'not-ready', 'an unprepared jelly cannot transmute');

      console.log('🟢 jellyforge-wisdom PASS — intelligence unlocks perception, transmutation turns trauma to hope');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeWisdom = API;
})(typeof window !== 'undefined' ? window : globalThis);
