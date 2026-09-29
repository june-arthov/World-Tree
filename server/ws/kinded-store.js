'use strict';
// kinded-store.js — SF3 durable store for the farmforge "kinded" object-sync contract.
//
// The farmforge scapes (roundtable/ballroom/starseed/…) broadcast room-object-sync with
// action add/update/remove and objectData keyed by `od.id` carrying a `kind`
// (wish/portal/node/lightnode/media/panel/…). The legacy persistence path in handler.js only
// understands spawn/move/delete keyed by `od.uuid`, so these kinded placements were
// broadcast-only and vanished on reload. This module records them to a SEPARATE
// kinded-objects.json (never touches legacy live-objects.json) and replays them on join.
//
// `apply()` is pure (operates on a passed-in map) and is unit-tested; record()/snapshot()
// add the fs/debounced-save shell around it.

const fs = require('fs');
const path = require('path');

const MAX_OBJS = 1000;        // per-room cap; oldest insertion-order keys dropped past this
const MAX_OBJ_BYTES = 8192;   // skip absurdly large objectData (inlined blobs/data-URIs)

const _maps = Object.create(null);    // slug -> { id -> objectData }
const _timers = Object.create(null);  // slug -> debounced save timer
const _seqs = Object.create(null);    // slug -> DURABLE monotonic server generation (CA5: arrival order IS the authority; SL-P1: seeded from persisted max _s so it survives restart)

function _file(dir, slug) { return path.join(dir, slug, 'kinded-objects.json'); }

function load(dir, slug) {
  if (_maps[slug]) return _maps[slug];
  let m = Object.create(null);
  try {
    const f = _file(dir, slug);
    if (fs.existsSync(f)) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j && typeof j === 'object') m = j; }
  } catch (e) { /* corrupt/missing → start empty */ }
  _maps[slug] = m;
  // SL-P1: DURABLE scene generation. The per-record _s stamp is monotonic within a run, but the
  // in-memory _seqs counter reset to 0 on every process restart — so after a restart a stale
  // client's write could land with no signal (the reported clash). Seed the counter from the
  // highest persisted _s so the generation CONTINUES across restarts (survives reboot/redeploy).
  if (_seqs[slug] == null) {
    let mx = 0;
    for (const k in m) { const s = m[k] && m[k]._s; if (typeof s === 'number' && s > mx) mx = s; }
    _seqs[slug] = mx;
  }
  return m;
}

// Pure: mutate `map` for one event. Returns true if the map changed.
// CA5 (plan 65 / plan 61 lands): the SLOW LANE is conflict-safe in our star topology —
// the server's arrival order IS the authority, and each accepted event may carry a
// server-stamped sequence (od._s, set by record()). Two laws make replay/echo races safe:
//   1. REMOVE leaves a TOMBSTONE ({_dead:true}) instead of deleting — a removed thing is
//      remembered as removed.
//   2. UPDATES NEVER RESURRECT — a stale update echo (sent before its author saw the remove)
//      lands on a tombstone and is dropped. Only an intentional ADD (which must carry kind)
//      clears a tombstone and rebirths the id.
function apply(map, action, od) {
  if (!map || !od || !od.id) return false;
  const id = String(od.id);
  const cur = map[id];
  if (action === 'remove') {
    if (!cur || cur._dead) return false;
    map[id] = { id: id, kind: cur.kind, _dead: true, _s: od._s || cur._s };   // tombstone
    return true;
  }
  if (action === 'add' || action === 'update') {
    // An ADD must declare its kind. An UPDATE may be kindless (edit.js move/scale patches) —
    // it PATCHES an already-tracked LIVING record.
    if (action === 'add' && !od.kind) return false;
    if (action === 'update' && (!cur || cur._dead)) return false;   // untracked or tombstoned -> drop (never resurrect)
    let s; try { s = JSON.stringify(od); } catch (e) { return false; }
    if (s.length > MAX_OBJ_BYTES) return false;            // don't persist giant payloads
    map[id] = (action === 'update') ? Object.assign({}, cur || {}, od) : od;   // add REPLACES (clears any tombstone)
    // K6: version every persisted world record (migrate-on-read: a record without _v is v1 and
    // gets stamped on its next write — the regret-class fix laid down BEFORE the format freezes).
    if (!map[id]._v) map[id]._v = 1;
    if (map[id]._dead) delete map[id]._dead;
    // cap on LIVING objects only (BUG#3: counting tombstones evicted live objects). If living exceeds
    // the cap, drop the oldest LIVING; also GC tombstones once they pile up past the cap.
    const ids = Object.keys(map);
    const living = ids.filter(function (k) { return !map[k]._dead; });
    if (living.length > MAX_OBJS) { for (let i = 0; i < living.length - MAX_OBJS; i++) delete map[living[i]]; }
    const dead = ids.filter(function (k) { return map[k] && map[k]._dead; });
    if (dead.length > MAX_OBJS) { for (let j = 0; j < dead.length - MAX_OBJS; j++) delete map[dead[j]]; }
    return true;
  }
  return false;   // unknown action (legacy spawn/move/delete handled elsewhere)
}

// SL-P1: the current durable generation for a room (highest server sequence stamped so far).
// Sent to clients on join and echoed on every accepted write so they carry a fresh baseGen.
function gen(dir, slug) {
  if (!slug) return 0;
  load(dir, slug);   // seeds _seqs[slug] from persisted max _s on first touch
  return _seqs[slug] || 0;
}

// Record one event for a room; debounced atomic save.
// Returns { changed, gen, stale } — `changed` truthy iff the map mutated (back-compat: callers
// that only test truthiness still work), `gen` the new durable generation, `stale` set (WARN+ACCEPT
// policy) when the write LANDED on a LIVING object that a DIFFERENT actor had changed since the
// author's baseGen — i.e. the author was editing an old version. opts = { baseGen, actor }.
function record(dir, saveJsonAtomic, slug, action, od, opts) {
  if (!slug) return { changed: false, gen: 0, stale: null };
  const m = load(dir, slug);
  const id = od && od.id ? String(od.id) : null;
  const prev = id ? m[id] : null;
  const actor = opts && opts.actor != null ? String(opts.actor) : null;
  const baseGen = opts && Number.isFinite(opts.baseGen) ? opts.baseGen : null;
  // stale = author edited off an old base AND someone ELSE moved this object since. Same-actor
  // churn (author bumped gen with a prior write but hasn't refreshed baseGen) is NOT flagged.
  let stale = null;
  if (baseGen != null && prev && !prev._dead && (action === 'update' || action === 'remove')
      && typeof prev._s === 'number' && prev._s > baseGen && prev._by && prev._by !== actor) {
    stale = { prevGen: prev._s, prevBy: prev._by };
  }
  const nextSeq = (_seqs[slug] = (_seqs[slug] || 0) + 1);
  if (id) od = Object.assign({}, od, { _s: nextSeq, _by: actor || (od && od._by) || null });
  if (!apply(m, action, od)) { _seqs[slug] = nextSeq - 1; return { changed: false, gen: _seqs[slug] || 0, stale: null }; }
  clearTimeout(_timers[slug]);
  _timers[slug] = setTimeout(function () {
    try { saveJsonAtomic(_file(dir, slug), _maps[slug] || {}); }
    catch (e) { console.warn('[kinded-store] save failed for ' + slug + ':', e.message); }
  }, 1500);
  return { changed: true, gen: nextSeq, stale: stale };
}

// All persisted objectData for a room, to replay as `add` on join.
function snapshot(dir, slug) {
  const m = load(dir, slug);
  return Object.keys(m).map(function (k) { return m[k]; }).filter(function (o) { return o && !o._dead; });
}

// P5 (presence fold, "seal the live moment"): fold a room's kinded snapshot into a presence layer.
// The layer is a REFERENCE (the room slug) + a compact placements fold (who placed what) — never a
// copy of the objectData. The capsule points at the room; the room stays the source of truth (the
// same "references, not copies" law as provenance). spawnBall replays by fetching snapshot(dir, room)
// and re-adding each object. Pure + node-testable.
function foldPresence(slug, snapshot) {
  const objects = Array.isArray(snapshot) ? snapshot : [];
  const by = {};
  objects.forEach(function (o) {
    const b = (o && (o._by || o.by)) || 'unknown';
    by[b] = (by[b] || 0) + 1;
  });
  return {
    room: slug || null,
    live: objects.length > 0,
    objects: objects.length,
    placements: Object.keys(by).sort().map(function (k) { return { by: k, placed: by[k] }; })
  };
}

module.exports = { apply: apply, record: record, gen: gen, snapshot: snapshot, foldPresence: foldPresence, load: load, MAX_OBJS: MAX_OBJS, MAX_OBJ_BYTES: MAX_OBJ_BYTES };

// ── self-test: node server/ws/kinded-store.js ──
if (require.main === module) {
  const assert = require('assert');

  // apply: a tombstone never resurrects, an ADD declares its kind, an UPDATE patches a living record
  let m = {};
  assert.strictEqual(apply(m, 'add', { id: 'a', kind: 'node' }), true, 'an ADD with a kind lands');
  assert.strictEqual(apply(m, 'update', { id: 'a', x: 1 }), true, 'an UPDATE patches a living record');
  assert.strictEqual(apply(m, 'update', { id: 'ghost', x: 1 }), false, 'an UPDATE on an untracked id drops');
  assert.strictEqual(apply(m, 'remove', { id: 'a' }), true, 'a remove tombstones');
  assert.strictEqual(apply(m, 'update', { id: 'a', x: 2 }), false, 'an UPDATE on a tombstone drops (never resurrects)');
  assert.strictEqual(apply(m, 'add', { id: 'a', kind: 'node' }), true, 'an ADD clears the tombstone + rebirths');

  // foldPresence: the seal-the-live-moment fold — a reference (room) + a placements fold, never a copy
  const snap = [
    { id: 'o1', kind: 'media', _by: 'alice' },
    { id: 'o2', kind: 'node', _by: 'bob' },
    { id: 'o3', kind: 'media', _by: 'alice' }
  ];
  const p = foldPresence('forge-room-1', snap);
  assert.strictEqual(p.room, 'forge-room-1', 'the presence layer carries the room reference');
  assert.strictEqual(p.objects, 3, 'three objects in the room');
  assert.strictEqual(p.live, true, 'a non-empty room is live');
  assert.strictEqual(p.placements.length, 2, 'two distinct authors');
  const alice = p.placements.filter(function (x) { return x.by === 'alice'; })[0];
  assert.strictEqual(alice.placed, 2, 'alice placed two');
  assert.deepStrictEqual(foldPresence(null, []).placements, [], 'an empty room folds empty');

  console.log('🟢 kinded-store PASS — apply (tombstone/never-resurrect) + foldPresence (seal the live moment as a reference)');
}
