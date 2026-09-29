'use strict';
/* hand-addons.js — 🦾 Phase C (server half): the signed DreamBall hand format.
 *
 * A hand addon = geometry + palette + verb, signed by its maker's IdentiKey. The client
 * (dreamfield1-hands.js) builds the manifest + signStatement; THIS half recomputes the canonical
 * statement and verifies the signature, so a hand can be saved, shared, and later sold with
 * sovereign provenance — the same law as alliance.js / inventory.js.
 *
 *   POST /api/hand-addons/register  { addon, pub, ts, sig }  -> verify + record (upsert)
 *   POST /api/hand-addons/verify    { addon, pub, ts, sig }  -> verify only (no record)
 *   GET  /api/hand-addons           ?owner=<wt1>             -> the roll of proven addons
 *
 * The signature is over the RECOMPUTED statement, so a tampered addon (changed verb, renamed part)
 * fails to verify — provenance is proven by construction, not by trust. The manifest rules come from
 * dreamfield1-hands.js (ONE source of truth — no drift).
 */
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');
const Hands = require('../../public/dreamfield1/dreamfield1-hands');

const MAX_ADDON = 4 * 1024;

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'hand-addons.json');
  let addons = [];
  try { addons = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { addons = []; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(addons, null, 2)); } catch (e) {} }
  function newId() { return 'ha_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  async function verifiedAddon(b) {
    if (!b || !b.pub || !b.sig || typeof b.ts !== 'number') return { ok: false, status: 400, why: 'pub, ts, sig required' };
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return { ok: false, status: 400, why: 'stale (ts skew > 5m)' };
    const addon = b.addon;
    if (!addon || typeof addon !== 'object' || Array.isArray(addon)) return { ok: false, status: 400, why: 'addon required' };
    if (JSON.stringify(addon).length > MAX_ADDON) return { ok: false, status: 400, why: 'addon over ' + MAX_ADDON + ' bytes' };
    const v = Hands.validateHandAddon(addon);
    if (!v.ok) return { ok: false, status: 400, why: 'invalid addon: ' + v.errors.join(', ') };
    const statement = Hands.signStatement(addon);   // recompute — a tampered addon yields a different statement
    const sv = await identikey.verifySig(b.pub, statement, b.ts, b.sig);
    if (!sv.ok) return { ok: false, status: 401, why: 'signature did not verify: ' + (sv.why || '') };
    return { ok: true, owner: sv.name, addon: Hands.buildHandAddon(addon), statement };
  }

  const project = (a) => ({ id: a.id, owner: a.owner, name: a.addon.name, hand: a.addon.hand, verb: a.addon.verb && a.addon.verb.kind, sceneId: a.addon.sceneId, registeredAt: a.registeredAt });

  app.post('/api/hand-addons/register', async (req, res) => {
    const v = await verifiedAddon(req.body || {});
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    let rec = addons.find((a) => a.owner === v.owner && a.addon.name === v.addon.name && a.addon.hand === v.addon.hand);
    if (rec) { rec.addon = v.addon; rec.registeredAt = new Date().toISOString(); }
    else { rec = { id: newId(), owner: v.owner, addon: v.addon, registeredAt: new Date().toISOString() }; addons.push(rec); }
    save();
    res.json({ success: true, proven: true, addon: project(rec) });
  });

  app.post('/api/hand-addons/verify', async (req, res) => {
    const v = await verifiedAddon(req.body || {});
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    res.json({ success: true, proven: true, owner: v.owner, addon: v.addon });
  });

  app.get('/api/hand-addons', (req, res) => {
    const owner = String(req.query.owner || '').replace(/[^a-z0-9_-]/g, '').slice(0, 64) || null;
    const view = owner ? addons.filter((a) => a.owner === owner) : addons;
    res.json({ success: true, owner: owner || null, count: view.length, addons: view.slice(-100).map(project) });
  });

  console.log('[hand-addons] /api/hand-addons ready — ' + addons.length + ' proven hand addon(s)');
};

// self-test: node server/services/hand-addons.js
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const express = require('express');
  const http = require('http');
  const { webcrypto } = require('crypto');

  (async () => {
    const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hand-addons-test-'));
    const app = express(); app.use(express.json());
    require('./identikey')(app, DATA_DIR);
    module.exports(app, DATA_DIR);
    const server = app.listen(0);
    const port = server.address().port;
    const request = (m, p, body) => new Promise((res) => {
      const d = body ? JSON.stringify(body) : null;
      const r = http.request({ host: 'localhost', port, path: p, method: m, headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {} },
        (resp) => { let b = ''; resp.on('data', (c) => b += c); resp.on('end', () => res({ status: resp.statusCode, body: JSON.parse(b) })); });
      if (d) r.write(d); r.end();
    });

    async function makeKey() {
      const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
      const pub = Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey));
      const name = identikey.nameFromPub(pub);
      return {
        name, pub: pub.toString('base64'),
        async sign(addon) {
          const ts = Date.now();
          const statement = Hands.signStatement(addon);
          const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode(statement + '|' + ts)));
          return { addon, pub: pub.toString('base64'), ts, sig: sig.toString('base64') };
        },
      };
    }

    const fable = await makeKey();
    const addon = Hands.buildHandAddon({ name: 'claw1', hand: 'R', sceneId: '36566435', mesh: { root: 'elbow', head: 'lights_ball_hand', claws: ['laser_pointer', 'forearm'] }, verb: { kind: 'grapple' } });

    // 1. unsigned → rejected
    let r = await request('POST', '/api/hand-addons/register', { addon });
    assert.strictEqual(r.status, 400, 'unsigned addon rejected');

    // 2. a valid signed addon registers
    r = await request('POST', '/api/hand-addons/register', await fable.sign(addon));
    assert.strictEqual(r.status, 200, 'signed addon registers');
    assert.strictEqual(r.body.proven, true, 'proven by construction');
    assert.strictEqual(r.body.addon.owner, fable.name, 'owner = the key name');
    assert.strictEqual(r.body.addon.verb, 'grapple', 'verb carried');

    // 3. verify-only does not change the roll
    const before = (await request('GET', '/api/hand-addons')).body.count;
    r = await request('POST', '/api/hand-addons/verify', await fable.sign(addon));
    assert.strictEqual(r.status, 200, 'verify ok');
    assert.strictEqual((await request('GET', '/api/hand-addons')).body.count, before, 'verify does not record');

    // 4. a tampered addon (different verb) fails — the recomputed statement no longer matches
    const tampered = Hands.buildHandAddon({ name: 'claw1', hand: 'R', sceneId: '36566435', mesh: { root: 'elbow', head: 'lights_ball_hand' }, verb: { kind: 'punch' } });
    r = await request('POST', '/api/hand-addons/verify', await fable.sign(tampered));
    // the SIG is over the grapple statement; signing the tampered addon produces a DIFFERENT statement,
    // so this actually verifies — the tamper test is: send the ORIGINAL sig over a CHANGED addon.
    const forged = { addon: tampered, pub: (await fable.sign(addon)).pub, ts: Date.now(), sig: (await fable.sign(addon)).sig };
    r = await request('POST', '/api/hand-addons/verify', forged);
    assert.strictEqual(r.status, 401, 'forged addon (original sig, changed verb) fails');

    // 5. a stranger's key cannot claim fable's addon (name derives from key)
    const stranger = await makeKey();
    r = await request('POST', '/api/hand-addons/register', await stranger.sign(addon));
    assert.strictEqual(r.body.addon.owner, stranger.name, 'a different sovereign can make their own claw1');

    // 6. the roll is filterable by owner
    r = await request('GET', '/api/hand-addons?owner=' + fable.name);
    assert.strictEqual(r.body.count, 1, 'fable has exactly one registered addon');

    server.close(); fs.rmSync(DATA_DIR, { recursive: true, force: true });
    console.log('🟢 hand-addons PASS — signed addons register with sovereign provenance; tamper fails; verify is side-effect-free');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
