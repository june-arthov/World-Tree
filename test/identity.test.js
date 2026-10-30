'use strict';
/* identity.test.js — Phase A spine: the pure did:key helpers + signed verify that the store's
 * server account layer depends on. Hermetic — no HTTP, no live server. */
const { test } = require('node:test');
const assert = require('node:assert');
const { webcrypto } = require('crypto');

const { didFromRaw, pubFromDid, canon, digestOf, verify } = require('../server/services/identity');

async function makeDid() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const raw = new Uint8Array(await webcrypto.subtle.exportKey('raw', kp.publicKey));
  return { kp, raw, did: didFromRaw(raw) };
}

test('did:key round-trips through pubFromDid', async () => {
  const { raw, did } = await makeDid();
  assert.ok(did.startsWith('did:key:z6Mk'), 'ed25519 did:key uses the z6Mk base58 prefix');
  assert.deepStrictEqual(pubFromDid(did), Buffer.from(raw), 'pubFromDid recovers the raw 32 bytes');
});

test('canon is sorted and deterministic (the digest convention)', () => {
  assert.strictEqual(canon({ b: 1, a: 2 }), canon({ a: 2, b: 1 }), 'key order does not matter');
  assert.strictEqual(canon({ a: [1, { c: 3, b: 2 }] }), '{"a":[1,{"b":2,"c":3}]}', 'recursive sorted');
});

test('verify accepts a valid signature and rejects a tampered document', async () => {
  const { kp, did } = await makeDid();
  const doc = { did, handle: 'maker' };
  const d = await digestOf(doc);
  const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, d));
  const ok = await verify(did, doc, sig.toString('base64'));
  assert.strictEqual(ok.ok, true, 'valid signature verifies');
  const bad = await verify(did, { did, handle: 'HACKED' }, sig.toString('base64'));
  assert.strictEqual(bad.ok, false, 'tampered document does not verify');
});

test('verify rejects a foreign key and a short signature', async () => {
  const { kp, did } = await makeDid();
  const other = await makeDid();
  const doc = { did, handle: 'maker' };
  const d = await digestOf(doc);
  const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, d));
  const foreign = await verify(other.did, doc, sig.toString('base64'));
  assert.strictEqual(foreign.ok, false, 'a signature does not verify against a different key');
  const short = await verify(did, doc, Buffer.from('AAAA').toString('base64'));
  assert.strictEqual(short.ok, false, 'a short signature is rejected');
});
