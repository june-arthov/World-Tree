/* field-relay.js — THE SCALE-RELAY DOOR (forge ⇄ dreamfield1 component bridge)
 *
 * Doctrine (from the repo's own law, server/index.js:70): rooms are SCALE-SEPARATED —
 * world-tree-forge is metre-scale, world-tree-field is 63.71 km/unit. Mixing them puts
 * peers inside the Earth. So the door doesn't merge scenes; it RELAYS COMPONENTS:
 *
 *   1. forge side  → 'plant'   : a builder plants the selected object's FULL serialized state
 *                                 (ser() payload: prim/media/maps/anim/transform) into the
 *                                 field room's kinded store, geo-coded to a lat/lon + altitude.
 *   2. field side  → 'shrine'  : field crew render the planted state as a persistent,
 *                                 claimable/moveable miniature shrine at its geo position.
 *   3. field side  → 'door'    : a physical door marker opens the forge pocket (?embed=1)
 *                                 anchored at the planting geo — the station pocket.
 *
 * Persistence + consistency ride the EXISTING stack: kinded-store (SF3 replay), CA10
 * claims, seq-gating, SL-P1 generation warnings, _persistLiveObject tombstones. Zero new
 * storage. The kind 'fieldcomp' is additive to GUEST_OBJECT_KINDS (data-only payload:
 * component spec + geo, verified _guest-object-safe — no code, no blobs).
 *
 * Wire shapes (all additive, additive to net.js contracts):
 *   forge→server : { type:'field-component', action:'plant'|'remove', comp:{...} }
 *   server→field : { type:'room-object-sync', action:'add'|'remove',
 *                    objectData:{ id:'fieldcomp-…', kind:'fieldcomp', comp:{…} } }   (to the FIELD room)
 *   field→server : standard room-object-sync (claim/move of shrine ids, kind 'fieldcomp')
 *                  — moves re-relayed to forge? No: field-side moves stay field-local
 *                  (the pocket has its own authority; replant to update the master).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const FIELD_ROOM = 'world-tree-field';
const MAX_COMP_BYTES = 24 * 1024;             // a component spec is metadata, not meshes
const MAX_COMPS = 200;                        // per-field cap; oldest dropped (kinded-store style)

const COMPS_FILE = 'fieldcomps.json';         // NEXT TO the field room's kinded-objects.json

function _file(ROOMS_DIR) { return path.join(ROOMS_DIR, FIELD_ROOM, COMPS_FILE); }
function _load(ROOMS_DIR) {
  try { const j = JSON.parse(fs.readFileSync(_file(ROOMS_DIR), 'utf8')); if (j && typeof j === 'object') return j; } catch (e) {}
  return {};
}
let _saveTimer = null;
function _scheduleSave(ROOMS_DIR, map) {
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(_file(ROOMS_DIR)), { recursive: true });
      const tmp = _file(ROOMS_DIR) + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(map, null, 1));
      fs.renameSync(tmp, _file(ROOMS_DIR));
    } catch (e) { /* non-fatal */ }
  }, 1200);
}

// geo helper — must match the field's own ll() math (field-crew.js / df1-forge-space.js, R=100)
function geoToField(lat, lon, altUnits, R) {
  const la = lat * Math.PI / 180, lo = -lon * Math.PI / 180;
  const r = R + (altUnits || 0);
  return [r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), r * Math.cos(la) * Math.sin(lo)];
}

// validate a planted component (guest-safe: data-only)
function compOK(comp) {
  if (!comp || typeof comp !== 'object') return false;
  const j = JSON.stringify(comp);
  if (!j || j.length > MAX_COMP_BYTES) return false;
  if (comp.kind && String(comp.kind).slice(0, 24) !== String(comp.kind)) return false;
  // geo must be sane
  const g = comp.geo;
  if (!g || typeof g.lat !== 'number' || typeof g.lon !== 'number') return false;
  if (Math.abs(g.lat) > 90 || Math.abs(g.lon) > 180) return false;
  // the serialized object payload: mirror the forge's ser() shape (data-only)
  const od = comp.od;
  if (!od || typeof od !== 'object' || !od.id) return false;
  return true;
}

module.exports = function attachFieldRelay(broadcastToRoom, ROOMS_DIR) {
  // replay on field join: handler's room-joined path calls snapshot hooks; we expose ours.
  // DIR IS AN ARG (kinded-store style): the handler attaches this module at require-time,
  // before ctx exists — so no function may trust the closure's ROOMS_DIR.
  function snapshot(dir) { const m = _load(dir); return Object.keys(m).map(k => m[k]); }

  function record(ROOMS_DIR, action, comp) {
    if (action === 'remove') {
      const m = _load(ROOMS_DIR);
      if (comp && comp.id && m[comp.id]) { delete m[comp.id]; _scheduleSave(ROOMS_DIR, m); return true; }
      return false;
    }
    // plant
    if (!compOK(comp)) return false;
    const id = String(comp.id).slice(0, 80);
    const m = _load(ROOMS_DIR);
    const keys = Object.keys(m);
    if (!m[id] && keys.length >= MAX_COMPS) {           // cap: drop oldest
      let oldest = keys[0], oT = m[keys[0]].ts || 0;
      keys.forEach(k => { const t = m[k].ts || 0; if (t < oT) { oT = t; oldest = k; } });
      delete m[oldest];
    }
    comp.ts = Date.now();
    m[id] = comp;
    _scheduleSave(ROOMS_DIR, m);
    return true;
  }

  return { FIELD_ROOM, snapshot, record, compOK, geoToField, COMPS_FILE };
};