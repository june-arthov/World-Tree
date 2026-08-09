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
 */
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');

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
  if (JSON.stringify(ball).length > MAX_BALL_BYTES) return { ok: false, why: 'ball too large (256KB cap)' };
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

  app.get('/api/inventory/:name', (req, res) => {
    const shelf = inv[String(req.params.name)];
    if (!shelf) return res.json({ success: true, balls: [] });
    res.json({ success: true, balls: shelf.balls.map((x) => ({ id: x.id, name: x.name, created: x.created, objects: x.objects, ball: x.ball })) });
  });

  app.get('/api/inventory', (req, res) => {
    res.json({ success: true, dreamers: Object.keys(inv).length, balls: Object.values(inv).reduce((n, s) => n + s.balls.length, 0) });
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
  console.log('inventory self-test: 6/6 OK');
}
