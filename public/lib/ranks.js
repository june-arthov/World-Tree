/* ranks.js — the cadet's path: belts of rank + medallions of virtue (plan 48 X4-ranks).
 * Makes the landing promise real ("rise through the ranks of belts and medallions of virtues"):
 * a cadet's completed quests earn a BELT (rank), and finishing every quest in a realm earns that
 * realm's MEDALLION. Pure + deterministic — one shared ladder across the /quests board + the Sifu
 * voice-box. Node-testable: `node ranks.js`.
 *
 *   Ranks.rankFor(doneCount)            -> { index, rank, belt, color, at, next, toNext }
 *   Ranks.medallionsFor(quests, doneIds)-> [{ realm, glyph }]   (realms fully completed)
 */
(function (root) {
  'use strict';

  // 8 quests total → thresholds scale to that. white → yellow → orange → red → black.
  var LADDER = [
    { rank: 'Cadet',    belt: 'white',  at: 0, color: '#e6ebf2' },
    { rank: 'Scout',    belt: 'yellow', at: 1, color: '#ffcf4d' },
    { rank: 'Guardian', belt: 'orange', at: 3, color: '#ff8a34' },
    { rank: 'Captain',  belt: 'red',    at: 5, color: '#c0392b' },
    { rank: 'Sifu',     belt: 'black',  at: 8, color: '#1a1f2b' }
  ];
  var REALM_GLYPH = { cartograph: '🗺', wayfare: '🚂', fellowship: '🤝', forge: '🎨', dreamfield: '🔮', sifu: '🐕', foundation: '🔧' };

  function rankFor(doneCount) {
    doneCount = Math.max(0, Number(doneCount) || 0);
    var idx = 0;
    for (var i = 0; i < LADDER.length; i++) if (doneCount >= LADDER[i].at) idx = i;
    var cur = LADDER[idx];
    var next = LADDER[idx + 1] || null;
    return {
      index: idx, rank: cur.rank, belt: cur.belt, color: cur.color, at: cur.at,
      next: next ? { rank: next.rank, belt: next.belt, at: next.at } : null,
      toNext: next ? Math.max(0, next.at - doneCount) : 0
    };
  }

  // a medallion is earned when EVERY quest of a realm is done
  function medallionsFor(quests, doneIds) {
    quests = Array.isArray(quests) ? quests : [];
    var done = {}; (doneIds || []).forEach(function (id) { done[id] = 1; });
    var total = {}, got = {};
    quests.forEach(function (q) {
      var r = q && q.realm; if (!r) return;
      total[r] = (total[r] || 0) + 1;
      if (done[q.id]) got[r] = (got[r] || 0) + 1;
    });
    var out = [];
    Object.keys(total).forEach(function (r) {
      if (total[r] > 0 && got[r] === total[r]) out.push({ realm: r, glyph: REALM_GLYPH[r] || '🎖' });
    });
    return out;
  }

  var API = { rankFor: rankFor, medallionsFor: medallionsFor, LADDER: LADDER, REALM_GLYPH: REALM_GLYPH };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') root.Ranks = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(rankFor(0).rank, 'Cadet');
    assert.strictEqual(rankFor(0).next.rank, 'Scout');
    assert.strictEqual(rankFor(0).toNext, 1);
    assert.strictEqual(rankFor(1).rank, 'Scout');
    assert.strictEqual(rankFor(2).rank, 'Scout');       // between thresholds
    assert.strictEqual(rankFor(3).rank, 'Guardian');
    assert.strictEqual(rankFor(5).rank, 'Captain');
    assert.strictEqual(rankFor(8).rank, 'Sifu');
    assert.strictEqual(rankFor(8).next, null);           // top of the ladder
    assert.strictEqual(rankFor(99).rank, 'Sifu');
    var QS = [{ id: 'a', realm: 'forge' }, { id: 'b', realm: 'forge' }, { id: 'c', realm: 'sifu' }];
    assert.deepStrictEqual(medallionsFor(QS, ['a', 'b']).map(function (m) { return m.realm; }), ['forge']); // forge complete
    assert.deepStrictEqual(medallionsFor(QS, ['a']), []);                 // forge partial → none
    assert.deepStrictEqual(medallionsFor(QS, ['a', 'b', 'c']).map(function (m) { return m.realm; }), ['forge', 'sifu']);
    assert.strictEqual(medallionsFor(QS, ['a', 'b'])[0].glyph, '🎨');
    console.log('ranks self-test: 13/13 OK');
  }
})(typeof window !== 'undefined' ? window : this);
