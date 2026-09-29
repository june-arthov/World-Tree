'use strict';
/* place-graph.js — P7 (DREAMFORGE-LAYERS-X10): the placement node-graph.
 *
 * A ball placed in the field carries a dfa:1 address (anchor + pose). This folds the inventory's
 * PLANTED balls into a node-graph — nodes = places (anchors) + balls, edges = "this ball is planted
 * at this place" — in the SAME { nodes, edges } shape as /api/doors/graph (relations) and
 * /api/foldergraph (containment). So it is a VIEW over the address layer, reusing the established
 * graph convention, not a third graph system.
 *
 * The node id convention is the door-graph's: 'place:<anchor>' and 'ball:<name>'. A ball with no
 * address (an unplanted composition) is simply not in the placement graph — it has no WHERE yet.
 *
 * Pure + node-testable: node server/services/place-graph.js
 */

// the anchor a ball is planted at (its WHERE), or null when unplanted
function anchorOf(ball) {
  const a = ball && ball.layers && ball.layers.address;
  return a && a.anchor ? String(a.anchor) : null;
}

// fold planted balls into a { nodes, edges } placement graph
function placeGraph(balls) {
  const nodes = new Map();
  const edges = [];
  const place = (anchor) => {
    const id = 'place:' + anchor;
    if (!nodes.has(id)) nodes.set(id, { id, kind: 'place', label: anchor });
    return id;
  };
  (balls || []).forEach(function (b, i) {
    const anchor = anchorOf(b);
    if (!anchor) return;                      // unplanted — no WHERE, not in the placement graph
    const name = (b && b.name) || ('ball-' + i);
    const id = 'ball:' + name;
    if (!nodes.has(id)) nodes.set(id, { id, kind: 'ball', label: name, anchor });
    edges.push({ from: id, to: place(anchor), type: 'planted-at' });
  });
  return { nodes: [...nodes.values()], edges };
}

// how many planted balls sit at each place (the placement density)
function placeRoll(balls) {
  const roll = {};
  (balls || []).forEach(function (b) {
    const a = anchorOf(b);
    if (!a) return;
    roll[a] = (roll[a] || 0) + 1;
  });
  return roll;
}

module.exports = { placeGraph, placeRoll, anchorOf };

// ── self-test: node server/services/place-graph.js ──
if (require.main === module) {
  const assert = require('assert');

  const planted = (name, anchor) => ({ name, layers: { address: { dfa: 1, anchor, pose: { position: { x: 0, y: 0, z: 0 } } } } });
  const unplanted = { name: 'loose-composition', layers: {} };

  // anchorOf reads the WHERE, or null when unplanted
  assert.strictEqual(anchorOf(planted('a', 'scape:world-tree')), 'scape:world-tree', 'anchor read');
  assert.strictEqual(anchorOf(unplanted), null, 'unplanted -> null');

  // two balls at one place + one at another -> three nodes (2 places + 3 balls), three edges
  const g = placeGraph([
    planted('jelly', 'scape:world-tree'),
    planted('honeypot', 'scape:world-tree'),
    planted('xela', 'scape:l5'),
    unplanted
  ]);
  const placeNodes = g.nodes.filter((n) => n.kind === 'place');
  const ballNodes = g.nodes.filter((n) => n.kind === 'ball');
  assert.strictEqual(placeNodes.length, 2, 'two places');
  assert.strictEqual(ballNodes.length, 3, 'three planted balls (the unplanted one is absent)');
  assert.strictEqual(g.edges.length, 3, 'three planted-at edges');
  assert.strictEqual(g.edges.filter((e) => e.to === 'place:scape:world-tree').length, 2, 'two balls at the world-tree');

  // the roll: place -> count
  const roll = placeRoll([planted('a', 'scape:world-tree'), planted('b', 'scape:world-tree'), planted('c', 'scape:l5')]);
  assert.strictEqual(roll['scape:world-tree'], 2, 'two at the world-tree');
  assert.strictEqual(roll['scape:l5'], 1, 'one at L5');
  assert.deepStrictEqual(placeRoll([unplanted]), {}, 'unplanted -> empty roll');

  console.log('🟢 place-graph PASS — the placement node-graph: planted balls fold into {nodes, edges} over the address layer');
}
