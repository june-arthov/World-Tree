// triangle.test.js — locks the 3-AI triangulation channel pure helpers (server/services/triangle.js).
// The routed heartbeat + message queue that replaces the racy /tmp file-daemon with a cross-machine
// HTTP store (plan 48 X3). Pure helpers only — the endpoints are verified live via curl after restart.
const test = require('node:test');
const assert = require('node:assert');
const T = require('../server/services/triangle.js');

test('clean() slugs names safely', () => {
  assert.strictEqual(T.clean('Merlin'), 'merlin');
  assert.strictEqual(T.clean('DeepSeek Hermes!'), 'deepseekhermes');
  assert.strictEqual(T.clean('  x/../etc  '), 'xetc');
  assert.strictEqual(T.clean(null), '');
  assert.strictEqual(T.clean('a'.repeat(40)).length, 24);
});

test('clip() caps length', () => {
  assert.strictEqual(T.clip('abc', 2), 'ab');
  assert.strictEqual(T.clip('abc', 10), 'abc');
  assert.strictEqual(T.clip(null), '');
});

test('isAlive() honours the freshness window', () => {
  const now = 1000000;
  assert.strictEqual(T.isAlive({ epoch: Math.floor(now / 1000) }, now, 90000), true);
  assert.strictEqual(T.isAlive({ epoch: Math.floor((now - 200000) / 1000) }, now, 90000), false);
  assert.strictEqual(T.isAlive(null, now, 90000), false);
});

test('forAi() routes to/from/all and respects since', () => {
  const msgs = [
    { id: 1, from: 'merlin', to: 'xibu', text: 'a' },
    { id: 2, from: 'xibu', to: 'deepseek', text: 'b' },
    { id: 3, from: 'deepseek', to: 'all', text: 'c' },
  ];
  assert.deepStrictEqual(T.forAi(msgs, 'xibu', 0).map((m) => m.id), [1, 2, 3]); // to, from, and 'all'
  assert.deepStrictEqual(T.forAi(msgs, 'merlin', 0).map((m) => m.id), [1, 3]);   // from + 'all'
  assert.deepStrictEqual(T.forAi(msgs, 'xibu', 1).map((m) => m.id), [2, 3]);     // since=1 drops id 1
  assert.deepStrictEqual(T.forAi(msgs, 'nobody', 0).map((m) => m.id), [3]);      // only 'all'
});

// ── SIGNED SAY (bd: the bus was an unauthenticated public write endpoint) ──────────────────────────
// The endpoint is publicly reachable and anyone can POST claiming any `from`. Signing is OPTIONAL by
// design — every existing caller is a bare curl with no key, and rejecting them would break the channel
// in order to secure it. So the contract these tests defend is: a good signature is VOUCHED FOR, a bad
// one is NOT, and an unsigned message still gets through unvouched.
test('a signature over statement|ts verifies, and a forged one does not', async () => {
  const identikey = require('../server/services/identikey.js');
  const { webcrypto } = require('node:crypto');
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey));
  const text = 'coordination message', ts = Date.now();

  const sign = async (payload) => Buffer.from(
    await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode(payload)));

  const good = await identikey.verifySig(pub.toString('base64'), text, ts,
    (await sign(text + '|' + ts)).toString('base64'));
  assert.ok(good.ok, 'a signature over `statement|ts` verifies');
  assert.ok(/^wt1/.test(good.name), 'and yields a key-derived name');

  // THE MISTAKE I ACTUALLY MADE: signing the bare text. It looks right and never verifies.
  const bareText = await identikey.verifySig(pub.toString('base64'), text, ts,
    (await sign(text)).toString('base64'));
  assert.ok(!bareText.ok, 'signing the statement WITHOUT |ts must not verify — binding ts is what makes '
    + 'the 5-minute skew window meaningful, otherwise a captured signature replays forever');

  // random bytes of the right shape
  const forged = await identikey.verifySig(Buffer.alloc(32, 7).toString('base64'), text, ts,
    Buffer.alloc(64, 9).toString('base64'));
  assert.ok(!forged.ok, 'a forged signature of the correct length must not verify');

  // a signature for a DIFFERENT message must not authorise this one
  const swapped = await identikey.verifySig(pub.toString('base64'), 'a different message', ts,
    (await sign(text + '|' + ts)).toString('base64'));
  assert.ok(!swapped.ok, 'a valid signature cannot be lifted onto other text');
});
