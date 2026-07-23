// scene-manifest.test.mjs — validate the Forge sidecar schema, especially shader graphs.

import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import check from '../server/lib/schema-check.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/scene_manifest_v1.schema.json'), 'utf8'));

function baseManifest() {
  return {
    version: '1.0',
    scene: { name: 'test', author: 'tester' },
    materials: []
  };
}

test('schema accepts a minimal valid manifest', () => {
  const r = check(schema, baseManifest());
  assert.strictEqual(r.valid, true, r.errors.map(e => e.message).join('; '));
});

test('schema accepts a shader graph with known node types', () => {
  const manifest = baseManifest();
  manifest.shader_graphs = [{
    name: 'TestGraph',
    nodes: [
      { name: 'RGB', type: 'RGB', location: [100, 200], color: [0.2, 0.4, 0.6] },
      { name: 'OUT', type: 'OUTPUT_MATERIAL', location: [300, 200] }
    ],
    connections: [
      { from_node: 'RGB', from_socket: 'Color', to_node: 'OUT', to_socket: 'Surface' }
    ]
  }];
  const r = check(schema, manifest);
  assert.strictEqual(r.valid, true, r.errors.map(e => `${e.path}: ${e.message}`).join('; '));
});

test('schema rejects a shader node with unknown type', () => {
  const manifest = baseManifest();
  manifest.shader_graphs = [{
    name: 'BadGraph',
    nodes: [
      { name: 'RGB', type: 'RGB_NOPE', location: [0, 0] }
    ],
    connections: []
  }];
  const r = check(schema, manifest);
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some(e => e.path.includes('type') && e.message.includes('expected one of')));
});

test('schema rejects a shader node missing required name', () => {
  const manifest = baseManifest();
  manifest.shader_graphs = [{
    name: 'BadGraph',
    nodes: [
      { type: 'RGB', location: [0, 0] }
    ],
    connections: []
  }];
  const r = check(schema, manifest);
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some(e => e.message.includes('name') && e.message.includes('missing required')));
});

test('schema rejects a shader connection missing to_socket', () => {
  const manifest = baseManifest();
  manifest.shader_graphs = [{
    name: 'BadGraph',
    nodes: [
      { name: 'RGB', type: 'RGB', location: [0, 0] },
      { name: 'OUT', type: 'OUTPUT_MATERIAL', location: [0, 0] }
    ],
    connections: [
      { from_node: 'RGB', from_socket: 'Color', to_node: 'OUT' }
    ]
  }];
  const r = check(schema, manifest);
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some(e => e.message.includes('to_socket') && e.message.includes('missing required')));
});

test('schema rejects extra properties on a shader node', () => {
  const manifest = baseManifest();
  manifest.shader_graphs = [{
    name: 'BadGraph',
    nodes: [
      { name: 'RGB', type: 'RGB', location: [0, 0], extra_field: 'nope' }
    ],
    connections: []
  }];
  const r = check(schema, manifest);
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some(e => e.message.includes('additional property not allowed')));
});

test('schema accepts a scene classification (scene | scape | ship)', () => {
  for (const cls of ['scene', 'scape', 'ship']) {
    const manifest = baseManifest();
    manifest.scene.classification = cls;
    const r = check(schema, manifest);
    assert.strictEqual(r.valid, true, cls + ': ' + r.errors.map(e => e.message).join('; '));
  }
});

test('schema rejects an unknown scene classification', () => {
  const manifest = baseManifest();
  manifest.scene.classification = 'yacht';
  const r = check(schema, manifest);
  assert.strictEqual(r.valid, false);
  assert.ok(r.errors.some(e => e.path.includes('classification') && e.message.includes('expected one of')));
});
