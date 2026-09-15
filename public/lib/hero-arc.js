/* hero-arc.js — 🦸 the superhero arc (the "helps users become superheroes" culmination).
 *
 * A PURE mapping over the card's SIX SCORES + the sovereign CHART: where am I on the hero journey,
 * and what's my next threshold? WHO is the chart (fixed, from the key); the scores are what you
 * BECOME (growing, from the ledgers). This turns those into a coherent PROGRESSION — a stage, a
 * level, and a named next step — so the buddy bot can guide the traveler up the arc.
 *
 *   heroStage(total)            -> the stage name (Seeker..Sovereign)
 *   nextThreshold(scores)       -> { virtue, key, score, action }   (the lowest = the ground to grow)
 *   heroProfile(chart, scores)  -> { archetype, stage, level, total, lead, next, line }
 *
 * Lives in lib so BOTH the server (card.js requires it, like chart.js) and the browser
 * can use it. Public-facing: it maps only the outward scores + chart — never the private Mirror's
 * coherence (that stays behind the owner-gated read, the same privacy boundary as everything else).
 */
(function (root) {
  'use strict';

  // the six virtues — one per score, each with its growth action (the "how do I level up" answer)
  var VIRTUES = {
    trust:    { name: 'Trust',    action: 'speak words that verify (send a verified message or sign a leaf)' },
    cohesion: { name: 'Cohesion', action: 'build with another (share a quest, serve a delegation, grant a ring)' },
    will:     { name: 'Will',     action: 'finish what you began (walk a quest, grant a wish)' },
    wisdom:   { name: 'Wisdom',   action: 'learn and remember (cast a skill, write in your journal)' },
    craft:    { name: 'Craft',    action: 'make a thing that lasts (seal a dreamball)' },
    reach:    { name: 'Reach',    action: 'speak and command (send a message, own a delegation)' }
  };

  // five stages over the 0–60 total (six scores × 0–10)
  var STAGES = [
    { name: 'Seeker',    min: 0,  max: 9  },
    { name: 'Wayfarer',  min: 10, max: 24 },
    { name: 'Guardian',  min: 25, max: 39 },
    { name: 'Sage',      min: 40, max: 54 },
    { name: 'Sovereign', min: 55, max: 60 }
  ];

  function heroStage(total) {
    total = Math.max(0, Math.min(60, Math.round(total || 0)));
    for (var i = 0; i < STAGES.length; i++) if (total <= STAGES[i].max) return STAGES[i].name;
    return 'Sovereign';
  }

  // the lowest score is the ground still to grow (ties resolve to the first virtue — an honest
  // "all of it is ground" when fresh, not a guessed priority)
  function nextThreshold(scores) {
    scores = scores || {};
    var keys = Object.keys(VIRTUES);
    var low = keys[0];
    keys.forEach(function (k) { if ((scores[k] || 0) < (scores[low] || 0)) low = k; });
    return { virtue: VIRTUES[low].name, key: low, score: scores[low] || 0, action: VIRTUES[low].action };
  }

  function heroProfile(chart, scores) {
    scores = scores || {};
    var keys = Object.keys(VIRTUES);
    var total = 0, lead = keys[0];
    keys.forEach(function (k) { total += (scores[k] || 0); if ((scores[k] || 0) > (scores[lead] || 0)) lead = k; });
    var next = nextThreshold(scores);
    var archetype = (chart && chart.arcana) || null;
    return {
      archetype: archetype,
      stage: heroStage(total),
      level: Math.round(total),
      lead: VIRTUES[lead].name,
      next: next,
      line: (archetype ? archetype + ' ' : '') + heroStage(total) + ' · level ' + Math.round(total) + ' · ' +
        VIRTUES[lead].name + ' leads; grow ' + next.virtue + ' — ' + next.action
    };
  }

  var API = { VIRTUES: VIRTUES, STAGES: STAGES, heroStage: heroStage, nextThreshold: nextThreshold, heroProfile: heroProfile };
  root.HeroArc = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    assert.strictEqual(heroStage(0), 'Seeker', 'fresh = Seeker');
    assert.strictEqual(heroStage(9), 'Seeker', '9 = still Seeker');
    assert.strictEqual(heroStage(10), 'Wayfarer', '10 = Wayfarer');
    assert.strictEqual(heroStage(25), 'Guardian', '25 = Guardian');
    assert.strictEqual(heroStage(55), 'Sovereign', '55 = Sovereign');
    assert.strictEqual(heroStage(60), 'Sovereign', 'caps at Sovereign');
    assert.strictEqual(heroStage(999), 'Sovereign', 'overshoot clamps');

    // the lowest score is the named next threshold
    var t = nextThreshold({ trust: 5, cohesion: 2, will: 7, wisdom: 3, craft: 4, reach: 6 });
    assert.strictEqual(t.key, 'cohesion', 'cohesion (2) is the ground to grow');
    assert.strictEqual(t.score, 2, 'carries its score');
    assert.ok(t.action.length > 0, 'carries a growth action');
    // fresh zeros -> the first virtue is named (honest, not guessed)
    assert.strictEqual(nextThreshold({}).key, 'trust', 'fresh zeros name trust first');

    // the full profile braids chart + scores into a stage + level + line
    var p = heroProfile({ arcana: 'The Threshold' }, { trust: 5, cohesion: 2, will: 7, wisdom: 3, craft: 4, reach: 6 });
    assert.strictEqual(p.archetype, 'The Threshold');
    assert.strictEqual(p.level, 27, 'total = 5+2+7+3+4+6 = 27');
    assert.strictEqual(p.stage, 'Guardian', '27 = Guardian');
    assert.strictEqual(p.lead, 'Will', 'will (7) leads');
    assert.ok(p.line.indexOf('Guardian') >= 0 && p.line.indexOf('level 27') >= 0, 'the line narrates the arc');

    console.log('🟢 hero-arc PASS — the superhero arc: stage + level + a named next threshold over the six scores');
  }
})(typeof window !== 'undefined' ? window : globalThis);
