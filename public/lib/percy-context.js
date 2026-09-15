/* percy-context.js — Percy's situation awareness (Percy perception upgrade #1, the substrate).
 *
 * Fuses the three organs Percy already has into ONE structured "what's in the room" readout:
 *   • WHO   — players from the world scene-graph (GET /api/world/scene/:slug): names + positions.
 *   • WHAT  — objects by kind + media/dreamballs loaded in.
 *   • VOICE — who is currently speaking + how loud (from the spatial-voice onLevel stream).
 *   • PERF  — fps + the frame's heaviest object (from PerfScope), so insights are honest.
 * From this Percy grounds his insights/wishes in the ACTUAL space instead of canned lines, and can
 * narrate what CHANGED since he last looked (perceiveDelta). Bounded: refreshes on a cadence, never
 * per-frame; one scene fetch per pass.
 *
 *   var pc = PercyContext.mount({ slug:()=>MP.scape(), getPerf:()=>PerfScope.get(), onPerceive:fn });
 *   pc.noteSpeaker(peerId, rms);   // feed from voice.onLevel
 *   pc.perceive().then(situation => …);   // { users, objects:{byKind,total}, media, speakers, perf, summary }
 *   pc.deltaFromLast(situation) -> { joined, left, newKinds, fpsDrop }
 *
 * Pure helpers (situationSummary / perceiveDelta / topSpeakers) are node-testable: `node percy-context.js`.
 */
(function (root) {
  'use strict';

  // ── pure: fold a raw scene graph + speaker map + perf sample into a compact situation object ──
  function buildSituation(graph, speakers, perf) {
    graph = graph || {}; speakers = speakers || {};
    var players = graph.players || [];
    var objects = graph.objects || [];
    var byKind = {};
    for (var i = 0; i < objects.length; i++) { var k = objects[i].kind || 'obj'; byKind[k] = (byKind[k] || 0) + 1; }
    var media = objects.filter(function (o) { return o.kind === 'media'; }).map(function (o) { return o.id; });
    var now = (perf && perf._now) || 0;
    var active = topSpeakers(speakers, now);
    return {
      users: players.map(function (p) { return { id: p.id, name: p.name || 'builder', pos: p.position || null, speaking: active.indexOf(p.id) >= 0 }; }),
      objects: { byKind: byKind, total: objects.length },
      media: media,
      speakers: active,
      perf: perf ? { fps: perf.fps || 0, worst: perf.worst || null } : null,
    };
  }

  // pure: who is speaking right now — rms above a floor and heard within the last window
  function topSpeakers(speakers, now, floor, windowMs) {
    floor = floor == null ? 0.04 : floor; windowMs = windowMs || 1500;
    var out = [];
    for (var id in speakers) { var s = speakers[id]; if (s && s.rms >= floor && (now - s.t) <= windowMs) out.push(id); }
    return out;
  }

  // pure: one human-readable line (what Percy would say he perceives)
  function situationSummary(sit) {
    if (!sit) return 'the space is quiet.';
    var u = sit.users || [], kinds = Object.keys(sit.objects && sit.objects.byKind || {});
    var who = u.length ? (u.length + ' here (' + u.slice(0, 3).map(function (x) { return x.name + (x.speaking ? ' 🔊' : ''); }).join(', ') + (u.length > 3 ? '…' : '') + ')') : 'no one else here';
    var what = (sit.objects && sit.objects.total) ? (sit.objects.total + ' objects — ' + kinds.slice(0, 4).map(function (k) { return sit.objects.byKind[k] + ' ' + k; }).join(', ')) : 'empty scene';
    var perf = sit.perf ? (Math.round(sit.perf.fps) + 'fps' + (sit.perf.worst ? ', heaviest: ' + sit.perf.worst : '')) : '';
    return [who, what, perf].filter(Boolean).join(' · ');
  }

  // pure: what changed between two situations
  function perceiveDelta(prev, next) {
    if (!prev || !next) return { joined: [], left: [], newKinds: [], fpsDrop: 0 };
    var pIds = (prev.users || []).map(function (u) { return u.id; }), nIds = (next.users || []).map(function (u) { return u.id; });
    var nameOf = {}; (next.users || []).concat(prev.users || []).forEach(function (u) { nameOf[u.id] = u.name; });
    var joined = nIds.filter(function (id) { return pIds.indexOf(id) < 0; }).map(function (id) { return nameOf[id]; });
    var left = pIds.filter(function (id) { return nIds.indexOf(id) < 0; }).map(function (id) { return nameOf[id]; });
    var pk = (prev.objects && prev.objects.byKind) || {}, nk = (next.objects && next.objects.byKind) || {};
    var newKinds = Object.keys(nk).filter(function (k) { return (nk[k] || 0) > (pk[k] || 0); });
    var fpsDrop = (prev.perf && next.perf) ? Math.max(0, prev.perf.fps - next.perf.fps) : 0;
    return { joined: joined, left: left, newKinds: newKinds, fpsDrop: Math.round(fpsDrop) };
  }

  if (typeof window === 'undefined') {   // node self-test
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var graph = { players: [{ id: 'a', name: 'Ann', position: { x: 0 } }, { id: 'b', name: 'Bo' }], objects: [{ id: 'o1', kind: 'media' }, { id: 'o2', kind: 'node' }, { id: 'o3', kind: 'node' }] };
    var spk = { a: { rms: 0.2, t: 1000 }, b: { rms: 0.01, t: 1000 } };
    var sit = buildSituation(graph, spk, { _now: 1200, fps: 58, worst: 'tower' });
    A(sit.users.length === 2 && sit.users[0].speaking === true && sit.users[1].speaking === false, 'users + speaking flag');
    A(sit.objects.total === 3 && sit.objects.byKind.node === 2 && sit.media.length === 1, 'object kinds + media');
    A(/Ann 🔊/.test(situationSummary(sit)) && /2 node/.test(situationSummary(sit)) && /58fps/.test(situationSummary(sit)), 'summary line');
    A(topSpeakers(spk, 1200).length === 1, 'topSpeakers floor');
    A(topSpeakers(spk, 5000).length === 0, 'topSpeakers window (stale drops)');
    var prev = buildSituation({ players: [{ id: 'a', name: 'Ann' }], objects: [] }, {}, { fps: 60 });
    var next = buildSituation({ players: [{ id: 'a', name: 'Ann' }, { id: 'c', name: 'Cy' }], objects: [{ id: 'x', kind: 'media' }] }, {}, { fps: 42 });
    var d = perceiveDelta(prev, next);
    A(d.joined.length === 1 && d.joined[0] === 'Cy' && d.left.length === 0, 'delta joined');
    A(d.newKinds.indexOf('media') >= 0 && d.fpsDrop === 18, 'delta new kinds + fps drop');
    console.log(ok ? '🟢 PercyContext core PASS' : '🔴 PercyContext core FAIL');
    module.exports = { buildSituation: buildSituation, situationSummary: situationSummary, perceiveDelta: perceiveDelta, topSpeakers: topSpeakers };
    return;
  }

  // ── browser runtime ──
  function mount(opts) {
    opts = opts || {};
    var slugFn = opts.slug || function () { return 'lobby'; };
    var getPerf = opts.getPerf || function () { return null; };
    var onPerceive = opts.onPerceive || function () {};
    var minGapMs = opts.minGapMs || 4000;   // bounded cadence
    var speakers = {}, last = 0, lastSituation = null;

    function noteSpeaker(id, rms) { if (!id) return; speakers[id] = { rms: rms || 0, t: Date.now() }; }
    function perfSample() {
      try { var s = getPerf(); if (!s) return null; var obs = s.observe ? s.observe() : null; return { _now: Date.now(), fps: s.fps || (obs && obs.fps) || 0, worst: (obs && obs.worst) || (s.worst) || null }; } catch (e) { return null; }
    }
    function perceive() {
      return fetch('/api/world/scene/' + encodeURIComponent(slugFn())).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
        .then(function (j) {
          var graph = (j && j.graph) || { players: [], objects: [] };
          var sit = buildSituation(graph, speakers, perfSample());
          sit.summary = situationSummary(sit);
          sit.delta = perceiveDelta(lastSituation, sit);
          lastSituation = sit;
          try { onPerceive(sit); } catch (e) {}
          return sit;
        });
    }
    function maybePerceive() { var now = Date.now(); if (now - last < minGapMs) return Promise.resolve(lastSituation); last = now; return perceive(); }

    return { perceive: perceive, maybePerceive: maybePerceive, noteSpeaker: noteSpeaker,
      last: function () { return lastSituation; }, summary: function () { return lastSituation ? lastSituation.summary : ''; } };
  }

  var API = { mount: mount, buildSituation: buildSituation, situationSummary: situationSummary, perceiveDelta: perceiveDelta, topSpeakers: topSpeakers };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PercyContext = API;
})(typeof window !== 'undefined' ? window : globalThis);
