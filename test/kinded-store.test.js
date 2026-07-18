'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const ks = require('../server/ws/kinded-store');

test('apply: add stores objectData by id', () => {
  const m = Object.create(null);
  assert.strictEqual(ks.apply(m, 'add', { id: 'w1', kind: 'wish', text: 'a map' }), true);
  assert.strictEqual(m.w1.text, 'a map');
});

test('apply: update merges (patch) onto existing', () => {
  const m = Object.create(null);
  ks.apply(m, 'add', { id: 'w1', kind: 'wish', text: 'a map', by: 'June' });
  assert.strictEqual(ks.apply(m, 'update', { id: 'w1', kind: 'wish', answeredBy: 'Mark' }), true);
  assert.strictEqual(m.w1.answeredBy, 'Mark');
  assert.strictEqual(m.w1.text, 'a map');   // preserved
  assert.strictEqual(m.w1.by, 'June');
});

test('apply: remove tombstones (CA5); remove of missing is a no-op (no change)', () => {
  const m = Object.create(null);
  ks.apply(m, 'add', { id: 'w1', kind: 'wish' });
  assert.strictEqual(ks.apply(m, 'remove', { id: 'w1', kind: 'wish' }), true);
  assert.strictEqual(m.w1._dead, true);   // tombstone, not a hard delete — removed things stay remembered
  assert.strictEqual(ks.apply(m, 'remove', { id: 'nope', kind: 'wish' }), false);
});

test('apply: rejects objects without id, and ADD without kind (legacy spawn/move/delete pass through)', () => {
  const m = Object.create(null);
  assert.strictEqual(ks.apply(m, 'add', { uuid: 'x', position: [0, 0, 0] }), false); // legacy shape (no id/kind)
  assert.strictEqual(ks.apply(m, 'add', { id: 'x', position: [0, 0, 0] }), false);   // add MUST declare a kind
  assert.strictEqual(ks.apply(m, 'move', { id: 'w1', kind: 'wish' }), false);        // unknown action
  assert.strictEqual(Object.keys(m).length, 0);
});

test('apply: kindless UPDATE patches an existing record (edit.js move persists), ignored if untracked', () => {
  const m = Object.create(null);
  ks.apply(m, 'add', { id: 'n1', kind: 'node', pos: [0, 0, 0], label: 'A' });
  // edit.js broadcasts a move as {id,pos,rot,scale} with NO kind:
  assert.strictEqual(ks.apply(m, 'update', { id: 'n1', pos: [5, 1, 2], scale: 2 }), true);
  assert.deepStrictEqual(m.n1.pos, [5, 1, 2]);   // moved position persisted
  assert.strictEqual(m.n1.scale, 2);
  assert.strictEqual(m.n1.kind, 'node');         // kind preserved from the add
  assert.strictEqual(m.n1.label, 'A');           // untouched field preserved
  // a kindless update of something never added is ignored (e.g. an editor scene object):
  assert.strictEqual(ks.apply(m, 'update', { id: 'ghost', pos: [1, 1, 1] }), false);
  assert.strictEqual(m.ghost, undefined);
});

test('apply: skips absurdly large payloads', () => {
  const m = Object.create(null);
  const big = { id: 'b', kind: 'media', blob: 'x'.repeat(ks.MAX_OBJ_BYTES + 100) };
  assert.strictEqual(ks.apply(m, 'add', big), false);
  assert.strictEqual(m.b, undefined);
});

test('apply: enforces per-room cap, dropping oldest', () => {
  const m = Object.create(null);
  for (let i = 0; i < ks.MAX_OBJS + 5; i++) ks.apply(m, 'add', { id: 'n' + i, kind: 'node' });
  assert.strictEqual(Object.keys(m).length, ks.MAX_OBJS);
  assert.strictEqual(m.n0, undefined);                       // oldest dropped
  assert.ok(m['n' + (ks.MAX_OBJS + 4)]);                     // newest kept
});


// ── CA5 (plan 65/61): tombstones + updates-never-resurrect ──
test('CA5: remove leaves a tombstone; snapshot-style filter excludes it', () => {
  const m = {};
  ks.apply(m, 'add', { id: 'w9', kind: 'wish', text: 'x' });
  assert.strictEqual(ks.apply(m, 'remove', { id: 'w9' }), true);
  assert.ok(m.w9 && m.w9._dead === true, 'tombstone kept');
  const living = Object.keys(m).map(k => m[k]).filter(o => o && !o._dead);
  assert.strictEqual(living.length, 0);
});
test('CA5: a stale UPDATE echo never resurrects a removed object', () => {
  const m = {};
  ks.apply(m, 'add', { id: 'w9', kind: 'wish', text: 'x' });
  ks.apply(m, 'remove', { id: 'w9' });
  assert.strictEqual(ks.apply(m, 'update', { id: 'w9', text: 'stale echo' }), false);
  assert.strictEqual(m.w9._dead, true, 'still dead');
});
test('CA5: an intentional ADD rebirths a tombstoned id', () => {
  const m = {};
  ks.apply(m, 'add', { id: 'w9', kind: 'wish', text: 'x' });
  ks.apply(m, 'remove', { id: 'w9' });
  assert.strictEqual(ks.apply(m, 'add', { id: 'w9', kind: 'wish', text: 'reborn' }), true);
  assert.ok(!m.w9._dead && m.w9.text === 'reborn');
});
test('K6: every written record carries _v; legacy records migrate on next write', () => {
  const m = Object.create(null);
  ks.apply(m, 'add', { id: 'k1', kind: 'wish', text: 'x' });
  assert.strictEqual(m.k1._v, 1, 'stamped at birth');
  m.legacy = { id: 'legacy', kind: 'node' };            // pre-K6 record (no _v)
  ks.apply(m, 'update', { id: 'legacy', pos: [1, 2, 3] });
  assert.strictEqual(m.legacy._v, 1, 'migrated on write');
  assert.deepStrictEqual(m.legacy.pos, [1, 2, 3]);
});

test('CA5: double-remove is a no-op', () => {
  const m = {};
  ks.apply(m, 'add', { id: 'w9', kind: 'wish', text: 'x' });
  ks.apply(m, 'remove', { id: 'w9' });
  assert.strictEqual(ks.apply(m, 'remove', { id: 'w9' }), false);
});

// ── SL-P1: durable generation + WARN-on-stale (rnd/SCENE-LEDGER-PLAN.md) ──
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
function tmpRoom(slug, seed) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinded-'));
  fs.mkdirSync(path.join(dir, slug), { recursive: true });
  if (seed) fs.writeFileSync(path.join(dir, slug, 'kinded-objects.json'), JSON.stringify(seed));
  return dir;
}
const noSave = () => {};   // debounced save is a 1.5s timer; tests don't wait on it

test('SL-P1: record returns {changed,gen,stale} and bumps generation', () => {
  const slug = 'sl-gen-' + Math.random().toString(36).slice(2);
  const dir = tmpRoom(slug);
  assert.strictEqual(ks.gen(dir, slug), 0, 'fresh room starts at gen 0');
  const r1 = ks.record(dir, noSave, slug, 'add', { id: 'a', kind: 'forgeobj' }, { actor: 'A', baseGen: 0 });
  assert.strictEqual(r1.changed, true);
  assert.strictEqual(r1.gen, 1, 'first write is gen 1');
  assert.strictEqual(r1.stale, null);
  const r2 = ks.record(dir, noSave, slug, 'update', { id: 'a', kind: 'forgeobj' }, { actor: 'A', baseGen: 1 });
  assert.strictEqual(r2.gen, 2, 'generation monotonic');
  assert.strictEqual(ks.gen(dir, slug), 2);
});

test('SL-P1: durable generation survives a "restart" (seeded from persisted max _s)', () => {
  const slug = 'sl-durable';
  // simulate a room persisted from a PRIOR process run: records already stamped _s up to 7
  const dir = tmpRoom(slug, { a: { id: 'a', kind: 'forgeobj', _s: 5, _by: 'A' }, b: { id: 'b', kind: 'forgeobj', _s: 7, _by: 'B' } });
  assert.strictEqual(ks.gen(dir, slug), 7, 'gen continues from persisted max _s — not reset to 0');
  const r = ks.record(dir, noSave, slug, 'update', { id: 'a', kind: 'forgeobj' }, { actor: 'A', baseGen: 7 });
  assert.strictEqual(r.gen, 8, 'next write continues the sequence past restart');
});

test('SL-P1: WARN — a stale write onto another actor\'s newer change is flagged (but still lands)', () => {
  const slug = 'sl-stale';
  // b last changed at gen 7 by actor B; actor A writes with a stale baseGen of 3
  const dir = tmpRoom(slug, { b: { id: 'b', kind: 'forgeobj', _s: 7, _by: 'B' } });
  const r = ks.record(dir, noSave, slug, 'update', { id: 'b', kind: 'forgeobj', color: '#f00' }, { actor: 'A', baseGen: 3 });
  assert.strictEqual(r.changed, true, 'WARN+ACCEPT: the write still lands');
  assert.ok(r.stale, 'stale flagged');
  assert.strictEqual(r.stale.prevBy, 'B');
  assert.strictEqual(r.stale.prevGen, 7);
});

test('SL-P1: NO warn when the author is current (baseGen >= object gen)', () => {
  const slug = 'sl-fresh';
  const dir = tmpRoom(slug, { b: { id: 'b', kind: 'forgeobj', _s: 7, _by: 'B' } });
  const r = ks.record(dir, noSave, slug, 'update', { id: 'b', kind: 'forgeobj' }, { actor: 'A', baseGen: 7 });
  assert.strictEqual(r.stale, null, 'up-to-date edit is not a clash');
});

test('SL-P1: NO warn for same-actor churn (author bumped gen with an earlier write)', () => {
  const slug = 'sl-self';
  const dir = tmpRoom(slug, { b: { id: 'b', kind: 'forgeobj', _s: 7, _by: 'A' } });
  const r = ks.record(dir, noSave, slug, 'update', { id: 'b', kind: 'forgeobj' }, { actor: 'A', baseGen: 3 });
  assert.strictEqual(r.stale, null, 'editing your own recently-changed object is not a clash');
});

test('SL-P1: no baseGen (non-participating client) never warns — graceful', () => {
  const slug = 'sl-nobase';
  const dir = tmpRoom(slug, { b: { id: 'b', kind: 'forgeobj', _s: 7, _by: 'B' } });
  const r = ks.record(dir, noSave, slug, 'update', { id: 'b', kind: 'forgeobj' }, { actor: 'A' });   // no baseGen
  assert.strictEqual(r.stale, null);
  assert.strictEqual(r.changed, true);
});

test('SL-P1: a rejected write (tombstoned update) does not consume a generation', () => {
  const slug = 'sl-reject-' + Math.random().toString(36).slice(2);
  const dir = tmpRoom(slug);
  ks.record(dir, noSave, slug, 'add', { id: 'x', kind: 'forgeobj' }, { actor: 'A', baseGen: 0 });   // gen 1
  ks.record(dir, noSave, slug, 'remove', { id: 'x', kind: 'forgeobj' }, { actor: 'A', baseGen: 1 }); // gen 2, tombstone
  const before = ks.gen(dir, slug);
  const r = ks.record(dir, noSave, slug, 'update', { id: 'x', kind: 'forgeobj' }, { actor: 'A', baseGen: 2 }); // never-resurrect → dropped
  assert.strictEqual(r.changed, false);
  assert.strictEqual(ks.gen(dir, slug), before, 'dropped write did not advance the generation');
});
