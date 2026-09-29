/* jellyforge-levels.js — each stage is a level, with a distinct feel (pure, dual-mode).
 *
 * The growth arc is ten LEVELS, not one flat field. As you grow, the field grows richer AND more
 * dangerous: more food, but more thorns, and you swim a little faster. This is what makes the climb
 * feel like progression — every new name is a new world. Pure parameters; the render reads them.
 */
(function (root) {
  'use strict';

  var LEVELS = {
    Spark:        { food: 1.0, hazard: 0.25, speed: 1.0 },
    Flicker:      { food: 1.1, hazard: 0.35, speed: 1.0 },
    Drifter:      { food: 1.2, hazard: 0.5,  speed: 1.05 },
    Shaper:       { food: 1.3, hazard: 0.65, speed: 1.1 },
    Weaver:       { food: 1.4, hazard: 0.8,  speed: 1.15 },
    Vessel:       { food: 1.5, hazard: 1.0,  speed: 1.2 },
    Forge:        { food: 1.6, hazard: 1.25, speed: 1.25 },
    Crucible:     { food: 1.8, hazard: 1.5,  speed: 1.3 },
    'Moon-Kissed':{ food: 2.0, hazard: 1.75, speed: 1.35 },
    'World-Jelly':{ food: 2.5, hazard: 2.0,  speed: 1.4 }
  };

  function levelFor(stage) { return LEVELS[stage] || LEVELS.Spark; }
  function foodDensity(stage) { return levelFor(stage).food; }
  function hazardDensity(stage) { return levelFor(stage).hazard; }
  function speedFactor(stage) { return levelFor(stage).speed; }

  // the field population for a stage: how many wisps + how many are threats
  function field(stage, baseWisps) {
    var l = levelFor(stage);
    var w = Math.round((baseWisps || 60) * l.food);
    var threats = Math.round(w * l.hazard * 0.2);   // ~0.25–0.5 of the field, scaled by hazard
    return { wisps: w, threats: threats };
  }

  var API = { LEVELS: LEVELS, levelFor: levelFor, foodDensity: foodDensity, hazardDensity: hazardDensity, speedFactor: speedFactor, field: field };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // every stage has a level, and the arc escalates — richer AND more dangerous
      var stages = ['Spark', 'Flicker', 'Drifter', 'Shaper', 'Weaver', 'Vessel', 'Forge', 'Crucible', 'Moon-Kissed', 'World-Jelly'];
      for (var i = 0; i < stages.length; i++) assert.ok(LEVELS[stages[i]], stages[i] + ' has a level');
      for (var j = 1; j < stages.length; j++) {
        assert.ok(foodDensity(stages[j]) >= foodDensity(stages[j - 1]), 'food density never falls');
        assert.ok(hazardDensity(stages[j]) >= hazardDensity(stages[j - 1]), 'hazard density never falls');
        assert.ok(speedFactor(stages[j]) >= speedFactor(stages[j - 1]), 'speed never falls');
      }
      assert.strictEqual(levelFor('Nonsense'), LEVELS.Spark, 'an unknown stage is the Spark level');

      // the field grows: a World-Jelly swims through a richer, more dangerous field than a Spark
      var spark = field('Spark');
      var jelly = field('World-Jelly');
      assert.ok(jelly.wisps > spark.wisps, 'more food at World-Jelly');
      assert.ok(jelly.threats > spark.threats, 'more threats at World-Jelly');

      console.log('🟢 jellyforge-levels PASS — ten levels, each richer and more dangerous than the last');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeLevels = API;
})(typeof window !== 'undefined' ? window : globalThis);
