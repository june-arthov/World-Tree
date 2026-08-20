'use strict';
/* spawn-mark.test.js — the properties that make a mark a mark rather than a setting.
 * Exercised over HTTP because the invariant lives in the route, not in a pure function.
 *
 * TWO SELF-INFLICTED OUTAGES LIVE IN THIS FILE'S HISTORY, both from trying to make it safe:
 *
 *  1. The first version called fetch() with NO timeout. With the server mid-restart the calls
 *     never settled, `node --test` waited forever, and `npm run gate` — the pre-commit hook
 *     every agent on this box runs — HUNG, blocking all three of us from committing anything.
 *     A test that can hang the toolchain is worse than the bug it was written to catch.
 *  2. The second version fixed that with a TOP-LEVEL AWAIT, which silently turned this into an
 *     ES module and broke `require` on line 4. The fix broke the file a different way.
 *
 * So: CommonJS, no top-level await, every call bounded by an AbortSignal, and each test asks
 * alive() first and skips itself if nothing is listening. A skipped test says "not measured";
 * a hung one says nothing and takes the toolchain down with it.
 */
const test = require('node:test');
const assert = require('node:assert');

const BASE = 'http://127.0.0.1:3000/api/dreamfield/spawn';
const T = (ms) => (AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

async function alive(t) {
  try {
    const r = await fetch('http://127.0.0.1:3000/api/health', { signal: T(4000) });
    if (r.ok) return true;
  } catch (e) { /* nothing listening */ }
  t.skip('server not listening on :3000 — these exercise the live route');
  return false;
}

const post = (body) => fetch(BASE, { method: 'POST', signal: T(8000),
  headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  .then(async (r) => ({ status: r.status, json: await r.json() }));

const uniq = (tag) => 'wt1test-' + process.pid + '-' + tag + '-' + Math.floor(Date.now() / 1000);

test('a mark is written ONCE per key — the second attempt is refused', async (t) => {
  if (!await alive(t)) return;
  /* field-helm.js: "Once per key: a mark is the FIRST entry". A mutable mark would be a
   * preference, and "where you entered space" would stop meaning anything. */
  const wt1 = uniq('once');
  const a = await post({ wt1, shell: 'low-orbit', bearing: 90 });
  assert.strictEqual(a.status, 200, 'first mark accepted');

  const b = await post({ wt1, shell: 'somewhere-else', bearing: 270 });
  assert.strictEqual(b.status, 409, 'second refused, not silently applied');
  assert.strictEqual(b.json.mark.shell, 'low-orbit', 'and the ORIGINAL survives');
  assert.strictEqual(b.json.mark.bearing, 90);
});

test('an unsigned mark is stored as CLAIMED, never dressed as verified', async (t) => {
  if (!await alive(t)) return;
  const r = await post({ wt1: uniq('claim'), shell: 'low-orbit' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.json.mark.verified, false, 'no signature means NOT verified');
  assert.match(r.json.mark.verifyWhy, /CLAIMED/i, 'and it says so in words, not just a flag');
});

test('a bad signature is REJECTED rather than ignored', async (t) => {
  if (!await alive(t)) return;
  const r = await post({ wt1: uniq('badsig'), shell: 'low-orbit',
    pub: Buffer.alloc(32).toString('base64'), ts: Date.now(),
    sig: Buffer.alloc(64).toString('base64') });
  assert.strictEqual(r.json.mark.verified, false);
  assert.match(r.json.mark.verifyWhy, /REJECTED|verify/i, 'a failed proof is reported, not skipped');
});

test('a stale signature is refused — a captured one must expire', async (t) => {
  if (!await alive(t)) return;
  // devterm3's skrolls bounds ts skew to 5 minutes; my first pass had no window at all
  const r = await post({ wt1: uniq('stale'), shell: 'low-orbit',
    pub: Buffer.alloc(32).toString('base64'), sig: Buffer.alloc(64).toString('base64'),
    ts: Date.now() - 20 * 60000 });
  assert.strictEqual(r.json.mark.verified, false);
  assert.match(r.json.mark.verifyWhy, /stale/i, 'and staleness is named as the reason');
});

test('bearing is normalised into a compass, not stored raw', async (t) => {
  if (!await alive(t)) return;
  const r = await post({ wt1: uniq('brg'), bearing: 417 });
  assert.strictEqual(r.json.mark.bearing, 57, '417 degrees is 57 degrees');
});

test('a key with no mark is 404, not an empty guess', async (t) => {
  if (!await alive(t)) return;
  const r = await fetch(BASE + '?wt1=wt1-nobody-here-at-all', { signal: T(8000) });
  assert.strictEqual(r.status, 404);
});
