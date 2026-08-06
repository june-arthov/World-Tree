/* coherence.js — Phase 5 of The Mirror (rnd/MIRROR-PATHWORKING-PLAN.md, bd dashboard_v3-y0vo.6):
 * "diminish entropy" made into an honest, measurable, PRIVATE (self-facing only, never public)
 * score. Two components, not three — deliberately not forcing in a "community" component yet;
 * the cleanest existing signal (ringsGranted) is keyed by a display handle, not the wt1 identity,
 * and bolting on that resolution chain here would be exactly the kind of hand-wavy metric this
 * function is trying to avoid. Pure, deterministic, dual CJS/browser, node-testable — same shape
 * as ranks.js/hypersigil.js.
 *
 *   Coherence.coherenceFor({daysActive28, alliancesActive, alliancesDissolved})
 *     -> { score: 0-100, label: string, breakdown: { consistency, allianceHealth|null } }
 */
(function (root) {
  'use strict';

  var LADDER = [
    { at: 0, label: 'Scattering' },
    { at: 25, label: 'Settling' },
    { at: 50, label: 'Gathering' },
    { at: 75, label: 'Coherent' }
  ];
  function labelFor(score) {
    var l = LADDER[0].label;
    for (var i = 0; i < LADDER.length; i++) if (score >= LADDER[i].at) l = LADDER[i].label;
    return l;
  }

  function coherenceFor(input) {
    input = input || {};
    // consistency: fraction of the last 28 days with at least one Mirror entry — rewards
    // RETURNING to the practice over time, not writing 50 entries in a single sitting.
    var consistency = Math.max(0, Math.min(1, (Number(input.daysActive28) || 0) / 28));
    var active = Math.max(0, Number(input.alliancesActive) || 0);
    var dissolved = Math.max(0, Number(input.alliancesDissolved) || 0);
    var total = active + dissolved;
    // no alliances ever formed -> this component doesn't exist yet, not "zero" (a brand-new
    // user with no alliances shouldn't be penalized as if their relationships all failed).
    var allianceHealth = total > 0 ? (active / total) : null;
    var score = allianceHealth === null ? consistency : (consistency * 0.6 + allianceHealth * 0.4);
    score = Math.round(Math.max(0, Math.min(1, score)) * 100);
    return { score: score, label: labelFor(score), breakdown: { consistency: consistency, allianceHealth: allianceHealth } };
  }

  var API = { coherenceFor: coherenceFor, LADDER: LADDER };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') root.Coherence = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    var zero = coherenceFor({});
    assert.strictEqual(zero.score, 0, 'no activity, no alliances -> 0');
    assert.strictEqual(zero.breakdown.allianceHealth, null, 'no alliances ever -> health is null, not 0');
    assert.strictEqual(zero.label, 'Scattering');

    var fullConsistencyNoAlliances = coherenceFor({ daysActive28: 28 });
    assert.strictEqual(fullConsistencyNoAlliances.score, 100, 'perfect consistency, no alliances yet -> consistency alone, not penalized');

    var halfConsistency = coherenceFor({ daysActive28: 14 });
    assert.strictEqual(halfConsistency.score, 50, '14/28 days -> 50%, no alliance component');

    var mixed = coherenceFor({ daysActive28: 28, alliancesActive: 3, alliancesDissolved: 1 });
    // consistency=1.0*0.6 + (3/4)*0.4 = 0.6+0.3 = 0.9 -> 90
    assert.strictEqual(mixed.score, 90, 'weighted blend once alliances exist');

    var allDissolved = coherenceFor({ daysActive28: 28, alliancesActive: 0, alliancesDissolved: 5 });
    // consistency=1.0*0.6 + 0*0.4 = 0.6 -> 60
    assert.strictEqual(allDissolved.score, 60, 'all alliances dissolved drags the score down, but consistency still counts');

    assert.strictEqual(coherenceFor({ daysActive28: -5 }).score, 0, 'negative/garbage input clamped, never throws or goes negative');
    assert.strictEqual(coherenceFor({ daysActive28: 999 }).score, 100, 'over-range input clamped to 100, never exceeds');

    assert.strictEqual(labelFor(0), 'Scattering');
    assert.strictEqual(labelFor(24), 'Scattering');
    assert.strictEqual(labelFor(25), 'Settling');
    assert.strictEqual(labelFor(74), 'Gathering');
    assert.strictEqual(labelFor(100), 'Coherent');

    console.log('coherence self-test: 12/12 OK');
  }
})(typeof window !== 'undefined' ? window : this);
