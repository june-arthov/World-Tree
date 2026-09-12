/* percy-context.js — Percy's CONTEXT AWARENESS (Percy perception upgrade #1, rnd/PERCY-PERCEPTION-UPGRADES.md).
 *
 * Fuses the server scene-graph (GET /api/world/scene/:slug → users + objects + media) with
 * perfscope telemetry (fps + worst offender) into ONE structured situation readout — the
 * substrate every other Percy upgrade (hearing, deltas, grounded insights) reads from.
 * Grounded in the actual space, not canned.
 *
 *   situation(graph, perf) -> { users, objects:{byKind,total}, media, perf:{fps,worst,warnings}, summary }  (pure)
 *   perceive(slug, perfGet?) -> Promise<situation>   (fetch + perf read, bounded cadence by the caller)
 *   readPerf()              -> { fps, offenders, warnings }  (PerfScope.get(), if mounted)
 *
 * `situation` is pure + node-testable: `node public/dreamfield1/percy-context.js`.
 */
(function (root) {
  'use strict';

  function readPerf() {
    var ps = root.PerfScope, inst = ps && ps.get ? ps.get() : null;
    if (!inst) return { fps: 0, offenders: [], warnings: [] };
    return {
      fps: (inst.metrics && inst.metrics.fps) || 0,
      offenders: inst.offenders || [],
      warnings: inst.warnings || [],
    };
  }

  function situation(graph, perf) {
    graph = graph || {};
    perf = perf || {};
    var players = graph.players || [];
    var objects = graph.objects || [];
    var byKind = {}, media = [];
    objects.forEach(function (o) {
      if (!o) return;
      var k = o.kind || 'other';
      byKind[k] = (byKind[k] || 0) + 1;
      if (k === 'media') media.push(o);
    });
    var fps = perf.fps || 0;
    var worst = (perf.offenders && perf.offenders[0]) ? perf.offenders[0].name : null;
    var users = players.map(function (p) {
      return { name: p.name, scene: p.scene || null, consent: p.consent || null };
    });
    var kindCount = Object.keys(byKind).length;
    var summary =
      (players.length ? (players.length + ' here') : 'alone')
      + ' · ' + objects.length + ' object' + (objects.length === 1 ? '' : 's')
      + (kindCount ? ' · ' + kindCount + ' kinds' : '')
      + (media.length ? ' · ' + media.length + ' media' : '')
      + (fps ? ' · ' + Math.round(fps) + ' fps' : '')
      + (worst ? ' · heaviest ' + worst : '');
    return {
      users: users,
      objects: { byKind: byKind, total: objects.length },
      media: media,
      perf: { fps: fps, worst: worst, warnings: perf.warnings || [] },
      summary: summary,
    };
  }

  function perceive(slug, perfGet) {
    var getPerf = perfGet || readPerf;
    if (!slug) return Promise.resolve(situation(null, getPerf()));
    return fetch('/api/world/scene/' + encodeURIComponent(slug))
      .then(function (r) { if (!r.ok) throw new Error('scene ' + r.status); return r.json(); })
      .then(function (j) { return situation(j.graph, getPerf()); })
      .catch(function () { return situation(null, getPerf()); });
  }

  var API = { situation: situation, perceive: perceive, readPerf: readPerf };

  if (typeof document === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var graph = {
      players: [{ id: 'a', name: 'xibu', scene: 'field', consent: 'yes' }],
      objects: [
        { id: '1', kind: 'wish', label: 'x' },
        { id: '2', kind: 'media', label: 'clip' },
        { id: '3', kind: 'media', label: 'pic' },
        { id: '4', kind: 'node', label: 'n' },
      ],
    };
    var perf = { fps: 58, offenders: [{ name: 'jelbean_ship', tris: 500000 }], warnings: [] };
    var s = situation(graph, perf);
    assert.strictEqual(s.users.length, 1);
    assert.strictEqual(s.users[0].name, 'xibu');
    assert.strictEqual(s.objects.byKind.media, 2);
    assert.strictEqual(s.objects.byKind.wish, 1);
    assert.strictEqual(s.objects.total, 4);
    assert.strictEqual(s.media.length, 2);
    assert.strictEqual(s.perf.fps, 58);
    assert.strictEqual(s.perf.worst, 'jelbean_ship');
    assert.ok(s.summary.indexOf('1 here') >= 0, 'summary counts people');
    assert.ok(s.summary.indexOf('4 objects') >= 0, 'summary counts objects');
    assert.ok(s.summary.indexOf('58 fps') >= 0, 'summary carries fps');
    assert.ok(s.summary.indexOf('heaviest jelbean_ship') >= 0, 'summary names the worst offender');
    // empty / unknown graph stays honest — never fabricated
    var e = situation(null, {});
    assert.strictEqual(e.users.length, 0);
    assert.ok(e.summary.indexOf('alone') >= 0, 'empty is "alone", not a lie');
    assert.ok(e.summary.indexOf('0 objects') >= 0, 'empty counts zero');
    console.log('🟢 percy-context PASS — situation folds users/objects/media/perf into one honest read');
  }

  root.PercyContext = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
