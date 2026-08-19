'use strict';
/* spawn-mark.test.js — the two properties that make a mark a mark rather than a setting.
 * Exercised over HTTP against the live server, because the invariant lives in the route. */
const test = require('node:test');
const assert = require('node:assert');

const BASE = 'http://127.0.0.1:3000/api/dreamfield/spawn';
const post = (body) => fetch(BASE, { method: 'POST',
  headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  .then(async (r) => ({ status: r.status, json: await r.json() }));

test('a mark is written ONCE per key — the second attempt is refused', async () => {
  /* field-helm.js: "Once per key: a mark is the FIRST entry". If marks were mutable they would
   * be a preference, and "where you entered space" would stop meaning anything. */
  const wt1 = 'wt1test-' + process.pid + '-once';
  const a = await post({ wt1, shell: 'low-orbit', bearing: 90 });
  assert.strictEqual(a.status, 200, 'first mark is accepted');

  const b = await post({ wt1, shell: 'somewhere-else', bearing: 270 });
  assert.strictEqual(b.status, 409, 'the second is refused, not silently applied');
  assert.strictEqual(b.json.mark.shell, 'low-orbit', 'and the ORIGINAL survives');
  assert.strictEqual(b.json.mark.bearing, 90);
});

test('an unsigned mark is stored as CLAIMED, never dressed as verified', async () => {
  /* Anyone can POST a key they do not hold. The record must say how the claim was established —
   * the same rule as presence `provenBy`, where one field doing two jobs lied in both directions. */
  const wt1 = 'wt1test-' + process.pid + '-claim';
  const r = await post({ wt1, shell: 'low-orbit' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.json.mark.verified, false, 'no signature means NOT verified');
  assert.match(r.json.mark.verifyWhy, /CLAIMED/i, 'and it says so in words, not just a flag');
});

test('a bad signature is rejected rather than ignored', async () => {
  const wt1 = 'wt1test-' + process.pid + '-badsig';
  const r = await post({ wt1, shell: 'low-orbit',
    pub: Buffer.alloc(32).toString('base64'), ts: Date.now(), sig: Buffer.alloc(64).toString('base64') });
  assert.strictEqual(r.json.mark.verified, false);
  assert.match(r.json.mark.verifyWhy, /REJECTED|verify/i, 'a failed proof is reported, not skipped');
});

test('bearing is normalised into a compass, not stored raw', async () => {
  const wt1 = 'wt1test-' + process.pid + '-brg';
  const r = await post({ wt1, bearing: 417 });
  assert.strictEqual(r.json.mark.bearing, 57, '417 degrees is 57 degrees');
});

test('a key with no mark is 404, not an empty guess', async () => {
  const r = await fetch(BASE + '?wt1=wt1-nobody-here-at-all');
  assert.strictEqual(r.status, 404);
});

test('a stale signature is refused — a captured one must expire', async () => {
  /* devterm3's skrolls bounds ts skew to 5 minutes. My first pass had NO window, so a captured
   * signature was valid forever. Convention credit: server/services/skrolls.js. */
  const wt1 = 'wt1test-' + process.pid + '-stale';
  const r = await post({ wt1, shell: 'low-orbit',
    pub: Buffer.alloc(32).toString('base64'), sig: Buffer.alloc(64).toString('base64'),
    ts: Date.now() - 20 * 60000 });
  assert.strictEqual(r.json.mark.verified, false);
  assert.match(r.json.mark.verifyWhy, /stale/i, 'and it says the reason was staleness');
});
