/* field-mycelia.js — the mycelium, pure (P1 of rnd/MYCELIA-VIEW-PHASES.md).
 *
 * The golden-thread graph ({nodes, edges}) holds every relationship — friends, quests, crises,
 * emergencies, doors, portals, SOS calls, avoidance, finances, comms. This module gives those edges
 * a FACE: each is a curved spline STRAND carrying a direction vector, a distance and an angle (the
 * "raytrace cast" readout), coloured + weighted by relationship type. Pure + node-testable — the
 * Three.js renderer (P2) and the raycaster (P3) consume this, not re-derive it.
 *
 *   myceliaGraph(nodes, edges)  -> { strands:[{from,to,type,color,weight,glyph,metrics,points}] }
 *   splinePoints(a, b)           -> the sampled curve between two 3D points
 *   strandMetrics(a, b)          -> { distance, direction, angleFromUp }
 */
(function (root) {
  'use strict';

  // the relationship taxonomy — colour (0x), weight (thickness), glyph (readout label)
  var EDGE_TYPES = {
    friend:    { color: 0x44aaff, weight: 2, glyph: '🤝' },
    quest:     { color: 0xf5a050, weight: 2, glyph: '⚔' },
    crisis:    { color: 0xe5484d, weight: 3, glyph: '⚠' },
    emergency: { color: 0xff2040, weight: 4, glyph: '🆘' },
    door:      { color: 0x00d4ff, weight: 2, glyph: '🚪' },
    portal:    { color: 0xb388ff, weight: 3, glyph: '🌀' },
    sos:       { color: 0xffb020, weight: 4, glyph: '📡' },
    avoidance: { color: 0x667788, weight: 1, glyph: '↔' },
    finance:   { color: 0xffd700, weight: 2, glyph: '💰' },
    comms:     { color: 0x7fd7c0, weight: 2, glyph: '💬' }
  };

  function v3(x, y, z) { return { x: x, y: y, z: z }; }

  // a curved strand between two 3D points: a quadratic bezier bowed up and sideways (a gentle arc),
  // so parallel relationships fan apart instead of stacking into one line. Returns sampled points.
  function splinePoints(a, b, lift, segments) {
    var dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    var d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    lift = lift == null ? 0.2 : lift;
    segments = segments || 12;
    // a horizontal perpendicular (arc bows sideways) + a little upward lift (arc bows up)
    var px = -dz / d, pz = dx / d;
    var mid = v3(
      (a.x + b.x) / 2 + px * d * lift,
      (a.y + b.y) / 2 + d * lift * 0.5,
      (a.z + b.z) / 2 + pz * d * lift
    );
    var pts = [];
    for (var i = 0; i <= segments; i++) {
      var t = i / segments, mt = 1 - t;
      pts.push(v3(
        mt * mt * a.x + 2 * mt * t * mid.x + t * t * b.x,
        mt * mt * a.y + 2 * mt * t * mid.y + t * t * b.y,
        mt * mt * a.z + 2 * mt * t * mid.z + t * t * b.z
      ));
    }
    return pts;
  }

  // the "raytrace cast" readout: direction vector (normalized), distance, angle-from-up (degrees)
  function strandMetrics(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    var d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    var dir = v3(dx / d, dy / d, dz / d);
    var angleFromUp = Math.acos(Math.max(-1, Math.min(1, dy / d))) * 180 / Math.PI;
    return { distance: d, direction: dir, angleFromUp: +angleFromUp.toFixed(2) };
  }

  // fold nodes + edges into strands (each a typed, measured, curved line)
  function myceliaGraph(nodes, edges, opts) {
    opts = opts || {};
    var nodeMap = {};
    (nodes || []).forEach(function (n) { if (n && n.id) nodeMap[n.id] = n; });
    var strands = [];
    (edges || []).forEach(function (e) {
      var a = nodeMap[e.from], b = nodeMap[e.to];
      if (!a || !b) return;   // a dangling edge is dropped, not drawn (no phantom strands)
      var type = EDGE_TYPES[e.type] || EDGE_TYPES.comms;
      strands.push({
        from: e.from, to: e.to, type: e.type || 'comms',
        color: type.color, weight: type.weight, glyph: type.glyph,
        metrics: strandMetrics(a, b),
        points: splinePoints(a, b, opts.lift, opts.segments)
      });
    });
    return { nodes: nodes || [], edges: edges || [], strands: strands };
  }

  // ── the aggregation modes (P4): tributaries / channels / circuits ──
  // tributaries: one node's branches — every edge touching it (its roots reaching out)
  function tributaries(nodeId, edges) {
    return (edges || []).filter(function (e) { return e.from === nodeId || e.to === nodeId; });
  }

  // channels: bundle parallel strands between the same pair into one route (carries count + types)
  function channels(edges) {
    var map = {};
    (edges || []).forEach(function (e) {
      var key = [e.from, e.to].sort().join('|');
      if (!map[key]) map[key] = { from: e.from, to: e.to, types: [], count: 0 };
      map[key].count++;
      if (map[key].types.indexOf(e.type) < 0) map[key].types.push(e.type);
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  // circuits: closed loops — a chain of edges that returns to its start (length >= 3), deduped by node-set
  function circuits(nodes, edges) {
    var adj = {};
    (edges || []).forEach(function (e) { (adj[e.from] = adj[e.from] || []).push(e.to); });
    var loops = [], seen = {};
    function keyOf(path) {
      var uniq = [];
      path.forEach(function (p) { if (uniq.indexOf(p) < 0) uniq.push(p); });
      return uniq.sort().join('>');
    }
    (nodes || []).forEach(function (n) {
      var stack = [[n.id]];
      while (stack.length) {
        var path = stack.pop();
        var last = path[path.length - 1];
        (adj[last] || []).forEach(function (next) {
          if (next === path[0] && path.length >= 3) {
            var k = keyOf(path);
            if (!seen[k]) { seen[k] = true; loops.push(path.concat(next)); }
          } else if (path.indexOf(next) < 0 && path.length < 8) {
            stack.push(path.concat(next));
          }
        });
      }
    });
    return loops;
  }

  var API = { EDGE_TYPES: EDGE_TYPES, splinePoints: splinePoints, strandMetrics: strandMetrics, myceliaGraph: myceliaGraph, tributaries: tributaries, channels: channels, circuits: circuits };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') root.FieldMycelia = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    // strandMetrics: a horizontal bond (y unchanged) reads 90° from up, distance is the true length
    var m = strandMetrics(v3(0, 0, 0), v3(3, 0, 4));
    assert.strictEqual(m.distance, 5, '3-4-5 hypotenuse');
    assert.ok(Math.abs(m.angleFromUp - 90) < 0.001, 'a horizontal bond is 90° from up');
    assert.ok(Math.abs(m.direction.x - 0.6) < 0.001 && Math.abs(m.direction.z - 0.8) < 0.001, 'direction is normalized');
    // straight up = 0°
    assert.strictEqual(strandMetrics(v3(0, 0, 0), v3(0, 10, 0)).angleFromUp, 0, 'straight up is 0°');

    // splinePoints: starts at a, ends at b, and BOWS (midpoint is lifted off the straight line)
    var pts = splinePoints(v3(0, 0, 0), v3(10, 0, 0));
    assert.strictEqual(pts.length, 13, '12 segments = 13 samples');
    assert.ok(Math.abs(pts[0].x) < 1e-9 && Math.abs(pts[12].x - 10) < 1e-9, 'curve touches both ends');
    var mid = pts[6];
    assert.ok(mid.y > 0.1, 'the strand bows upward (a hair, not a straight line)');

    // myceliaGraph: edges fold into typed strands; a dangling edge is dropped; unknown type -> comms
    var g = myceliaGraph(
      [ { id: 'a', x: 0, y: 0, z: 0 }, { id: 'b', x: 5, y: 0, z: 0 }, { id: 'c', x: 0, y: 5, z: 0 } ],
      [ { from: 'a', to: 'b', type: 'friend' }, { from: 'a', to: 'c', type: 'sos' }, { from: 'a', to: 'ghost', type: 'door' } ]
    );
    assert.strictEqual(g.strands.length, 2, 'two valid strands (the dangling edge is dropped)');
    assert.strictEqual(g.strands[0].color, EDGE_TYPES.friend.color, 'friend strand is blue');
    assert.strictEqual(g.strands[1].glyph, '📡', 'sos strand carries its glyph');
    assert.ok(g.strands[0].metrics.distance === 5, 'the strand measures its own distance');

    // the full taxonomy is present (the relationship vocabulary is closed + named)
    assert.strictEqual(Object.keys(EDGE_TYPES).length, 10, 'ten relationship types');

    // P4 — the aggregation modes: tributaries / channels / circuits
    var edges4 = [
      { from: 'a', to: 'b', type: 'friend' }, { from: 'a', to: 'b', type: 'comms' }, { from: 'a', to: 'c', type: 'sos' },
      { from: 'b', to: 'c', type: 'quest' }, { from: 'c', to: 'a', type: 'door' }
    ];
    assert.strictEqual(tributaries('a', edges4).length, 4, 'node a has four tributaries (three out, one in)');
    var ch = channels(edges4);
    assert.ok(ch.some(function (c) { return c.count === 2 && c.types.indexOf('friend') >= 0 && c.types.indexOf('comms') >= 0; }), 'the a↔b pair bundles into one channel');
    var loops = circuits([{ id: 'a' }, { id: 'b' }, { id: 'c' }], edges4);
    assert.ok(loops.length >= 1, 'the triangle is a circuit');
    assert.strictEqual(circuits([{ id: 'a' }, { id: 'b' }], [{ from: 'a', to: 'b', type: 'friend' }]).length, 0, 'a single edge is not a circuit');

    console.log('🟢 field-mycelia PASS — the mycelium: typed spline strands with direction/distance/angle + tributaries/channels/circuits');
  }
})(typeof window !== 'undefined' ? window : globalThis);
