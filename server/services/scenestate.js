// scenestate.js — SceneState read model (plan 61 stone 2). ONE read that assembles a room's whole scene
// from BOTH stores (kinded-store: env/skylayers/skynode/feedevt… + legacy live-objects.json), grouped by
// kind, with a stable CONSISTENCY HASH so clients can detect divergence ("you're N edits behind") and
// self-heal by re-fetching. Read-only + public (scene data, like /api/scenes) — NO write path here; the
// unified save + Lamport CRDT (stones 3-5) touch the live MP persistence and land only with 2-client verify.
const fs = require('fs');
const path = require('path');
const kinded = require('../ws/kinded-store');

// stable djb2 hash over a value -> short base36 (order-independent inputs must be pre-sorted by caller)
function stableHash(v) {
  var s = typeof v === 'string' ? v : JSON.stringify(v);
  var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
function cleanSlug(s) { return String(s == null ? '' : s).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60); }

module.exports = function (app, ROOMS_DIR) {
  function liveOf(slug) {
    try { var j = JSON.parse(fs.readFileSync(path.join(ROOMS_DIR, slug, 'live-objects.json'), 'utf8'));
      return Array.isArray(j) ? j : (Array.isArray(j.objects) ? j.objects : Object.values(j || {})); } catch (e) { return []; }
  }
  function assemble(slug) {
    var k = []; try { k = kinded.snapshot(ROOMS_DIR, slug) || []; } catch (e) {}
    var live = liveOf(slug);
    var byKind = {}; k.forEach(function (o) { var kind = (o && o.kind) || '?'; (byKind[kind] = byKind[kind] || []).push(o); });
    var kinds = Object.keys(byKind).sort();
    var ids = k.map(function (o) { return ((o && (o.id || o.uuid)) || '?') + ':' + ((o && o.kind) || '?'); }).sort();
    var hash = stableHash({ kinds: kinds, kc: k.length, lc: live.length, ids: ids });
    return { slug: slug, kinds: kinds, counts: { kinded: k.length, live: live.length }, hash: hash, kinded: k, live: live };
  }

  // full state (read-only)
  app.get('/api/scenestate/:room', function (req, res) {
    var slug = cleanSlug(req.params.room); if (!slug) return res.status(400).json({ error: 'bad room' });
    res.json(assemble(slug));
  });
  // just the hash + counts — cheap divergence probe for clients (frame consistency, part B)
  app.get('/api/scenestate/:room/hash', function (req, res) {
    var slug = cleanSlug(req.params.room); if (!slug) return res.status(400).json({ error: 'bad room' });
    var s = assemble(slug); res.json({ slug: slug, hash: s.hash, kinds: s.kinds, counts: s.counts });
  });

  console.log('[scenestate] /api/scenestate/:room ready — unified read + consistency hash (plan 61)');
};
module.exports.stableHash = stableHash;
module.exports.cleanSlug = cleanSlug;

if (require.main === module) {
  var assert = require('assert');
  assert.strictEqual(typeof stableHash({ a: 1 }), 'string');
  assert.strictEqual(stableHash({ a: 1 }), stableHash({ a: 1 }));        // deterministic
  assert.notStrictEqual(stableHash({ a: 1 }), stableHash({ a: 2 }));     // sensitive
  assert.strictEqual(cleanSlug('world-tree-dojo'), 'world-tree-dojo');
  assert.strictEqual(cleanSlug('../etc'), 'etc');                        // traversal stripped
  console.log('scenestate self-test: 5/5 OK');
}
