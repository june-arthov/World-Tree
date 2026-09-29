/* field-resolve.js — the spatial resolver: a graph node → a field-unit position.
 *
 * The mycelia view + GPS-planting need every node at an x/y/z, but golden-thread graph nodes are
 * logical ids (place anchors, ball hashes, scout IPs, GPS coords). This resolves each id to a
 * field-unit {x,y,z} through the ADDRESS + SCALE contracts:
 *   1. already positional   -> {x,y,z} as-is
 *   2. GPS {lat, lon, altKm} -> gpsToField (field-spatial)            [a planted scape]
 *   3. scout IP (10.x)       -> the mesh's sphere mapping (vm-scouts)  [a Mjolnir VM as a ship]
 *   4. place anchor          -> a known geopose (a ctx.places lookup)  [a named place]
 *
 * Pure + node-testable; the browser binds real gpsToField/meshIpToSphere via root.FieldSpatial /
 * root.__vmScouts when no ctx is passed. Position-less nodes are left as-is (their dangling edges
 * are dropped by myceliaGraph, never drawn as phantom strands).
 */
(function (root) {
  'use strict';

  function resolvePosition(node, ctx) {
    if (!node) return null;
    ctx = ctx || {};
    // 1. already positional
    if (typeof node.x === 'number' && typeof node.y === 'number' && typeof node.z === 'number') {
      return { x: node.x, y: node.y, z: node.z };
    }
    // 2. GPS — a planted scape: lat/lon → the field's Earth frame (y = north pole)
    if (typeof node.lat === 'number' && typeof node.lon === 'number') {
      var f = ctx.gpsToField || (root.FieldSpatial && root.FieldSpatial.gpsToField);
      return f ? f(node.lat, node.lon, node.altKm || 0) : null;
    }
    // 3. scout IP — a Mjolnir VM rendered as a ship (the same sphere mapping the scouts use)
    if (node.ip) {
      var s = ctx.meshIpToSphere || (root.__vmScouts && root.__vmScouts.meshIpToSphere);
      if (s) { var p = s(node.ip); return p ? { x: p.x, y: p.y, z: p.z } : null; }
    }
    // 4. place anchor — a named place's geopose
    if (node.anchor && ctx.places && ctx.places[node.anchor]) return ctx.places[node.anchor];
    return null;
  }

  // resolve every node in a graph (position-less nodes pass through untouched)
  function resolveGraph(graph, ctx) {
    if (!graph) return graph;
    var nodes = (graph.nodes || []).map(function (n) {
      var p = resolvePosition(n, ctx);
      return p ? Object.assign({}, n, p) : n;
    });
    return { nodes: nodes, edges: graph.edges || [] };
  }

  var API = { resolvePosition: resolvePosition, resolveGraph: resolveGraph };
  root.FieldResolve = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    // a stub ctx (the browser binds the real field-spatial / vm-scouts)
    var ctx = {
      gpsToField: function (lat, lon, altKm) { return { x: 100 + (altKm || 0) / 63.71, y: lat, z: lon }; },
      meshIpToSphere: function (ip) { return ip === '10.0.0.7' ? { x: 42, y: 13, z: 0 } : null; },
      places: { 'scape:home': { x: 5, y: 0, z: 5 } }
    };

    // 1. already positional -> as-is
    var d = resolvePosition({ x: 1, y: 2, z: 3 }, ctx);
    assert.ok(d.x === 1 && d.y === 2 && d.z === 3, 'positional node passes through');
    // 2. GPS -> gpsToField
    var g = resolvePosition({ lat: 51.5, lon: -0.13 }, ctx);
    assert.ok(g.x === 100 && g.y === 51.5 && g.z === -0.13, 'a GPS node resolves to the field frame');
    // 3. scout IP -> meshIpToSphere
    var s = resolvePosition({ id: 'vm7', ip: '10.0.0.7' }, ctx);
    assert.ok(s.x === 42 && s.y === 13, 'a scout IP resolves to a ship position');
    // 4. place anchor -> geopose
    var a = resolvePosition({ id: 'home', anchor: 'scape:home' }, ctx);
    assert.ok(a.x === 5 && a.z === 5, 'a place anchor resolves to its geopose');
    // 5. unresolvable -> null
    assert.strictEqual(resolvePosition({ id: 'ghost' }, ctx), null, 'an unresolvable node is null (edge dropped)');
    assert.strictEqual(resolvePosition(null, ctx), null, 'null node is null');

    // resolveGraph: a mixed graph resolves every resolvable node, leaves the rest
    var rg = resolveGraph({ nodes: [{ id: 'a', x: 0, y: 0, z: 0 }, { id: 'b', lat: 0, lon: 0 }, { id: 'c' }], edges: [{ from: 'a', to: 'b', type: 'friend' }] }, ctx);
    assert.ok(rg.nodes[0].x === 0, 'a stays positional');
    assert.ok(typeof rg.nodes[1].x === 'number' && typeof rg.nodes[1].y === 'number', 'b gains a position from GPS');
    assert.strictEqual(rg.nodes[2].x, undefined, 'c is left position-less');

    console.log('🟢 field-resolve PASS — the spatial resolver: GPS / scout-IP / anchor / positional → a field position');
  }
})(typeof window !== 'undefined' ? window : globalThis);
