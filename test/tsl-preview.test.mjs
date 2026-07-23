// tsl-preview.test.mjs — unit tests for the TSL node-graph emitter.
// No WebGPU required: we mock the THREE/WGPU namespace and assert on structure.

import { test } from 'node:test';
import assert from 'node:assert';
import { nodesToTSL } from '../public/forge/lib/shader-graph/tsl-preview.js';

let W;
function mockNode(type, value) {
  return {
    _type: type,
    _value: value,
    getNodeType: () => type,
    add: (other) => W.add(W, other),
    sub: (other) => W.sub(W, other),
    mul: (other) => W.mul(W, other),
    div: (other) => W.div(W, other)
  };
}

function opNode(a, b, val) {
  const t = (a && a._type === 'vec3') || (b && b._type === 'vec3') ? 'vec3' : 'float';
  return mockNode(t, val);
}

W = {
  color: (r, g, b) => mockNode('vec3', [r, g, b]),
  float: (v) => mockNode('float', v),
  vec3: (x, y, z) => mockNode('vec3', [x, y, z]),
  add: (a, b) => opNode(a, b, (a._value || 0) + (b._value || 0)),
  sub: (a, b) => opNode(a, b, (a._value || 0) - (b._value || 0)),
  mul: (a, b) => opNode(a, b, (a._value || 0) * (b._value || 0)),
  div: (a, b) => opNode(a, b, (a._value || 0) / (b._value || 1)),
  sin: (a) => mockNode('float', Math.sin(a._value || 0)),
  cos: (a) => mockNode('float', Math.cos(a._value || 0)),
  mix: (a, b, fac) => mockNode('vec3', [a._value, b._value, fac._value]),
  noise: (v) => mockNode('float', 0),
  uv: () => mockNode('vec2', null),
  texture: (tex) => mockNode('vec4', tex)
};

test('empty graph returns null', () => {
  assert.strictEqual(nodesToTSL(W, {}), null);
  assert.strictEqual(nodesToTSL(W, { nodes: [] }), null);
});

test('RGB -> OUTPUT_MATERIAL produces a color node', () => {
  const mat = {
    nodes: [
      { name: 'RGB', type: 'RGB', color: [0.2, 0.4, 0.6] },
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'RGB', from_socket: 'Color', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const compiled = nodesToTSL(W, mat);
  assert.ok(compiled);
  assert.strictEqual(compiled.colorNode.getNodeType(), 'vec3');
  assert.deepStrictEqual(compiled.colorNode._value, [0.2, 0.4, 0.6]);
});

test('VALUE output is promoted from float to vec3', () => {
  const mat = {
    nodes: [
      { name: 'VAL', type: 'VALUE', value: 0.7 },
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'VAL', from_socket: 'Value', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const compiled = nodesToTSL(W, mat);
  assert.ok(compiled);
  assert.strictEqual(compiled.colorNode.getNodeType(), 'vec3');
  // vec3 wrapper is called with the float node three times
  assert.strictEqual(compiled.colorNode.getNodeType(), 'vec3');
  assert.strictEqual(compiled.colorNode._value.length, 3);
  assert.strictEqual(compiled.colorNode._value[0]._value, 0.7);
});

test('MATH ADD resolves two VALUE inputs', () => {
  const mat = {
    nodes: [
      { name: 'A', type: 'VALUE', value: 3 },
      { name: 'B', type: 'VALUE', value: 4 },
      { name: 'MATH', type: 'MATH', operation: 'ADD' },
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'A', from_socket: 'Value', to_node: 'MATH', to_socket: 'Value' },
      { from_node: 'B', from_socket: 'Value', to_node: 'MATH', to_socket: 'Value_001' },
      { from_node: 'MATH', from_socket: 'Value', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const compiled = nodesToTSL(W, mat);
  assert.ok(compiled);
  assert.strictEqual(compiled.colorNode.getNodeType(), 'vec3');
  assert.strictEqual(compiled.colorNode.getNodeType(), 'vec3');
  assert.strictEqual(compiled.colorNode._value.length, 3);
  assert.strictEqual(compiled.colorNode._value[0]._value, 7);
});

test('MIX_RGB blends two colors by Fac', () => {
  const mat = {
    nodes: [
      { name: 'A', type: 'RGB', color: [0, 0, 0] },
      { name: 'B', type: 'RGB', color: [1, 1, 1] },
      { name: 'MIX', type: 'MIX_RGB', blend_type: 'MIX', inputs: { Fac: 0.25 } },
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'A', from_socket: 'Color', to_node: 'MIX', to_socket: 'Color1' },
      { from_node: 'B', from_socket: 'Color', to_node: 'MIX', to_socket: 'Color2' },
      { from_node: 'MIX', from_socket: 'Color', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const compiled = nodesToTSL(W, mat);
  assert.ok(compiled);
  assert.strictEqual(compiled.colorNode.getNodeType(), 'vec3');
});

test('TEX_NOISE produces a float output wrapped to vec3', () => {
  const mat = {
    nodes: [
      { name: 'NOISE', type: 'TEX_NOISE', inputs: { Scale: 2 } },
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'NOISE', from_socket: 'Fac', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const compiled = nodesToTSL(W, mat);
  assert.ok(compiled);
  assert.strictEqual(compiled.colorNode.getNodeType(), 'vec3');
});

test('missing linked node resolves to magenta', () => {
  const mat = {
    nodes: [
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'MISSING', from_socket: 'Color', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const compiled = nodesToTSL(W, mat);
  assert.ok(compiled);
  assert.deepStrictEqual(compiled.colorNode._value, [1, 0, 1]);
});

test('unhandled node type resolves to cyan', () => {
  const mat = {
    nodes: [
      { name: 'WEIRD', type: 'FUTURE_NODE' },
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'WEIRD', from_socket: 'Color', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const compiled = nodesToTSL(W, mat);
  assert.ok(compiled);
  assert.deepStrictEqual(compiled.colorNode._value, [0.2, 0.8, 1]);
});

test('TEX_IMAGE returns placeholder hot-pink when texture is not cached', () => {
  const mat = {
    nodes: [
      { name: 'TEX', type: 'TEX_IMAGE', image: '/assets/diffuse.jpg' },
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'TEX', from_socket: 'Color', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const compiled = nodesToTSL(W, mat);
  assert.ok(compiled);
  assert.deepStrictEqual(compiled.colorNode._value, [1, 0.2, 0.6]);
});

test('TEX_IMAGE uses cached texture when available', () => {
  const mat = {
    nodes: [
      { name: 'TEX', type: 'TEX_IMAGE', image: '/assets/diffuse.jpg' },
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'TEX', from_socket: 'Color', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const fakeTex = { url: '/assets/diffuse.jpg' };
  const compiled = nodesToTSL(W, mat, { '/assets/diffuse.jpg': fakeTex });
  assert.ok(compiled);
  assert.strictEqual(compiled.colorNode.getNodeType(), 'vec4');
  assert.strictEqual(compiled.colorNode._value.url, fakeTex.url);
});

test('NORMAL_MAP connected to BSDF Normal produces a normalNode', () => {
  const mat = {
    nodes: [
      { name: 'NORM', type: 'NORMAL_MAP' },
      { name: 'BSDF', type: 'BSDF_PRINCIPLED' },
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'NORM', from_socket: 'Normal', to_node: 'BSDF', to_socket: 'Normal' },
      { from_node: 'BSDF', from_socket: 'BSDF', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const compiled = nodesToTSL(W, mat);
  assert.ok(compiled);
  assert.ok(compiled.normalNode);
  assert.strictEqual(compiled.normalNode.getNodeType(), 'vec3');
});

test('BUMP connected to BSDF Normal is ignored as normalNode (placeholder)', () => {
  const mat = {
    nodes: [
      { name: 'BUMP', type: 'BUMP' },
      { name: 'BSDF', type: 'BSDF_PRINCIPLED' },
      { name: 'OUT', type: 'OUTPUT_MATERIAL' }
    ],
    connections: [
      { from_node: 'BUMP', from_socket: 'Normal', to_node: 'BSDF', to_socket: 'Normal' },
      { from_node: 'BSDF', from_socket: 'BSDF', to_node: 'OUT', to_socket: 'Surface' }
    ]
  };
  const compiled = nodesToTSL(W, mat);
  assert.ok(compiled);
  assert.strictEqual(compiled.normalNode, undefined);
});
