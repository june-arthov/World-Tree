// camera-rig.js — X4a of rnd/XELA-X4-SEAT-PREP.md + rnd/CAMERA-LAYER-STACK.md.
//
// Master's frame (2026-08-19): the seat is one LAYER in a camera rig stack, spoken in the same onion
// grammar as aepinoia / devterm-layers / env-layers. Each layer is a node in a parent chain, positioned
// relative to its parent (center of origin), forward/backward-kinematic:
//
//   layer 0  ORIGIN   the base IdentiKey node — identity IS the root of the rig. Everything parents here.
//   layer 1  SEAT     a position marker (XELA's podium: a stand-at control station). IK toward the hull.
//   layer 2  HEAD     the eye, relative to the seat. FK off the seat.
//   layer 3+ MODE     standardized camera systems — first-person (Metroid-Prime), third-person chase, orbit.
//   (any)    TELEPORT a sub-camera bound to an ADDRESS (a scene id or a 12-digit friend address) — jump-to.
//
// The rig is DATA you place, not geometry you author — nameable, re-placeable in the forge like a spawn
// point, which is what unblocks X4 without Blender. Stored per scene; last-writer-wins; the placer MAY
// sign so layer 0 carries a verified identity (the "base IdentiKey node"), else identity is null.
//
//   POST /api/dreamfield/camera-rig/:scene { layers?, by, pub?, ts?, sig? }  → store (or reset to default)
//   GET  /api/dreamfield/camera-rig/:scene                                   → the stack (default if none)
//
// Pure core (KINDS/MODES/normLayer/normRig/defaultRig) is node-testable: `node server/services/camera-rig.js`
'use strict';

var LAYER_KINDS = ['origin', 'seat', 'head', 'mode', 'teleport'];
var CAMERA_MODES = ['first', 'third', 'orbit', 'fixed'];      // Metroid-Prime first / chase third / orbit / fixed
var KINEMATIC = ['fk', 'ik'];                                 // forward (off the parent) / backward (toward a target)
var MAX_LAYERS = 24;

// XELA's podium, measured from GLB 8c6595de (native metres, model space): a STANDING operator station.
var PODIUM = { pos: [0, 4.33, 2.63], eye: [0, 5.85, 2.63], facing: [0, 0, -1] };

function num3(a, d) { return (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)) ? a.map(Number) : d; }
function num4(a, d) { return (Array.isArray(a) && a.length === 4 && a.every(Number.isFinite)) ? a.map(Number) : d; }
function pick(v, list, d) { return list.indexOf(v) >= 0 ? v : d; }
function cleanScene(s) { return String(s == null ? '' : s).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64); }
// An address a teleport layer can point at: a scene id OR a 12-digit friend address (friendcode.js).
function cleanAddress(a) { a = String(a == null ? '' : a).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64); return a || null; }

// One layer, normalised. `i` is its position in the stack; parent must reference an EARLIER layer (or null),
// so the chain is a DAG rooted at layer 0 and can never cycle.
function normLayer(raw, i) {
  raw = raw || {};
  var kind = pick(raw.kind, LAYER_KINDS, i === 0 ? 'origin' : 'mode');
  var parent = Number.isInteger(raw.parent) && raw.parent >= 0 && raw.parent < i ? raw.parent : (i === 0 ? null : i - 1);
  var L = {
    idx: i, kind: kind,
    name: String(raw.name || kind).slice(0, 40),
    parent: parent,
    pos: num3(raw.pos, [0, 0, 0]),
    quat: num4(raw.quat, [0, 0, 0, 1]),
    kinematic: pick(raw.kinematic, KINEMATIC, kind === 'seat' ? 'ik' : 'fk')
  };
  if (kind === 'origin') L.identity = raw.identity ? String(raw.identity).slice(0, 64) : null;   // the IdentiKey pub/name, or null
  if (kind === 'seat') { L.eye = num3(raw.eye, [0, 1.6, 0]); L.facing = num3(raw.facing, [0, 0, -1]);
    L.mode = raw.mode === 'sit' ? 'sit' : 'stand';
    L.trigger = { kind: 'proximity', radius: (Number.isFinite(raw.trigger && raw.trigger.radius) ? raw.trigger.radius : 1.2) }; }
  if (kind === 'mode') L.camera = pick(raw.camera, CAMERA_MODES, 'first');
  if (kind === 'teleport') L.address = cleanAddress(raw.address);   // a scene id or friend address to jump to
  return L;
}

// The whole stack. Layer 0 is forced to be the origin (the identity base node), so a rig always has a root.
function normRig(raw) {
  var layers = (raw && Array.isArray(raw.layers) ? raw.layers : []).slice(0, MAX_LAYERS);
  if (!layers.length || pick(layers[0] && layers[0].kind, ['origin'], null) !== 'origin') {
    layers.unshift({ kind: 'origin', name: 'base' });   // guarantee an origin root
    layers = layers.slice(0, MAX_LAYERS);
  }
  return layers.map(normLayer);
}

// The default XELA rig: identity origin → podium seat → head → first-person. `identity` is the placer's
// verified IdentiKey (pub/name) or null. This is what GET returns for a scene nobody has placed a rig on.
function defaultRig(identity) {
  return normRig({ layers: [
    { kind: 'origin', name: 'base', identity: identity || null },
    { kind: 'seat', name: 'helm', parent: 0, pos: PODIUM.pos, eye: PODIUM.eye, facing: PODIUM.facing, mode: 'stand', kinematic: 'ik' },
    { kind: 'head', name: 'head', parent: 1 },
    { kind: 'mode', name: 'first-person', parent: 2, camera: 'first' }
  ] });
}

module.exports = function (app, opts) {
  var fs = require('fs'); var path = require('path');
  var identikey = (opts && opts.identikey) || (function () { try { return require('./identikey'); } catch (e) { return null; } })();
  var DIR = path.join(__dirname, '..', '..', 'public', 'live');
  var FILE = path.join(DIR, 'camera-rigs.json');
  var json = require('express').json({ limit: '32kb' });
  function loadAll() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch (e) { return {}; } }
  function saveAll(o) { try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(o)); } catch (e) {} }

  // OPTIONAL signature over 'camera-rig'|ts — verified → layer 0 identity = the placer (the base IdentiKey
  // node master named). Absent/invalid → identity stays null; the rig still saves, just unattributed. Never
  // blocks a save (the same call inventory-save/forge-mint use, one primitive).
  async function placerIdentity(b) {
    if (!identikey || !identikey.verifySig || !b.pub || !b.sig || typeof b.ts !== 'number') return null;
    if (Math.abs(Date.now() - b.ts) > 5 * 60 * 1000) return null;
    try { var v = await identikey.verifySig(b.pub, 'camera-rig', b.ts, b.sig); return v && v.ok ? (v.name || String(b.pub).slice(0, 16)) : null; }
    catch (e) { return null; }
  }

  app.post('/api/dreamfield/camera-rig/:scene', json, async function (req, res) {
    var scene = cleanScene(req.params.scene); if (!scene) return res.json({ ok: false, error: 'scene required' });
    var b = req.body || {};
    if (b.reset) { var all0 = loadAll(); delete all0[scene]; saveAll(all0); return res.json({ ok: true, reset: true }); }
    var identity = await placerIdentity(b);
    var layers = normRig(b);
    if (identity && layers[0]) layers[0].identity = identity;    // stamp the verified placer onto the origin node
    var all = loadAll();
    var ver = ((all[scene] && all[scene].ver) || 0) + 1;
    all[scene] = { scene: scene, layers: layers, by: String(b.by || 'anon').slice(0, 48), ver: ver, at: new Date().toISOString() };
    saveAll(all);
    res.json({ ok: true, scene: scene, layers: layers, ver: ver, identity: identity });
  });

  app.get('/api/dreamfield/camera-rig/:scene', function (req, res) {
    var scene = cleanScene(req.params.scene); var cur = loadAll()[scene];
    if (cur) return res.json({ ok: true, scene: scene, layers: cur.layers, ver: cur.ver, by: cur.by, source: 'placed' });
    res.json({ ok: true, scene: scene, layers: defaultRig(null), ver: 0, source: 'default' });   // podium default
  });

  console.log('[camera-rig] /api/dreamfield/camera-rig ready — the camera layer stack (origin→seat→head→modes)');
};

module.exports.LAYER_KINDS = LAYER_KINDS;
module.exports.CAMERA_MODES = CAMERA_MODES;
module.exports.normLayer = normLayer;
module.exports.normRig = normRig;
module.exports.defaultRig = defaultRig;
module.exports.PODIUM = PODIUM;

if (require.main === module) {
  var assert = require('assert');

  // default rig: origin → seat(podium) → head → first-person, chain intact
  var r = defaultRig(null);
  assert.strictEqual(r.length, 4, 'default rig is 4 layers');
  assert.strictEqual(r[0].kind, 'origin', 'layer 0 is the identity origin');
  assert.strictEqual(r[0].parent, null, 'the origin has no parent — it IS the root');
  assert.strictEqual(r[1].kind, 'seat', 'layer 1 is the seat');
  assert.deepStrictEqual(r[1].pos, [0, 4.33, 2.63], 'the seat defaults to the measured podium position');
  assert.strictEqual(r[1].mode, 'stand', 'XELA is a stand-at station, not a sit-seat');
  assert.strictEqual(r[1].kinematic, 'ik', 'the seat is IK (backward — placed toward the hull)');
  assert.strictEqual(r[1].parent, 0, 'the seat parents to the origin');
  assert.strictEqual(r[2].kind, 'head', 'layer 2 is the head');
  assert.strictEqual(r[2].parent, 1, 'the head parents to the seat');
  assert.strictEqual(r[3].camera, 'first', 'the top layer is first-person (Metroid-Prime)');

  // a stack always gets an origin root, even if the caller omits it
  var forced = normRig({ layers: [{ kind: 'mode', camera: 'third' }] });
  assert.strictEqual(forced[0].kind, 'origin', 'a rig with no origin is given one, so it is always rooted');
  assert.strictEqual(forced[1].camera, 'third', 'the caller\'s mode layer survives, re-indexed under the origin');

  // parent can never reference itself or a later layer — no cycles
  var bad = normLayer({ kind: 'head', parent: 5 }, 2);
  assert.strictEqual(bad.parent, 1, 'a forward/self parent is clamped to the previous layer — the chain is a DAG');

  // teleport layer carries a cleaned address (scene id or friend address), traversal stripped
  var tp = normLayer({ kind: 'teleport', address: '../../etc' }, 3);
  assert.strictEqual(tp.address, 'etc', 'a teleport address is cleaned — no path traversal reaches a lookup');
  assert.strictEqual(normLayer({ kind: 'teleport', address: '482190371155' }, 3).address, '482190371155', 'a 12-digit friend address is a valid teleport target');

  // cap
  var many = normRig({ layers: new Array(50).fill({ kind: 'mode' }) });
  assert.ok(many.length <= 24, 'layer count is capped');

  console.log('camera-rig self-test PASS — origin→seat(podium)→head→first-person, DAG parent chain (no cycles), '
    + 'stand-at seat, IK/FK per layer, teleport addresses cleaned, always rooted at the identity origin');
}
