'use strict';
/* inventory.js — 🔮 DB1 (rnd/DREAMBALL-FORGE-BRIDGE.md): the personal DREAMBALL catalogue,
 * keyed to the sovereign IdentiKey. A dreamball is a small declarative container (dreamball/v1:
 * scene objects + world look; time/interact layers reserved) — NO code, data only. Saving is
 * owner-only (signed, name-derives-from-key, same law as passports); reading a catalogue is
 * public (your shelf is visible, like your card).
 *
 *   POST /api/inventory          { pub, name, ts, sig, ball }   -> save a ball (statement='inventory-save')
 *   GET  /api/inventory/:name                                   -> that dreamer's catalogue
 *   GET  /api/inventory                                          -> the roll (counts only)
 *   POST /api/inventory/remove   { pub, name, ts, sig, id }     -> remove one of YOUR balls
 *   POST /api/inventory/diff     { a, b }                       -> the structural ball diff (P6)
 */
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');
const harness = require('./dreamfield-harness');
const ballDiff = require('./ball-diff');
const pg = require('./place-graph');

const MAX_BALLS = 24;
const MAX_BALL_BYTES = 256 * 1024;
const MAX_OBJECTS = 400;
const PRIMS = { cube: 1, sphere: 1, cylinder: 1, cone: 1, plane: 1, torus: 1, light: 1 };

// pure: validate the dreamball/v1 shape — declarative layers only (node-testable)
function validateBall(ball) {
  if (!ball || typeof ball !== 'object') return { ok: false, why: 'not an object' };
  if (ball.format !== 'dreamball/v1') return { ok: false, why: 'format must be dreamball/v1' };
  if (!ball.name || typeof ball.name !== 'string') return { ok: false, why: 'name required' };
  const L = ball.layers;
  if (!L || typeof L !== 'object') return { ok: false, why: 'layers required' };
  const objs = L.scene && L.scene.objects;
  if (!Array.isArray(objs)) return { ok: false, why: 'layers.scene.objects must be an array' };
  if (objs.length > MAX_OBJECTS) return { ok: false, why: 'too many objects (max ' + MAX_OBJECTS + ')' };
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    if (!o || typeof o !== 'object') return { ok: false, why: 'object ' + i + ' invalid' };
    // P2 (rnd/DREAMFORGE-LAYERS-X10.md): a ball may contain other balls. This is ONE new
    // noun in the vocabulary, not a new capability — extending .ball means adding nouns,
    // and the moment a field meant "run this" the format would change category.
    // The ref must be a full sha256 (from /api/assets/hash). Validation here is per-ball
    // and shallow BY DESIGN: depth, cycles and expansion are properties of the GRAPH, not
    // of one document, so they are enforced when the tree is walked — see ball-resolve.js,
    // shipped in this same commit because nesting without those limits is a DoS.
    if (o.prim === 'ball') {
      if (!/^[a-f0-9]{64}$/i.test(String(o.ref || ''))) return { ok: false, why: 'object ' + i + ' ball ref must be a sha256 hash' };
    } else if (!PRIMS[o.prim]) {
      return { ok: false, why: 'object ' + i + ' unknown prim: ' + o.prim };
    }
    for (const k of ['p', 'r', 's']) if (o[k] != null && (!Array.isArray(o[k]) || o[k].length !== 3 || o[k].some((v) => typeof v !== 'number' || !isFinite(v)))) return { ok: false, why: 'object ' + i + ' bad ' + k };
  }
  // P6 — scene-graph: the collection tree + mesh assignments, sealed onto scene.graph (optional)
  if (L.scene.graph != null) {
    if (typeof L.scene.graph !== 'object') return { ok: false, why: 'scene.graph must be an object' };
    if (L.scene.graph.collections != null && typeof L.scene.graph.collections !== 'object') return { ok: false, why: 'scene.graph.collections must be an object' };
    if (L.scene.graph.meshAssignments != null && !Array.isArray(L.scene.graph.meshAssignments)) return { ok: false, why: 'scene.graph.meshAssignments must be an array' };
  }
  if (JSON.stringify(ball).length > MAX_BALL_BYTES) return { ok: false, why: 'ball too large (256KB cap)' };
  // P1 — the address layer (WHERE): optional, but when present it must be a real DreamField Address
  // (dfa 1 · anchor · pose.position). Geopose (scape:world-tree) and GPS (earth) share the shape.
  const addr = L.address;
  if (addr != null) {
    if (addr.dfa !== 1) return { ok: false, why: 'address.dfa must be 1' };
    if (!addr.anchor || typeof addr.anchor !== 'string') return { ok: false, why: 'address.anchor required' };
    if (!addr.pose || !addr.pose.position || typeof addr.pose.position !== 'object') return { ok: false, why: 'address.pose.position required' };
  }
  // P2/P4 — provenance (WHO) + time (WHEN): optional; light shape check when present
  if (L.provenance != null) {
    if (typeof L.provenance !== 'object') return { ok: false, why: 'provenance must be an object' };
    if (L.provenance.contributors != null) {
      if (!Array.isArray(L.provenance.contributors)) return { ok: false, why: 'provenance.contributors must be an array' };
      // 🧬 the mixture: each contributor may carry `share` (proportion, 0..1) — the spacexr-weights idea
      for (let i = 0; i < L.provenance.contributors.length; i++) {
        const c = L.provenance.contributors[i];
        if (c && c.share != null && (typeof c.share !== 'number' || !(c.share >= 0 && c.share <= 1))) return { ok: false, why: 'contributor share must be a number 0..1' };
      }
    }
  }
  if (L.time != null) {
    if (typeof L.time !== 'object') return { ok: false, why: 'time must be an object' };
    if (L.time.clips != null && !Array.isArray(L.time.clips)) return { ok: false, why: 'time.clips must be an array' };
  }
  // P3 — lineage (the graph): parents are content hashes (sha256). Empty/absent = a root ball.
  if (L.lineage != null) {
    if (typeof L.lineage !== 'object') return { ok: false, why: 'lineage must be an object' };
    if (L.lineage.parents != null) {
      if (!Array.isArray(L.lineage.parents)) return { ok: false, why: 'lineage.parents must be an array' };
      for (let i = 0; i < L.lineage.parents.length; i++) if (!/^[a-f0-9]{64}$/i.test(String(L.lineage.parents[i]))) return { ok: false, why: 'lineage parent must be a sha256 hash' };
    }
  }
  // P5 — presence (the multiplayer moment): a roster + placements snapshot; light shape check
  if (L.presence != null) {
    if (typeof L.presence !== 'object') return { ok: false, why: 'presence must be an object' };
    if (L.presence.roster != null && !Array.isArray(L.presence.roster)) return { ok: false, why: 'presence.roster must be an array' };
    if (L.presence.placements != null && !Array.isArray(L.presence.placements)) return { ok: false, why: 'presence.placements must be an array' };
  }
  return { ok: true };
}

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'inventory.json');
  let inv = {};
  try { inv = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { inv = {}; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(inv)); } catch (e) {} }

  async function verifyOwner(b, statement, res) {
    if (!b.pub || !b.name || !b.sig || typeof b.ts !== 'number') { res.status(400).json({ error: 'pub, name, ts, sig required' }); return null; }
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) { res.status(400).json({ error: 'stale (ts skew > 5m)' }); return null; }
    const v = await identikey.verifySig(b.pub, statement, b.ts, b.sig);
    if (!v.ok) { res.status(401).json({ error: 'signature did not verify', why: v.why }); return null; }
    if (b.name !== v.name) { res.status(400).json({ error: 'name does not derive from key — you can only write YOUR catalogue' }); return null; }
    return v.name;
  }

  app.post('/api/inventory', async (req, res) => {
    const b = req.body || {};
    const owner = await verifyOwner(b, 'inventory-save', res); if (!owner) return;
    const val = validateBall(b.ball);
    if (!val.ok) return res.status(400).json({ error: 'invalid dreamball: ' + val.why });
    const shelf = (inv[owner] = inv[owner] || { balls: [] });
    if (shelf.balls.length >= MAX_BALLS) return res.status(409).json({ error: 'catalogue full (' + MAX_BALLS + ' balls) — remove one first' });
    const id = 'ball_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const ball = Object.assign({}, b.ball, { by: owner, created: new Date().toISOString() });
    shelf.balls.push({ id, name: String(ball.name).slice(0, 60), created: ball.created, objects: (ball.layers.scene.objects || []).length, ball });
    save();
    res.json({ success: true, id, count: shelf.balls.length });
    // Plan 18: also append the dreamball to the owner's harness inventory.
    try { harness.appendItem(DATA_DIR, owner, { id: id, kind: 'dreamball', name: String(ball.name).slice(0, 60), url: '/api/inventory/' + encodeURIComponent(owner), pool: 'inventory' }); } catch (e) {}
  });

  app.post('/api/inventory/remove', async (req, res) => {
    const b = req.body || {};
    const owner = await verifyOwner(b, 'inventory-remove', res); if (!owner) return;
    const shelf = inv[owner];
    if (!shelf) return res.status(404).json({ error: 'no catalogue' });
    const before = shelf.balls.length;
    shelf.balls = shelf.balls.filter((x) => x.id !== String(b.id));
    if (shelf.balls.length === before) return res.status(404).json({ error: 'no such ball' });
    save();
    res.json({ success: true, count: shelf.balls.length });
  });

  // P7 (DREAMFORGE-LAYERS-X10): the placement node-graph — planted balls fold into {nodes, edges}
  // over the address layer, in the same shape as /api/doors/graph + /api/foldergraph. Public read.
  // (Registered BEFORE the :name route — a param route would otherwise shadow 'places'.)
  app.get('/api/inventory/places', (req, res) => {
    const balls = [];
    Object.values(inv).forEach(function (shelf) {
      (shelf.balls || []).forEach(function (entry) { if (entry.ball) balls.push(entry.ball); });
    });
    const g = pg.placeGraph(balls);
    res.json({ success: true, nodes: g.nodes, edges: g.edges, roll: pg.placeRoll(balls), planted: g.edges.length });
  });

  app.get('/api/inventory/:name', (req, res) => {
    const shelf = inv[String(req.params.name)];
    if (!shelf) return res.json({ success: true, balls: [] });
    res.json({ success: true, balls: shelf.balls.map((x) => ({ id: x.id, name: x.name, created: x.created, objects: x.objects, ball: x.ball })) });
  });

  app.get('/api/inventory', (req, res) => {
    res.json({ success: true, dreamers: Object.keys(inv).length, balls: Object.values(inv).reduce((n, s) => n + s.balls.length, 0) });
  });

  // P6 (DREAMFORGE-LAYERS-X10): the structural ball diff — two manifests, one diff. Public read:
  // comparing two balls reveals nothing private (a pure function over already-shareable shapes).
  app.post('/api/inventory/diff', (req, res) => {
    const b = req.body || {};
    if (!b.a || !b.b) return res.status(400).json({ error: 'a and b (ball manifests) required' });
    try { res.json(ballDiff.diffBalls(b.a, b.b)); }
    catch (e) { res.status(500).json({ error: 'diff failed' }); }
  });

  console.log('[inventory] /api/inventory ready — ' + Object.keys(inv).length + ' catalogue(s) (dreamball/v1)');
  return { validateBall };
};

module.exports.validateBall = validateBall;

// self-test: node server/services/inventory.js
if (require.main === module) {
  const assert = require('assert');
  const good = { format: 'dreamball/v1', name: 'test grove', layers: { scene: { objects: [{ prim: 'cube', p: [0, 1, 0], color: '#ff0000' }] }, world: { bloom: 1 }, time: { clips: [] }, interact: { blueprints: [] } } };
  assert.strictEqual(validateBall(good).ok, true, 'valid ball passes');
  assert.strictEqual(validateBall(null).ok, false, 'null rejected');
  assert.strictEqual(validateBall({ format: 'x' }).ok, false, 'bad format rejected');
  assert.strictEqual(validateBall({ format: 'dreamball/v1', name: 'x', layers: { scene: { objects: [{ prim: 'script' }] } } }).ok, false, 'unknown prim rejected');
  assert.strictEqual(validateBall({ format: 'dreamball/v1', name: 'x', layers: { scene: { objects: [{ prim: 'cube', p: [1, 2] }] } } }).ok, false, 'bad vec rejected');
  const many = { format: 'dreamball/v1', name: 'x', layers: { scene: { objects: Array.from({ length: 401 }, () => ({ prim: 'cube' })) } } };
  assert.strictEqual(validateBall(many).ok, false, 'object cap enforced');
  // P1 — the address (WHERE) layer: valid when present, rejected when malformed
  const planted = { format: 'dreamball/v1', name: 'planted', layers: { scene: { objects: [{ prim: 'cube' }] }, world: {}, time: { clips: [] }, interact: { blueprints: [] }, address: { dfa: 1, anchor: 'scape:world-tree', pose: { position: { x: 1, y: 0, z: 2 } } } } };
  assert.strictEqual(validateBall(planted).ok, true, 'a planted ball (address layer) passes');
  assert.strictEqual(validateBall({ format: 'dreamball/v1', name: 'x', layers: { scene: { objects: [{ prim: 'cube' }] }, address: { dfa: 2, anchor: 'x', pose: { position: {} } } } }).ok, false, 'bad dfa rejected');
  assert.strictEqual(validateBall({ format: 'dreamball/v1', name: 'x', layers: { scene: { objects: [{ prim: 'cube' }] }, address: { dfa: 1 } } }).ok, false, 'address without anchor+pose rejected');
  // P2/P4 — provenance (WHO) + time (WHEN): valid when present, malformed rejected
  const withHistory = { format: 'dreamball/v1', name: 'h', layers: { scene: { objects: [{ prim: 'cube', by: 'alice' }] }, time: { created: '2026-09-06T00:00:00Z', clips: [], version: 2 }, interact: { blueprints: [] }, provenance: { by: 'alice', created: '2026-09-06T00:00:00Z', total: 1, contributors: [{ by: 'alice', objects: 1, share: 1 }] } } };
  assert.strictEqual(validateBall(withHistory).ok, true, 'provenance + time layers pass');
  assert.strictEqual(validateBall({ format: 'dreamball/v1', name: 'x', layers: { scene: { objects: [{ prim: 'cube' }] }, provenance: { contributors: 'nope' } } }).ok, false, 'bad contributors rejected');
  // 🧬 the mixture: a share weight must be a number 0..1
  assert.strictEqual(validateBall({ format: 'dreamball/v1', name: 'x', layers: { scene: { objects: [{ prim: 'cube' }] }, provenance: { contributors: [{ by: 'bob', objects: 1, share: 'half' }] } } }).ok, false, 'bad share rejected');
  assert.strictEqual(validateBall({ format: 'dreamball/v1', name: 'x', layers: { scene: { objects: [{ prim: 'cube' }] }, time: { clips: 'nope' } } }).ok, false, 'bad time.clips rejected');
  // P3 — lineage (the graph): parents must be sha256 hashes
  const withLineage = { format: 'dreamball/v1', name: 'fork', layers: { scene: { objects: [{ prim: 'cube' }] }, lineage: { parents: ['a'.repeat(64)], forkOf: 'a'.repeat(64) } } };
  assert.strictEqual(validateBall(withLineage).ok, true, 'lineage with a sha256 parent passes');
  assert.strictEqual(validateBall({ format: 'dreamball/v1', name: 'x', layers: { scene: { objects: [{ prim: 'cube' }] }, lineage: { parents: ['not-a-hash'] } } }).ok, false, 'bad lineage parent rejected');
  // P5 — presence (the multiplayer moment): roster + placements arrays
  const withPresence = { format: 'dreamball/v1', name: 'room', layers: { scene: { objects: [{ prim: 'cube' }] }, presence: { at: '2026-09-06T00:00:00Z', live: true, roster: ['peer1', 'peer2'], placements: [{ by: 'alice', placed: 1 }] } } };
  assert.strictEqual(validateBall(withPresence).ok, true, 'presence layer passes');
  assert.strictEqual(validateBall({ format: 'dreamball/v1', name: 'x', layers: { scene: { objects: [{ prim: 'cube' }] }, presence: { roster: 'nope' } } }).ok, false, 'bad presence.roster rejected');
  // P6 — scene-graph: collections object + meshAssignments array (optional)
  const withGraph = { format: 'dreamball/v1', name: 'g', layers: { scene: { objects: [{ prim: 'cube' }], graph: { collections: { hull: { parent: null } }, meshAssignments: [{ object: 'body', collections: ['hull'] }] } } } };
  assert.strictEqual(validateBall(withGraph).ok, true, 'scene.graph passes');
  assert.strictEqual(validateBall({ format: 'dreamball/v1', name: 'x', layers: { scene: { objects: [{ prim: 'cube' }], graph: { meshAssignments: 'nope' } } } }).ok, false, 'bad scene.graph rejected');
  console.log('inventory self-test: 19/19 OK');
}
