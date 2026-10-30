'use strict';
/* catalog.test.js — Phase B: the server catalog stores signed listings durably and serves them
 * back by id + vendor. Hermetic — exercises the pure crypto + a mounted service over HTTP. */
const { test } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const os = require('os');
const { webcrypto } = require('crypto');

const catalog = require('../server/services/catalog');
const identity = require('../server/services/identity');

async function makeDid() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const raw = new Uint8Array(await webcrypto.subtle.exportKey('raw', kp.publicKey));
  return { kp, raw, did: identity.didFromRaw(raw) };
}
async function sign(kp, obj) {
  const d = await identity.digestOf(obj);
  return Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, d)).toString('base64');
}

// a minimal express-like app shim + a res object that supports both json and status().json()
function makeService() {
  const routes = {};
  const app = { get: (p, h) => { routes['GET ' + p] = h; }, post: (p, h) => { routes['POST ' + p] = h; } };
  catalog(app, path.join(os.tmpdir(), 'catalog-test-' + Date.now() + '-' + Math.random().toString(36).slice(2)));
  function resFor(capture) {
    const res = { json: (j) => capture(200, j), status: (c) => ({ json: (j) => capture(c, j) }) };
    return res;
  }
  return { routes, resFor };
}

test('publish → list → get round-trips a signed listing', async () => {
  const { kp, did } = await makeDid();
  const { routes, resFor } = makeService();
  const listing = { id: 'test-pendant', title: 'Test Pendant', price: 99, currency: 'USD', category: 'pendant', weight_grams: 4.5, owner: did };
  const ts = Date.now();
  const sig = await sign(kp, { did, listing, ts });

  const publish = await new Promise((resolve) => routes['POST /api/catalog/publish']({ body: { did, listing, ts, sig } }, resFor((status, json) => resolve({ status, json }))));
  assert.strictEqual(publish.status, 200, 'publish succeeds');
  assert.strictEqual(publish.json.success, true, 'publish returns success');

  const list = await new Promise((resolve) => routes['GET /api/catalog']({ query: {} }, { json: resolve }));
  assert.strictEqual(list.count, 1, 'one listing in the catalog');
  assert.strictEqual(list.listings[0].id, 'test-pendant', 'listing id round-trips');
  assert.strictEqual(list.listings[0].owner, did, 'owner is the signing did');

  const get = await new Promise((resolve) => routes['GET /api/catalog/:id']({ params: { id: 'test-pendant' } }, { json: resolve }));
  assert.strictEqual(get.listing.title, 'Test Pendant', 'single-listing get works');
});

test('a tampered publish (foreign did) is rejected', async () => {
  const a = await makeDid();
  const b = await makeDid();
  const { routes, resFor } = makeService();
  const listing = { id: 'stolen', title: 'Not Mine', price: 1, currency: 'USD', weight_grams: 1 };
  const ts = Date.now();
  const sig = await sign(b.kp, { did: a.did, listing, ts });   // b signs a doc claiming a's did
  const out = await new Promise((resolve) => routes['POST /api/catalog/publish']({ body: { did: a.did, listing, ts, sig } }, resFor((status, json) => resolve({ status, json }))));
  assert.strictEqual(out.status, 401, 'a signature from a foreign key is rejected');
});
