/* percy-deltas.js — Percy's PERCEPTION MEMORY + DELTAS (Percy perception upgrade #4, rnd/PERCY-PERCEPTION-UPGRADES.md).
 *
 * Diffs two successive situation() snapshots (from percy-context.js) so Percy's stream reads
 * "THIS is new / THIS got worse" instead of "here's a frame". The basis for him narrating the
 * space's evolution, and far higher-signal wishes.
 *
 *   diff(prev, next) -> { joined:[], left:[], added:[], removed:[], fpsDelta, summary }   (pure)
 *   Memory.remember(mem, situation) -> mem  (fold a snapshot in, keep the last for diffing)
 *   Memory.changed(mem, situation)  -> diff | null
 *
 * `diff` is pure + node-testable: `node public/dreamfield1/percy-deltas.js`.
 */
(function (root) {
  'use strict';

  function diff(prev, next) {
    prev = prev || {};
    next = next || {};
    var pu = prev.users || [], nu = next.users || [];
    var prevNames = {}, nextNames = {};
    pu.forEach(function (u) { if (u) prevNames[u.name] = 1; });
    nu.forEach(function (u) { if (u) nextNames[u.name] = 1; });
    var joined = nu.filter(function (u) { return u && !prevNames[u.name]; }).map(function (u) { return u.name; });
    var left = pu.filter(function (u) { return u && !nextNames[u.name]; }).map(function (u) { return u.name; });

    var pk = (prev.objects && prev.objects.byKind) || {}, nk = (next.objects && next.objects.byKind) || {};
    var kinds = Object.keys(Object.assign({}, pk, nk));
    var added = [], removed = [];
    kinds.forEach(function (k) {
      var d = (nk[k] || 0) - (pk[k] || 0);
      if (d > 0) added.push(k + ' +' + d);
      else if (d < 0) removed.push(k + ' ' + d);
    });

    var pf = (prev.perf && prev.perf.fps) || 0, nf = (next.perf && next.perf.fps) || 0;
    var fpsDelta = Math.round(nf - pf);

    var parts = [];
    if (joined.length) parts.push(joined.length === 1 ? (joined[0] + ' joined') : (joined.length + ' joined'));
    if (left.length) parts.push(left.length === 1 ? (left[0] + ' left') : (left.length + ' left'));
    if (added.length) parts.push('added ' + added.join(', '));
    if (removed.length) parts.push('removed ' + removed.join(', '));
    if (fpsDelta) parts.push('fps ' + (fpsDelta > 0 ? '+' : '') + fpsDelta);

    return {
      joined: joined, left: left, added: added, removed: removed, fpsDelta: fpsDelta,
      changed: parts.length > 0,
      summary: parts.length ? ('Δ ' + parts.join(' · ')) : 'Δ nothing changed',
    };
  }

  // a tiny remember/mark so the caller holds the last snapshot and gets the delta in one call
  function remember(mem, situation) {
    mem = mem || { last: null };
    var d = mem.last ? diff(mem.last, situation) : null;
    mem.last = situation;
    return d;
  }

  var API = { diff: diff, remember: remember };

  if (typeof document === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var a = {
      users: [{ name: 'xibu' }, { name: 'kimi' }],
      objects: { byKind: { wish: 2, media: 1 }, total: 3 },
      perf: { fps: 60 },
    };
    var b = {
      users: [{ name: 'xibu' }, { name: 'percy' }],
      objects: { byKind: { wish: 2, media: 3, node: 1 }, total: 6 },
      perf: { fps: 45 },
    };
    var d = diff(a, b);
    assert.deepStrictEqual(d.joined, ['percy'], 'percy joined');
    assert.deepStrictEqual(d.left, ['kimi'], 'kimi left');
    assert.ok(d.added.indexOf('media +2') >= 0, 'media added');
    assert.ok(d.added.indexOf('node +1') >= 0, 'node added');
    assert.ok(d.removed.indexOf('wish 0') < 0, 'no change on wish');
    assert.strictEqual(d.fpsDelta, -15, 'fps regression');
    assert.ok(d.changed, 'changed');
    assert.ok(d.summary.indexOf('percy joined') >= 0, 'summary names the join');
    assert.ok(d.summary.indexOf('fps -15') >= 0, 'summary names the regression');
    var same = diff(a, a);
    assert.strictEqual(same.changed, false, 'no false positives');
    assert.strictEqual(same.summary, 'Δ nothing changed');
    console.log('🟢 percy-deltas PASS — joins/leaves/adds/removes/fps-regression, one honest line');
  }

  root.PercyDeltas = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
