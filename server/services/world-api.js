'use strict';
/* world-api.js — K1 + K4 (rnd/FUTURE-ARCHITECTURE-UTOPIA.md): the WORLD API + the PERCEPTION
 * ENDPOINT. The reframe of scape user/dev: every world mutation is a NAMED, BOUNDED, PERMISSIONED,
 * LEDGERED VERB, and the world is a QUERYABLE SCENE GRAPH — humans, the council, and future
 * visiting agents all build and see through the SAME lane (the shape UE5.8/Unity/Roblox all just
 * shipped; ours rides organs we already trust).
 *
 *   GET  /api/world/verbs         — the self-describing contract (MCP-shaped manifest)
 *   POST /api/world/act           — { verb, params } -> executes one bounded verb
 *   GET  /api/world/scene/:slug   — K4: the scene-graph projection (how AI sees):
 *                                   room -> living objects (kind/pos/owner) -> players (name,
 *                                   consent) -> wish-context. Pixels stay eyecheck's channel.
 *
 * LAW OF THE LANE:
 * - Verbs act through broadcastToRoom + kinded.record — so every act reaches LIVE clients,
 *   PERSISTS conflict-safely (CA5 tombstone law), and lands in the K3 EVENT LOG automatically.
 *   No side doors: the API cannot do anything the WS lane couldn't.
 * - Permission: local callers (the council's lane) or authed users; guests use the scapes.
 *   Kind allowlist + the kinded-store size caps bound WHAT can be written.
 * - Ledgered: each act also logs a 'world-act' event naming WHO (by) and WHY (why) — the wish
 *   circuitry's provenance, on every mutation.
 */
const path = require('path');

const KIND_OK = { wish: 1, node: 1, media: 1, light: 1, audionode: 1, audiozone: 1, vizwave: 1, feedevt: 1, skynode: 1, env: 1 };

// pure: validate + shape one act request -> {ok, verb, params} | {ok:false, error}
function shapeAct(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'body required' };
  const verb = String(body.verb || '').slice(0, 40);
  const p = (body.params && typeof body.params === 'object') ? body.params : {};
  if (!verb) return { ok: false, error: 'verb required' };
  if (verb === 'scene.spawn' || verb === 'scene.update') {
    if (!p.room || !p.object || typeof p.object !== 'object') return { ok: false, error: 'params.room + params.object required' };
    if (verb === 'scene.spawn' && !KIND_OK[p.object.kind]) return { ok: false, error: 'kind not allowed: ' + p.object.kind };
    if (!p.object.id) return { ok: false, error: 'object.id required' };
    return { ok: true, verb, params: p };
  }
  if (verb === 'scene.remove') {
    if (!p.room || !p.id) return { ok: false, error: 'params.room + params.id required' };
    return { ok: true, verb, params: p };
  }
  if (verb === 'say') {
    if (!p.room || !p.text) return { ok: false, error: 'params.room + params.text required' };
    return { ok: true, verb, params: { room: p.room, text: String(p.text).slice(0, 400), as: String(p.as || 'World API').slice(0, 40) } };
  }
  if (verb === 'wish.raise') {
    if (!p.text) return { ok: false, error: 'params.text required' };
    return { ok: true, verb, params: p };
  }
  return { ok: false, error: 'unknown verb: ' + verb };
}

const VERBS = [
  { verb: 'scene.spawn', params: 'room, object{id,kind,position,…}', scope: 'kinds: ' + Object.keys(KIND_OK).join('/'), does: 'add a kinded object — live clients see it, it persists (CA5), it lands in the event log' },
  { verb: 'scene.update', params: 'room, object{id,…patch}', scope: 'existing objects only (tombstone law: never resurrects)', does: 'patch a kinded object (move, retune, relabel)' },
  { verb: 'scene.remove', params: 'room, id', scope: 'tombstones, never hard-deletes', does: 'remove an object (kinded tombstone — late joiners never see it again)' },
  { verb: 'say', params: 'room, text, as', scope: '≤400 chars, named speaker', does: 'speak one line into room chat (the council voice lane)' },
  { verb: 'wish.raise', params: 'text, context{origin,by,why,…}', scope: 'wish circuitry', does: 'plant a wish on the tree with full origin circuitry' },
];

module.exports = function mount(app, ctx) {
  const { ROOMS_DIR, rooms, roomPlayers, broadcastToRoom, requireAuth, saveJsonAtomic } = ctx;
  const _kinded = require('../ws/kinded-store');
  const _evlog = require('../ws/eventlog');

  // local = the council's lane: loopback SOCKET and no X-Forwarded-For. (nginx proxies every real
  // visitor from loopback WITH an XFF header — socket alone would make the whole internet 'local'.)
  const isLocal = (req) => {
    if (req.headers['x-forwarded-for']) return false;
    const ip = (req.socket && req.socket.remoteAddress) || '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  };
  const gate = (req, res, next) => { if (isLocal(req)) return next(); return requireAuth(req, res, next); };

  // ── the contract, self-describing (K1) ──
  app.get('/api/world/verbs', (req, res) => res.json({ success: true, verbs: VERBS, law: 'named, bounded, permissioned, ledgered — no side doors; acts flow through the same lane as the scapes' }));

  // ── act (K1) ──
  app.post('/api/world/act', gate, (req, res) => {
    const shaped = shapeAct(req.body);
    if (!shaped.ok) return res.status(400).json({ error: shaped.error });
    const { verb, params } = shaped;
    const by = String((req.body && req.body.by) || (req._user && req._user.email) || 'local-agent').slice(0, 60);
    const why = String((req.body && req.body.why) || '').slice(0, 200);
    const slug = params.room;
    if (verb !== 'wish.raise' && !rooms[slug]) return res.status(404).json({ error: 'room not found: ' + slug });

    try {
      if (verb === 'scene.spawn' || verb === 'scene.update') {
        const action = verb === 'scene.spawn' ? 'add' : 'update';
        const od = params.object;
        const applied = _kinded.record(ROOMS_DIR, saveJsonAtomic, slug, action, od);
        if (!applied && action === 'update') return res.status(409).json({ error: 'update refused (untracked or tombstoned id — the never-resurrect law)' });
        broadcastToRoom(slug, { type: 'room-object-sync', action, objectData: od, seq: Date.now(), playerId: 'world-api:' + by });
      } else if (verb === 'scene.remove') {
        const od = { id: params.id };
        _kinded.record(ROOMS_DIR, saveJsonAtomic, slug, 'remove', od);
        broadcastToRoom(slug, { type: 'room-object-sync', action: 'remove', objectData: od, seq: Date.now(), playerId: 'world-api:' + by });
      } else if (verb === 'say') {
        broadcastToRoom(slug, { type: 'room-chat', playerId: 'world-api', playerName: params.as, text: params.text, timestamp: Date.now() });
      } else if (verb === 'wish.raise') {
        // proxy through the wishlist's own lane (dedup/enrich/cap live there)
        const payload = JSON.stringify({ text: params.text, context: Object.assign({ origin: 'world-api', by }, params.context || {}) });
        const rq = require('http').request({ host: '127.0.0.1', port: 3000, path: '/api/wishlist', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } }, () => {});
        rq.on('error', () => {}); rq.write(payload); rq.end();
      }
      // K1 ledger line: who did what, why (the broadcast itself also landed in the K3 log)
      try { _evlog.append(ROOMS_DIR, slug || 'world', 'world-act', by, { verb, why, id: (params.object && params.object.id) || params.id || null }); } catch (e) {}
      res.json({ success: true, verb, by });
    } catch (e) {
      res.status(500).json({ error: 'act failed: ' + e.message });
    }
  });

  // ── the perception endpoint (K4): how AI sees the world ──
  app.get('/api/world/scene/:slug', gate, (req, res) => {
    const slug = req.params.slug;
    if (!rooms[slug]) return res.status(404).json({ error: 'room not found' });
    let objects = [];
    try {
      objects = _kinded.snapshot(ROOMS_DIR, slug).map(o => ({
        id: o.id, kind: o.kind, scape: o.scape || null, position: o.position || null,
        label: o.label || o.text || o.url || null, v: o._v || 1,
      }));
    } catch (e) { /* fresh room */ }
    const players = (roomPlayers[slug] || []).map(p => ({
      id: p.id, name: p.name, position: p.position, scene: p.animState || null,
      consent: p.consent || null,
    }));
    const byScape = {};
    objects.forEach(o => { const k = o.scape || '_'; byScape[k] = (byScape[k] || 0) + 1; });
    res.json({
      success: true, room: slug,
      graph: { players, objects, counts: { players: players.length, objects: objects.length, byScape } },
      note: 'positions are live for players, persisted for objects; pixels via tools/eyecheck.mjs',
    });
  });

  return { shapeAct, VERBS };
};

module.exports.shapeAct = shapeAct;

// self-test: node server/services/world-api.js
if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(shapeAct(null).ok, false);
  assert.strictEqual(shapeAct({ verb: 'nope' }).ok, false);
  assert.strictEqual(shapeAct({ verb: 'scene.spawn', params: { room: 'r', object: { id: 'x', kind: 'wish' } } }).ok, true);
  assert.strictEqual(shapeAct({ verb: 'scene.spawn', params: { room: 'r', object: { id: 'x', kind: 'portal' } } }).ok, false, 'kind allowlist holds');
  assert.strictEqual(shapeAct({ verb: 'scene.spawn', params: { room: 'r', object: { kind: 'wish' } } }).ok, false, 'id required');
  assert.strictEqual(shapeAct({ verb: 'scene.remove', params: { room: 'r', id: 'x' } }).ok, true);
  const say = shapeAct({ verb: 'say', params: { room: 'r', text: 'y'.repeat(900), as: 'Percy' } });
  assert.strictEqual(say.params.text.length, 400, 'say bounded');
  assert.strictEqual(shapeAct({ verb: 'wish.raise', params: { text: 'a wish' } }).ok, true);
  console.log('world-api self-test: 8/8 OK');
}
