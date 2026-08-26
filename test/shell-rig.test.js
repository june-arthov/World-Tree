'use strict';
/* shell-rig.test.js — every case here is a bug that actually shipped, or a wrong answer
 * this module was one line away from giving. The point is not coverage; it is that the
 * specific mistakes cannot come back quietly.
 *
 * Synthetic glTF is used deliberately: the real ships are 17MB and 35MB, and a test that
 * depends on files in game-workspace/ breaks the moment someone tidies the pool.
 */
const test = require('node:test');
const assert = require('node:assert');
const { rig } = require('../server/services/shell-rig');

// a minimal glTF where each node owns a 1-unit cube placed by its accessor bounds
function model(nodes, extra) {
  const meshes = [], accessors = [];
  const built = nodes.map((n) => {
    if (!n.at) return { name: n.name };
    accessors.push({ min: [n.at[0] - 0.5, n.at[1] - 0.5, n.at[2] - 0.5],
      max: [n.at[0] + 0.5, n.at[1] + 0.5, n.at[2] + 0.5], count: 3 });
    meshes.push({ primitives: [{ attributes: { POSITION: accessors.length - 1 } }] });
    return { name: n.name, mesh: meshes.length - 1 };
  });
  return Object.assign({ nodes: built, meshes, accessors }, extra || {});
}

test('parts are located by mesh bounds, not node origin', () => {
  /* THE BUG: Blender APPLIES transforms on export, so node translations are identity and
   * the real position lives in the vertex data. Reading the node origin returned [0,0,0]
   * for every part of the jellybean and a facing that pointed straight up. */
  const r = rig(model([{ name: 'SEAT', at: [0, 2, 0] }]));
  assert.ok(r.rigged, 'a SEAT node should rig the shell');
  assert.deepStrictEqual(r.seat, [0, 2, 0], 'seat must come from mesh bounds, not the identity node transform');
  assert.notDeepStrictEqual(r.seat, [0, 0, 0]);
});

test('facing is inferred from face-minus-thrust, pointing away from the engines', () => {
  const r = rig(model([
    { name: 'SEAT', at: [0, 0, 0] },
    { name: 'BACKBOOSTER', at: [0, 0, -10] },
    { name: 'tophead', at: [0, 0, 10] },
  ]));
  assert.ok(r.facing, 'facing should be inferable when both ends exist');
  assert.ok(r.facing[2] > 0.9, 'forward should point from thrust toward face (+Z here)');
  assert.match(r.facingFrom || '', /inferred/i, 'an inference must say it is one');
});

test('facing is NULL rather than a default when it cannot be inferred', () => {
  /* A confident default (+Z) flies ships backwards and nobody notices until someone is
   * inside. Absent must stay absent. */
  const r = rig(model([{ name: 'SEAT', at: [0, 0, 0] }]));
  assert.strictEqual(r.facing, null, 'no thrust/face pair means no facing, not a guess');
});

test('a shell with no seat is not rigged, and no seat is invented', () => {
  const r = rig(model([{ name: 'hull_plate', at: [0, 0, 0] }]));
  assert.strictEqual(r.rigged, false);
  assert.strictEqual(r.seat, null, 'a guessed seat puts the pilot inside the hull');
});

test('a camera rig counts as a rig even with zero mount points', () => {
  /* THE BUG MASTER CAUGHT: xela_v3 reported "0 of 7, NOT INHABITABLE" while carrying
   * `cam rot`, `cam animate` and 15 animations. It is heavily rigged — for being SHOWN
   * rather than sat in. Absence of one kind is not absence of rig. */
  const r = rig(model([{ name: 'cam rot' }, { name: 'skysphere', at: [0, 0, 0] }], {
    animations: [{ name: 'camAction', channels: [{ target: { node: 0, path: 'rotation' } }] }],
  }));
  assert.strictEqual(r.rigged, false, 'still not pilotable — there is no seat');
  assert.ok(r.rigKinds.includes('camera/animation'), 'but it IS rigged, for something else');
  assert.ok(r.cameraRig.hasAnimatedCamera, 'an animated camera node is a camera MOVE');
});

test('the three rig kinds are reported independently', () => {
  const r = rig(model([{ name: 'SEAT', at: [0, 0, 0] }]));
  assert.ok(r.rigKinds.includes('mount-points'));
  assert.strictEqual(r.armature.joints, 0, 'no skins means no joints — reported, not implied');
  assert.ok(!r.rigKinds.includes('armature'), 'zero joints must not claim an armature');
});

test('vocabulary matches on word boundaries, not substrings', () => {
  /* "backwings" must not match as a seat; "SEAT.001" (Blender duplicate suffix) must. */
  const r = rig(model([{ name: 'SEAT.001', at: [0, 1, 0] }, { name: 'backwings_L', at: [1, 0, 0] }]));
  assert.ok(r.rigged, 'SEAT.001 is a seat');
  assert.deepStrictEqual(r.seat, [0, 1, 0], 'backwings must not be averaged into the seat');
});

test('underscore-separated names match (inner_SCREENFACE is a canopy)', () => {
  /* THE BUG (2026-08-26, minishipz2): \b does not treat _ as a word boundary, so "inner_SCREENFACE"
   * silently failed to match /screenface/ while "inner SCREENFACE" (space) matched. Master's Blender
   * names use BOTH separators across uploads. classify() must normalize _ -> space first. */
  const r = rig(model([{ name: 'inner_SCREENFACE', at: [0, 0, 0] }]));
  assert.ok(r.roles.canopy && r.roles.canopy.includes('inner_SCREENFACE'),
    'an underscore-separated SCREENFACE must resolve as a canopy');
});

test('scale is offered as a hint and never as a measurement', () => {
  const r = rig(model([{ name: 'SEAT', at: [0, 0, 0] }, { name: 'EYES', at: [0, 0.0237, 0] }]));
  assert.ok(r.scale.impliedScaleToHuman > 0, 'a ratio is computed');
  assert.match(r.scale.basis || '', /HINT, NOT A MEASUREMENT/i,
    'auto-applying this would silently resize every vessel in the field');
});

test('a cyclic node graph terminates instead of hanging the request', () => {
  const m = model([{ name: 'SEAT', at: [0, 0, 0] }, { name: 'child', at: [1, 0, 0] }]);
  m.nodes[0].children = [1];
  m.nodes[1].children = [0];            // malformed: glTF forbids this, a file can still do it
  const r = rig(m);
  assert.ok(r.rigged, 'a malformed graph must still produce an answer');
});
