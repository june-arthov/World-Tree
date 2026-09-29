'use strict';
/* ball-diff.js — the structural BALL diff (P6 of DREAMFORGE-LAYERS-X10: "two balls, one diff").
 *
 * asset-compare.js answers "are these the same bytes" (and says, honestly, that a structural diff of
 * two dreamball manifests does not exist yet). This IS that tool: it answers HOW two balls differ —
 * which objects were added / removed / changed, whether the world look moved, and which layers
 * (address / provenance / lineage / presence / time / interact) appeared or vanished.
 *
 * An object's identity is its uuid → id → name, else its position. Objects with a real identity get a
 * proper "changed" read; an object with no identity can only be seen as removed-then-added, which is
 * the honest answer (without an identity there is no "same object" to point at).
 *
 * Pure + node-testable. This is the verb that makes a fork auditable: diff a ball against its lineage
 * parent and the answer is "exactly what this fork changed".
 *
 *   const { diffBalls } = require('./ball-diff');
 *   const d = diffBalls(parentBall, childBall);   // { identical, added, removed, changed, worldChanged, layerChanges, summary }
 */

// a canonical serialization (sorted keys) so two structurally-equal objects compare equal
function stableStringify(o) {
  if (o === null || typeof o !== 'object') return JSON.stringify(o);
  if (Array.isArray(o)) return '[' + o.map(stableStringify).join(',') + ']';
  const keys = Object.keys(o).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(o[k])).join(',') + '}';
}

// a stable identity for an object: uuid → id → name → its canonical content. An object with a real
// identity gets a proper "changed" read; without one, identical content matches and anything else is
// honestly seen as removed-then-added (there is no "same object" to point at).
function objectKey(o, i) {
  if (!o || typeof o !== 'object') return null;
  return o.uuid || o.id || o.name || ('@' + stableStringify(o));
}

// diff two object lists, matched by identity (then position within the same identity)
function diffObjects(parentObjs, childObjs) {
  const p = Array.isArray(parentObjs) ? parentObjs : [];
  const c = Array.isArray(childObjs) ? childObjs : [];
  const pm = {}, cm = {};
  p.forEach((o, i) => { const k = objectKey(o, i); (pm[k] = pm[k] || []).push(o); });
  c.forEach((o, i) => { const k = objectKey(o, i); (cm[k] = cm[k] || []).push(o); });
  const added = [], removed = [], changed = [];
  let same = 0;
  const keys = new Set(Object.keys(pm).concat(Object.keys(cm)));
  keys.forEach((k) => {
    const ps = pm[k] || [], cs = cm[k] || [];
    const n = Math.max(ps.length, cs.length);
    for (let i = 0; i < n; i++) {
      const a = ps[i], b = cs[i];
      if (a === undefined) added.push(b);
      else if (b === undefined) removed.push(a);
      else if (stableStringify(a) !== stableStringify(b)) changed.push({ before: a, after: b, key: k });
      else same++;
    }
  });
  return { added, removed, changed, same };
}

function diffBalls(parent, child) {
  const P = parent && parent.layers ? parent.layers : {};
  const C = child && child.layers ? child.layers : {};
  const o = diffObjects(P.scene && P.scene.objects, C.scene && C.scene.objects);
  const worldChanged = stableStringify(P.world || null) !== stableStringify(C.world || null);
  const LAYERS = ['address', 'provenance', 'lineage', 'presence', 'time', 'interact'];
  const layerChanges = LAYERS
    .filter((l) => (P[l] != null) !== (C[l] != null))
    .map((l) => ({ layer: l, before: P[l] != null, after: C[l] != null }));
  const identical = o.added.length === 0 && o.removed.length === 0 && o.changed.length === 0
    && !worldChanged && layerChanges.length === 0;
  return {
    identical,
    added: o.added, removed: o.removed, changed: o.changed, unchanged: o.same,
    worldChanged, layerChanges,
    summary: (identical ? 'identical' : 'differ') + ' — ' + o.added.length + ' added, ' + o.removed.length
      + ' removed, ' + o.changed.length + ' changed, ' + o.same + ' unchanged'
      + (worldChanged ? ', world changed' : '')
      + (layerChanges.length ? ', ' + layerChanges.length + ' layer change(s)' : '')
  };
}

module.exports = { diffBalls, diffObjects, objectKey, stableStringify };

// ── self-test: node server/services/ball-diff.js ──
if (require.main === module) {
  const assert = require('assert');

  const mk = (objs, extra) => Object.assign({ format: 'dreamball/v1', name: 't', layers: { scene: { objects: objs }, world: { bloom: 1 }, time: { clips: [] }, interact: { blueprints: [] } } }, extra);

  // identical → identical
  const a = mk([{ uuid: 'u1', prim: 'cube', p: [0, 0, 0] }]);
  const b = mk([{ uuid: 'u1', prim: 'cube', p: [0, 0, 0] }]);
  assert.strictEqual(diffBalls(a, b).identical, true, 'identical balls are identical');

  // add / remove / change by identity
  const c = mk([{ uuid: 'u1', prim: 'cube', p: [0, 0, 0] }, { uuid: 'u2', prim: 'sphere' }]);
  let d = diffBalls(a, c);
  assert.strictEqual(d.added.length, 1, 'one object added');
  assert.strictEqual(d.removed.length, 0, 'nothing removed');
  assert.ok(!d.identical, 'adding breaks identity');

  d = diffBalls(c, a);
  assert.strictEqual(d.removed.length, 1, 'one object removed');

  // change: same uuid, different content → a "changed" read (not removed+added)
  const e = mk([{ uuid: 'u1', prim: 'cube', p: [0, 0, 0], color: '#ff0000' }]);
  d = diffBalls(a, e);
  assert.strictEqual(d.changed.length, 1, 'same uuid + different content = changed');
  assert.strictEqual(d.changed[0].key, 'u1', 'the change names its object');

  // no identity → removed-then-added is the honest read
  const f = mk([{ prim: 'cube', p: [0, 0, 0] }]);
  const g = mk([{ prim: 'cube', p: [1, 0, 0] }]);
  d = diffBalls(f, g);
  assert.ok(d.added.length >= 1 && d.removed.length >= 1, 'no identity = removed+added, honestly');

  // world + layer changes
  d = diffBalls(mk([{ uuid: 'u1', prim: 'cube' }]), mk([{ uuid: 'u1', prim: 'cube' }], { layers: { scene: { objects: [{ uuid: 'u1', prim: 'cube' }] }, world: { bloom: 2 }, address: { dfa: 1, anchor: 'scape:world-tree', pose: { position: { x: 0, y: 0, z: 0 } } } } }));
  assert.strictEqual(d.worldChanged, true, 'world changed');
  assert.ok(d.layerChanges.some((l) => l.layer === 'address'), 'address layer appeared');

  console.log('🟢 ball-diff PASS — the missing verb: two balls, one structural diff (added/removed/changed/world/layers)');
}
