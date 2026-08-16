// ui-layouts.js — D3 of rnd/DEVTERM-UI-COMPOSITIONS.md: LIVE cross-devterm UI-arrangement sync.
//
// WHY A DEDICATED ENDPOINT (measured, not assumed — see the rnd doc + bd dashboard_v3-c0qf):
// the signed bus is the WRONG transport for this. /api/triangle/say clips at 2000 chars (a busy desk's
// composition truncates to invalid JSON) AND every /say writes a presence beat — a browser tab syncing
// UI every few seconds would false-green as a live "agent" on the crew tree, the exact thing the bus was
// built to prevent. And /api/public/compositor is NOT reusable: it holds master's live MEDIA comp (a test
// run polluted it once). So live UI sync gets its own small keyed endpoint, here.
//
//   POST /api/public/ui-layouts/:room  { by, comp }        → store the latest arrangement, bump ver
//   GET  /api/public/ui-layouts/:room  ?since=<ver>        → { comp, by, ts, ver } if newer, else unchanged
//
// EPHEMERAL BY DESIGN: this is live co-edit state, not a durable record — kept in memory, lost on restart,
// which is correct (a saved setup is the durable thing; this is just "what is on the desk right now").
// Last-writer-wins. No presence beat. Bounded: room name cleaned, comp size capped, room count capped.
//
// Pure helpers (cleanRoom / validComp / Store) are node-testable: `node server/services/ui-layouts.js`.
'use strict';

var MAX_COMP_BYTES = 32 * 1024;   // a fat 20-layer composition is ~2KB; 32KB is generous, not a door
var MAX_ROOMS = 50;               // bound the map so a flood of room names can't grow memory unbounded

function cleanRoom(r) {
  return String(r == null ? '' : r).toLowerCase().replace(/[^a-z0-9_:.-]/g, '').slice(0, 60) || 'devterm';
}

// A payload is only accepted if it is a real devterm-ui/v1 composition and within the size cap. Anything
// else is rejected rather than stored — the store never holds junk another devterm would fail to import.
function validComp(comp) {
  if (!comp || typeof comp !== 'object' || comp.format !== 'devterm-ui/v1' || !comp.layers) {
    return { ok: false, why: 'not a devterm-ui/v1 composition' };
  }
  var bytes = 0;
  try { bytes = Buffer.byteLength(JSON.stringify(comp), 'utf8'); } catch (e) { return { ok: false, why: 'unserializable' }; }
  if (bytes > MAX_COMP_BYTES) return { ok: false, why: 'composition too large (' + bytes + ' > ' + MAX_COMP_BYTES + ')' };
  return { ok: true };
}

// The keyed store — one current arrangement per room, monotonically versioned. now() is injected so the
// self-test is deterministic and the module never calls Date.now() at import time.
function Store() {
  var rooms = {};
  return {
    set: function (room, by, comp, now) {
      room = cleanRoom(room);
      var prev = rooms[room];
      // cap the room count — evict the oldest-touched room when a new one would overflow
      if (!prev && Object.keys(rooms).length >= MAX_ROOMS) {
        var oldest = null;
        for (var k in rooms) { if (!oldest || rooms[k].ts < rooms[oldest].ts) oldest = k; }
        if (oldest) delete rooms[oldest];
      }
      var ver = (prev ? prev.ver : 0) + 1;
      rooms[room] = { comp: comp, by: String(by || 'anon').slice(0, 48), ts: now, ver: ver };
      return ver;
    },
    // returns the current arrangement only if it is NEWER than `since`; else just the current ver
    get: function (room, since) {
      room = cleanRoom(room); since = Number(since) || 0;
      var cur = rooms[room];
      if (!cur) return { ver: 0, unchanged: true };
      if (cur.ver <= since) return { ver: cur.ver, unchanged: true };
      return { comp: cur.comp, by: cur.by, ts: cur.ts, ver: cur.ver };
    },
    _rooms: rooms
  };
}

module.exports = function (app, opts) {
  opts = opts || {};
  var maxBodySize = opts.maxBodySize;   // reuse the app's body-size guard if provided
  var store = Store();

  var postMw = [];
  if (typeof maxBodySize === 'function') postMw.push(maxBodySize(64 * 1024));

  app.post('/api/public/ui-layouts/:room', postMw, function (req, res) {
    var b = req.body || {};
    var v = validComp(b.comp);
    if (!v.ok) return res.status(400).json({ ok: false, error: v.why });
    var ver = store.set(req.params.room, b.by, b.comp, Date.now());
    res.json({ ok: true, ver: ver });
  });

  app.get('/api/public/ui-layouts/:room', function (req, res) {
    res.json(Object.assign({ ok: true }, store.get(req.params.room, req.query.since)));
  });

  console.log('[ui-layouts] /api/public/ui-layouts ready — D3 live devterm-UI sync (ephemeral, no beat)');
};

// exported pure pieces for the self-test and any caller that wants them
module.exports.cleanRoom = cleanRoom;
module.exports.validComp = validComp;
module.exports.Store = Store;
module.exports.MAX_COMP_BYTES = MAX_COMP_BYTES;

if (require.main === module) {
  var assert = require('assert');
  var comp = { format: 'devterm-ui/v1', name: 'desk', order: ['t'], layers: { t: { visible: true, opacity: 0.5, tier: 'mid', blend: 'screen' } } };

  // cleanRoom: junk is scrubbed, empty falls back, length capped
  assert.strictEqual(cleanRoom('Dev Term!!'), 'devterm', 'spaces + bang scrubbed');
  assert.strictEqual(cleanRoom(''), 'devterm', 'empty falls back to the default room');
  assert.strictEqual(cleanRoom('a:b_c-d.e'), 'a:b_c-d.e', 'colon/underscore/dash/dot are kept (channel-like)');

  // validComp: only a real devterm-ui/v1 composition within the cap is accepted
  assert.ok(validComp(comp).ok, 'a real composition passes');
  assert.ok(!validComp(null).ok, 'null is rejected');
  assert.ok(!validComp({ format: 'other', layers: {} }).ok, 'a foreign format is rejected');
  assert.ok(!validComp({ format: 'devterm-ui/v1' }).ok, 'no layers is rejected');
  var fat = { format: 'devterm-ui/v1', layers: {} };
  for (var i = 0; i < 5000; i++) fat.layers['layer-' + i] = { visible: true, opacity: 0.5, tier: 'mid', blend: 'screen' };
  assert.ok(!validComp(fat).ok, 'an oversize composition is rejected, not stored as junk');

  // Store: monotonic version, last-writer-wins, since-filtering, echo-friendly
  var s = Store();
  var v1 = s.set('devterm', 'alice', comp, 1000);
  assert.strictEqual(v1, 1, 'first write is ver 1');
  assert.strictEqual(s.get('devterm', 0).ver, 1, 'get with since=0 returns the current ver');
  assert.strictEqual(s.get('devterm', 1).unchanged, true, 'get with since=current is unchanged (no re-send)');
  var got = s.get('devterm', 0);
  assert.strictEqual(got.by, 'alice', 'the writer is carried so a client can suppress its own echo');
  assert.strictEqual(got.comp.name, 'desk', 'the composition round-trips');
  var v2 = s.set('devterm', 'bob', comp, 1001);
  assert.strictEqual(v2, 2, 'second write bumps the version — last-writer-wins');
  assert.strictEqual(s.get('devterm', 1).ver, 2, 'a client at ver 1 now sees ver 2');
  assert.strictEqual(s.get('never-touched', 0).ver, 0, 'an unknown room is ver 0, unchanged');

  // room cap: the map never grows past MAX_ROOMS
  var big = Store();
  for (var r = 0; r < 60; r++) big.set('room-' + r, 'x', comp, 2000 + r);
  assert.ok(Object.keys(big._rooms).length <= 50, 'room count is capped — a flood cannot grow memory unbounded');

  console.log('ui-layouts self-test PASS — versioned last-writer-wins store, junk + oversize rejected, '
    + 'writer carried for echo-suppression, room count bounded, and NO presence beat is ever written');
}
