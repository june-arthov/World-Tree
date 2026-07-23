// graph-model.test.mjs — unit tests for the shader-node graph data model.

import { test } from 'node:test';
import assert from 'node:assert';
import {
  NODE_COL, socketNames, uniqueNodeName, defaultLocation,
  createNode, addNode, deleteNode, addConnection, connectionsTo, byName
} from '../public/forge/lib/shader-graph/graph-model.js';

test('socketNames returns defaults for unknown type', () => {
  assert.deepStrictEqual(socketNames('UNKNOWN'), { inputs: ['Color'], outputs: ['Color'] });
});

test('socketNames returns known node sockets', () => {
  assert.deepStrictEqual(socketNames('MATH'), { inputs: ['Value', 'Value_001'], outputs: ['Value'] });
  assert.deepStrictEqual(socketNames('BSDF_PRINCIPLED'), { inputs: ['Base Color', 'Roughness', 'Metallic', 'Normal'], outputs: ['BSDF'] });
});

test('NODE_COL covers texture and shader node types', () => {
  assert.strictEqual(NODE_COL.TEX_IMAGE, '#3fb950');
  assert.strictEqual(NODE_COL.BSDF_PRINCIPLED, '#1f6feb');
});

test('uniqueNodeName increments until unique', () => {
  const nodes = [{ name: 'RGB.1' }];
  assert.strictEqual(uniqueNodeName(nodes, 'RGB'), 'RGB.2');
});

test('defaultLocation averages existing nodes and offsets x', () => {
  const nodes = [{ location: [100, 200] }, { location: [200, 400] }];
  const loc = defaultLocation(nodes);
  assert.strictEqual(loc[0], 190); // (150) + 40
  assert.strictEqual(loc[1], 300);
});

test('createNode sets RGB defaults', () => {
  const n = createNode('RGB', 'MyRGB', [0, 0]);
  assert.strictEqual(n.type, 'RGB');
  assert.deepStrictEqual(n.color, [0.8, 0.8, 0.8]);
});

test('createNode sets TEX_IMAGE image path', () => {
  const n = createNode('TEX_IMAGE', 'Img.1', [10, 20]);
  assert.strictEqual(n.image, '');
  assert.deepStrictEqual(n.location, [10, 20]);
});

test('addNode appends a node to material', () => {
  const m = { nodes: [], connections: [] };
  const r = addNode(m, 'VALUE');
  assert.strictEqual(r.material.nodes.length, 1);
  assert.strictEqual(r.node.type, 'VALUE');
});

test('deleteNode removes node and its connections', () => {
  const m = {
    nodes: [{ name: 'A' }, { name: 'B' }],
    connections: [
      { from_node: 'A', from_socket: 'Color', to_node: 'B', to_socket: 'Color' }
    ]
  };
  const out = deleteNode(m, 'A');
  assert.strictEqual(out.nodes.length, 1);
  assert.strictEqual(out.connections.length, 0);
});

test('addConnection replaces existing connection to same target socket', () => {
  const m = {
    nodes: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
    connections: []
  };
  addConnection(m, 'A', 'Color', 'C', 'Color1');
  addConnection(m, 'B', 'Color', 'C', 'Color1');
  assert.strictEqual(m.connections.length, 1);
  assert.strictEqual(m.connections[0].from_node, 'B');
});

test('connectionsTo filters by target node and socket', () => {
  const conns = [
    { from_node: 'A', from_socket: 'Color', to_node: 'B', to_socket: 'Color' },
    { from_node: 'C', from_socket: 'Value', to_node: 'B', to_socket: 'Fac' }
  ];
  assert.strictEqual(connectionsTo(conns, 'B', 'Fac').length, 1);
});

test('byName builds a name-to-node map', () => {
  const nodes = [{ name: 'A', type: 'RGB' }, { name: 'B', type: 'VALUE' }];
  const map = byName(nodes);
  assert.strictEqual(map.get('A').type, 'RGB');
  assert.strictEqual(map.get('B').type, 'VALUE');
});
