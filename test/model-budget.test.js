'use strict';
/* model-budget.test.js — the draw-call estimate, and specifically the correction that
 * stopped it being dangerous.
 *
 * The first version reported "1,336 savable by merging" on xela_v3. Merging FUSES
 * TRANSFORMS, so anything that moves independently cannot be merged — and that ship's 15
 * animations include `cam rot` and `cam animate`. Acting on the flat number would have
 * destroyed a working camera rig in pursuit of a figure this file printed. These tests
 * exist so that correction cannot be undone by accident.
 */
const test = require('node:test');
const assert = require('node:assert');
const { budgetOf } = require('../server/services/model-inspect');

// one primitive per node, material index chosen per node
function model(mats, extra) {
  const nodes = [], meshes = [];
  mats.forEach((material, i) => {
    meshes.push({ primitives: [{ material }] });
    nodes.push({ name: 'n' + i, mesh: i });
  });
  return Object.assign({ nodes, meshes }, extra || {});
}

test('one draw call per primitive, not per mesh', () => {
  const b = budgetOf({
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ material: 0 }, { material: 1 }, { material: 2 }] }],
  });
  assert.strictEqual(b.drawCallsEstimated, 3, 'a 3-primitive mesh costs 3 draw calls');
});

test('primitives sharing a material are counted as mergeable', () => {
  const b = budgetOf(model([0, 0, 0, 0]));
  assert.strictEqual(b.drawCallsEstimated, 4);
  assert.strictEqual(b.savableByMerging, 3, 'four sharing one material merge into one');
  assert.strictEqual(b.ifMergedByMaterial, 1);
});

test('distinct materials cannot be merged — the material-explosion case', () => {
  /* posts.glb on this box: 255 draw calls across 254 distinct materials. Merging is NOT
   * the fix for that model, and reporting a big savable number would be advice that fails. */
  const b = budgetOf(model([0, 1, 2, 3, 4]));
  assert.strictEqual(b.savableByMerging, 0, 'nothing to merge when every material differs');
  assert.strictEqual(b.ifMergedByMaterial, b.drawCallsEstimated);
});

test('ANIMATED nodes are excluded from savable — merging them would break the rig', () => {
  const m = model([0, 0, 0, 0], {
    animations: [{ channels: [{ target: { node: 1, path: 'rotation' } }] }],
  });
  const b = budgetOf(m);
  assert.strictEqual(b.drawCallsEstimated, 4);
  assert.strictEqual(b.mustStaySeparate, 1, 'the animated node keeps its own draw call');
  assert.strictEqual(b.savableByMerging, 2, 'only the three static ones merge, saving two');
});

test('ANCESTORS of an animated node are excluded too', () => {
  /* A parent moves its children, so merging a parent away is just as destructive as
   * merging the animated node itself. Missing this would have understated the damage. */
  const m = model([0, 0, 0], {
    animations: [{ channels: [{ target: { node: 2, path: 'translation' } }] }],
  });
  m.nodes[0].children = [1];
  m.nodes[1].children = [2];
  const b = budgetOf(m);
  assert.strictEqual(b.mustStaySeparate, 3, 'animated node plus both ancestors stay separate');
  assert.strictEqual(b.savableByMerging, 0);
});

test('an ancestor cycle terminates instead of looping forever', () => {
  const m = model([0, 0], { animations: [{ channels: [{ target: { node: 1, path: 'scale' } }] }] });
  m.nodes[0].children = [1];
  m.nodes[1].children = [0];       // malformed, but a file can still contain it
  const b = budgetOf(m);
  assert.ok(b.drawCallsEstimated >= 0, 'must return rather than hang');
});

test('the verdict is stated, and it escalates with cost', () => {
  const light = budgetOf(model(Array.from({ length: 20 }, (_, i) => i)));
  const heavy = budgetOf(model(Array.from({ length: 900 }, (_, i) => i)));
  assert.match(light.verdict, /comfortable/i);
  assert.match(heavy.verdict, /very heavy/i);
});

test('the estimate declares itself an estimate', () => {
  const b = budgetOf(model([0, 0]));
  assert.match(b.basis, /ESTIMATE/i, 'a confident wrong number sends someone optimising the wrong model');
  assert.match(b.basis, /not a frame capture/i);
});

test('ONE transmission material doubles the whole scene', () => {
  /* Measured against three r168's renderer.info, which is ground truth: xela_v3's manifest
   * implies 1,357 draw calls and the GPU issues 2,712 — exactly 2x, from ONE material out of
   * twenty carrying KHR_materials_transmission. three.js renders a separate full-scene pass
   * into a transmission target. No manifest arithmetic can see that; it has to be looked for. */
  const plain = budgetOf(model([0, 0, 0]));
  assert.strictEqual(plain.drawCallsActual, plain.drawCallsEstimated, 'no transmission, one pass');

  const glassy = budgetOf(Object.assign(model([0, 0, 0]), {
    materials: [{ name: 'glass', extensions: { KHR_materials_transmission: { transmissionFactor: 1 } } }],
  }));
  assert.strictEqual(glassy.drawCallsEstimated, 3, 'the manifest still says three');
  assert.strictEqual(glassy.drawCallsActual, 6, 'but the GPU will issue six');
  assert.ok(glassy.transmission.doublesScene);
  assert.deepStrictEqual(glassy.transmission.named, ['glass']);
});

test('the verdict judges the ACTUAL cost, not the manifest', () => {
  // 60 primitives reads "comfortable" alone; with a glass canopy it is 120 and must not.
  const mats = Array.from({ length: 200 }, (_, i) => i % 2);
  const glassy = budgetOf(Object.assign(model(mats), {
    materials: [{ name: 'glass', extensions: { KHR_materials_transmission: {} } }, {}],
  }));
  assert.strictEqual(glassy.drawCallsActual, 400);
  assert.match(glassy.verdict, /heavy/i, 'a doubled scene must be judged on the doubled number');
});
