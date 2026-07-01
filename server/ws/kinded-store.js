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

function _file(dir, slug) { return path.join(dir, slug, 'kinded-objects.json'); }

function load(dir, slug) {
  if (_maps[slug]) return _maps[slug];
  let m = Object.create(null);
  try {
    const f = _file(dir, slug);
    if (fs.existsSync(f)) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j && typeof j === 'object') m = j; }
  } catch (e) { /* corrupt/missing → start empty */ }
  _maps[slug] = m;
  return m;
}

// Pure: mutate `map` for one event. Returns true if the map changed.
function apply(map, action, od) {
  if (!map || !od || !od.id) return false;
  const id = String(od.id);
  if (action === 'remove') {
    if (!map[id]) return false;
    delete map[id];
    return true;
  }
  if (action === 'add' || action === 'update') {
    // An ADD must declare its kind (that's how we know it's a farmforge kinded object, not a legacy
    // editor object). An UPDATE may be kindless — edit.js broadcasts moves/scales as
    // {id,pos,rot,scale} with NO kind — so it PATCHES an already-tracked record (we keep the kind
    // from the add). This is what makes a moved shared object persist for late joiners.
    if (action === 'add' && !od.kind) return false;
    if (action === 'update' && !map[id]) return false;     // update of an untracked object -> ignore (legacy)
    let s; try { s = JSON.stringify(od); } catch (e) { return false; }
    if (s.length > MAX_OBJ_BYTES) return false;            // don't persist giant payloads
    map[id] = (action === 'update') ? Object.assign({}, map[id] || {}, od) : od;
    const ids = Object.keys(map);
    if (ids.length > MAX_OBJS) { for (let i = 0; i < ids.length - MAX_OBJS; i++) delete map[ids[i]]; }
    return true;
  }
  return false;   // unknown action (legacy spawn/move/delete handled elsewhere)
}

// Record one event for a room; debounced atomic save. Returns true if it was a kinded change.
function record(dir, saveJsonAtomic, slug, action, od) {
  if (!slug) return false;
  const m = load(dir, slug);
  if (!apply(m, action, od)) return false;
  clearTimeout(_timers[slug]);
  _timers[slug] = setTimeout(function () {
    try { saveJsonAtomic(_file(dir, slug), _maps[slug] || {}); }
    catch (e) { console.warn('[kinded-store] save failed for ' + slug + ':', e.message); }
  }, 1500);
  return true;
}

// All persisted objectData for a room, to replay as `add` on join.
function snapshot(dir, slug) {
  const m = load(dir, slug);
  return Object.keys(m).map(function (k) { return m[k]; }).filter(Boolean);
}

module.exports = { apply: apply, record: record, snapshot: snapshot, load: load, MAX_OBJS: MAX_OBJS, MAX_OBJ_BYTES: MAX_OBJ_BYTES };
