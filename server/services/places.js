'use strict';
/* places.js — 🗺 the ATLAS: a registry of planted places (scapes at GPS points) — the data source
 * field-spatial.nearest / mixture have been waiting for. Each place is a node at a GPS address (the
 * golden-thread ADDRESS contract), resolvable to a field position via gpsToField on read. The near
 * endpoint answers "what's within reach" through the REAL spatial primitives — computed, not guessed.
 *
 *   GET  /api/places/near?lat=&lon=&radiusKm=   -> { places:[{...,km,field}], mixture:{total,classes} }
 *   POST /api/places/plant  { pub, name, statement={place}, ts, sig }  -> plant (owner-only, signed)
 *   GET  /api/places                            -> the atlas roll
 *
 * Places are the field-spatial P4 data source (the missing atlas) AND the field-resolve `ctx.places`
 * lookup for anchors — one registry, one source of truth.
 */
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');
const fieldSpatial = require('../../public/dreamfield1/field-spatial.js');

const MAX_PLACES = 500;
const CLEAN_ID = (s) => String(s == null ? '' : s).replace(/[^a-z0-9_-]/g, '').slice(0, 64);
const KINDS = ['scape', 'landmark', 'vm', 'gps'];

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'places.json');
  let places = [];
  try { places = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { places = []; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(places, null, 2)); } catch (e) {} }

  async function verified(b) {
    if (!b || !b.pub || !b.name || !b.sig || !b.statement || typeof b.ts !== 'number') return { ok: false, status: 400, why: 'pub, name, statement, ts, sig required' };
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return { ok: false, status: 400, why: 'stale (ts skew > 5m)' };
    const v = await identikey.verifySig(b.pub, b.statement, b.ts, b.sig);
    if (!v.ok) return { ok: false, status: 401, why: 'signature did not verify: ' + (v.why || '') };
    if (b.name !== v.name) return { ok: false, status: 400, why: 'name does not derive from key' };
    return { ok: true, name: v.name };
  }
  const parse = (raw) => { try { return JSON.parse(raw); } catch (e) { return null; } };

  app.post('/api/places/plant', async (req, res) => {
    const b = req.body || {};
    const v = await verified(b);
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    const stmt = parse(b.statement);
    if (!stmt || !stmt.label) return res.status(400).json({ error: 'statement must be JSON {"label":"...","lat":..,"lon":..,"altKm":0,"kind":"scape"}' });
    const lat = Number(stmt.lat), lon = Number(stmt.lon);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) return res.status(400).json({ error: 'lat ∈ [-90,90]' });
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) return res.status(400).json({ error: 'lon ∈ [-180,180]' });
    const altKm = Number.isFinite(Number(stmt.altKm)) ? Math.max(-100, Math.min(1e6, Number(stmt.altKm))) : 0;
    const kind = KINDS.indexOf(CLEAN_ID(stmt.kind)) >= 0 ? CLEAN_ID(stmt.kind) : 'gps';
    const label = String(stmt.label).slice(0, 64);
    const id = CLEAN_ID(label) || ('place-' + v.name.slice(0, 16));

    let rec = places.find((p) => p.owner === v.name && p.id === id);
    const now = new Date().toISOString();
    if (rec) { rec.lat = lat; rec.lon = lon; rec.altKm = altKm; rec.kind = kind; rec.label = label; rec.plantedAt = now; }
    else {
      if (places.length >= MAX_PLACES) return res.status(429).json({ error: 'atlas full (' + MAX_PLACES + ' places)' });
      rec = { id, label, lat, lon, altKm, kind, owner: v.name, plantedAt: now };
      places.push(rec);
    }
    save();
    res.json({ success: true, place: rec });
  });

  app.get('/api/places/near', (req, res) => {
    const lat = Number(req.query.lat), lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) return res.status(400).json({ error: 'lat ∈ [-90,90], lon ∈ [-180,180]' });
    const radiusKm = Math.max(1, Math.min(20000, Number(req.query.radiusKm) || 100));
    const near = fieldSpatial.nearest(places, lat, lon, radiusKm);
    const mix = fieldSpatial.mixture(places, lat, lon, radiusKm, (p) => p.kind || 'gps');
    res.json({
      success: true, lat, lon, radiusKm, count: near.length,
      places: near.map((r) => Object.assign({}, r.place, { km: r.km, field: fieldSpatial.gpsToField(r.place.lat, r.place.lon, r.place.altKm || 0) })),
      mixture: { total: mix.total, classes: mix.classes }
    });
  });

  app.get('/api/places', (req, res) => {
    res.json({ success: true, count: places.length, places: places.slice(-200) });
  });

  console.log('[places] /api/places ready — ' + places.length + ' place(s)');
};

// self-test: node server/services/places.js
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const express = require('express');
  const http = require('http');

  (async () => {
    const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'places-test-'));
    const app = express();
    app.use(express.json());
    require('./identikey')(app, DATA_DIR);
    module.exports(app, DATA_DIR);
    const server = app.listen(0);
    const port = server.address().port;

    const request = (method, p, body) => new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : null;
      const r = http.request({ host: 'localhost', port, path: p, method, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} },
        (resp) => { let d = ''; resp.on('data', (c) => d += c); resp.on('end', () => resolve({ status: resp.statusCode, body: JSON.parse(d) })); });
      if (data) r.write(data); r.end();
    });

    const { webcrypto } = require('crypto');
    async function makeKey() {
      const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
      const pub = Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey));
      const name = identikey.nameFromPub(pub);
      async function sign(statement) {
        const ts = Date.now();
        const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode(statement + '|' + ts)));
        return { pub: pub.toString('base64'), name, statement, ts, sig: sig.toString('base64') };
      }
      return { name, sign };
    }

    const owner = await makeKey();
    await request('POST', '/api/identikey/announce', await owner.sign('hi'));

    // plant two places: a scape in London, a landmark in Paris
    let r = await request('POST', '/api/places/plant', await owner.sign(JSON.stringify({ label: 'London Scape', lat: 51.5074, lon: -0.1278, kind: 'scape' })));
    assert.strictEqual(r.status, 200, 'plant London ok');
    r = await request('POST', '/api/places/plant', await owner.sign(JSON.stringify({ label: 'Paris Landmark', lat: 48.8566, lon: 2.3522, kind: 'landmark' })));
    assert.strictEqual(r.status, 200, 'plant Paris ok');

    // a bad lat is rejected
    r = await request('POST', '/api/places/plant', await owner.sign(JSON.stringify({ label: 'Bad', lat: 999, lon: 0 })));
    assert.strictEqual(r.status, 400, 'lat out of range rejected');

    // near London (100 km) -> London only (Paris is ~344 km away)
    r = await request('GET', '/api/places/near?lat=51.5074&lon=-0.1278&radiusKm=100');
    assert.strictEqual(r.status, 200, 'near ok');
    assert.strictEqual(r.body.count, 1, 'London is in reach, Paris is not');
    assert.strictEqual(r.body.places[0].label, 'London Scape', 'the nearest place is London');
    assert.ok(typeof r.body.places[0].field.x === 'number', 'a field position is computed (gpsToField)');

    // near London (1000 km) -> both, London first
    r = await request('GET', '/api/places/near?lat=51.5074&lon=-0.1278&radiusKm=1000');
    assert.strictEqual(r.body.count, 2, 'both places in a 1000 km reach');
    assert.strictEqual(r.body.mixture.classes.scape.count, 1, 'mixture: one scape');
    assert.strictEqual(r.body.mixture.classes.landmark.count, 1, 'mixture: one landmark');

    // atlas roll
    r = await request('GET', '/api/places');
    assert.strictEqual(r.body.count, 2, 'the atlas has both places');

    server.close();
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
    console.log('🟢 places PASS — the atlas: signed planting, nearest + mixture over GPS, field positions computed');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
