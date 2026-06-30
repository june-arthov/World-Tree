'use strict';
// transfer-store.js — Dream Balls "High Potential" consistency core (rnd/DREAMBALLS-MASTER.md,
// Keystone 3). The SAFE, relative slice: server-AUTHORITATIVE single-owner item transfer + an
// append-only event log, so a dropped Dream Seed can be picked up by EXACTLY ONE player (no
// duplication) and the transfer history is a replayable source of truth.
//
// Our existing room-object-sync is optimistic broadcast + last-writer-wins, and room-object-claim
// is only a visual lock — neither prevents two players grabbing the same dropped item. This adds the
// missing arbitration WITHOUT touching those paths: a new per-room owned-map + event log, persisted
// next to SF3's kinded-objects.json. applyClaim() is pure and unit-tested.

const fs = require('fs');
const path = require('path');

const MAX_EVENTS = 2000;   // per-room append-only log cap (oldest trimmed)

const _owned = Object.create(null);    // slug -> { id -> ownerId }   (first claim wins, forever)
const _events = Object.create(null);   // slug -> [ {type,id,to,ts} ] (append-only, capped)
const _timers = Object.create(null);

function _file(dir, slug) { return path.join(dir, slug, 'transfer-log.json'); }

function load(dir, slug) {
  if (_owned[slug]) return _owned[slug];
  let o = Object.create(null), e = [];
  try {
    const f = _file(dir, slug);
    if (fs.existsSync(f)) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j && j.owned) o = j.owned; if (j && Array.isArray(j.events)) e = j.events; }
  } catch (err) { /* corrupt/missing -> empty */ }
  _owned[slug] = o; _events[slug] = e;
  return o;
}

// Pure: try to claim `id` for `owner` in `map`. Returns true iff it was unclaimed (first wins).
function applyClaim(map, id, owner) {
  if (!map || !id || !owner) return false;
  if (map[id]) return false;     // already owned -> deny (no duplication)
  map[id] = owner;
  return true;
}

function _schedule(dir, save, slug) {
  clearTimeout(_timers[slug]);
  _timers[slug] = setTimeout(function () {
    try { save(_file(dir, slug), { owned: _owned[slug] || {}, events: _events[slug] || [] }); }
    catch (e) { console.warn('[transfer-store] save failed for ' + slug + ':', e.message); }
  }, 1500);
}

// Authoritative claim + record the ITEM_TRANSFER event. Returns true if this caller won the item.
function claim(dir, save, slug, id, owner, ts) {
  if (!slug) return false;
  const o = load(dir, slug);
  if (!applyClaim(o, id, owner)) return false;
  const ev = _events[slug];
  ev.push({ type: 'ITEM_TRANSFER', id: String(id), to: String(owner), ts: ts || 0 });
  if (ev.length > MAX_EVENTS) ev.splice(0, ev.length - MAX_EVENTS);
  _schedule(dir, save, slug);
  return true;
}

function ownerOf(dir, slug, id) { return load(dir, slug)[id] || null; }
function events(dir, slug) { load(dir, slug); return _events[slug] || []; }

module.exports = { applyClaim: applyClaim, claim: claim, ownerOf: ownerOf, events: events, load: load, MAX_EVENTS: MAX_EVENTS };
