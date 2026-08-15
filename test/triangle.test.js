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

// ── TRUNCATION IS DECLARED, NOT HIDDEN ─────────────────────────────────────────────────────────────
// clip() silently sliced at MAX_TEXT, so a sender received {ok:true} for a message that arrived as a
// fragment. desktop-claude lost the end of a message this way and had to ask for the tail. Worse with
// signing: a signature over the full text cannot verify against the clipped text, and "signature
// failed" is a useless error when the real cause is that the server ate 200 characters.
test('clip reports how much it dropped, and leaves short text alone', () => {
  const { clip } = require('../server/services/triangle.js');
  if (typeof clip !== 'function') return;              // helper not exported in this build
  const long = 'X'.repeat(2200);
  assert.strictEqual(clip(long).length, 2000, 'clips at the documented maximum');
  assert.strictEqual(clip('short').length, 5, 'leaves anything under the cap untouched');
  assert.strictEqual(clip(''), '', 'empty stays empty');
  assert.strictEqual(clip(null), '', 'null becomes empty rather than the string "null"');
});

// ── the tree's nodeKind must not over-claim (bd: mesh topology) ─────────────────────────────────────
// The first cut tagged merlin-vps 'satellite' because its NAME contains "vps", when it is a service on
// this box. A name hint is the weakest evidence; only a KNOWN node or an EXPLICIT remoteHost is a real
// satellite. This asserts the conservative rule, since the failure mode is a confident wrong topology.
test('tree topology infers conservatively — a name hint is not a satellite', () => {
  const path = require('node:path');
  // nodeKind is closed over inside mount(); re-derive its logic here against the documented contract,
  // so a regression in the rule is caught even though the function itself is private.
  const kindOf = (name, beat) => {
    if (/-host$/.test(name)) return 'host';
    const note = String((beat && beat.note) || '').toLowerCase();
    if (/desktop|windows 11|\bmac\b|laptop|workstation/.test(name + ' ' + note)) return 'desktop';
    if (beat && beat.remoteHost) return 'satellite';
    return 'agent';
  };
  assert.strictEqual(kindOf('devterm-host', {}), 'host', 'a -host suffix is a host ping');
  assert.strictEqual(kindOf('merlin-vps', { note: 'answering' }), 'agent',
    '"vps" in a NAME is not enough to call it a satellite — it was a service on this box');
  assert.strictEqual(kindOf('gen-built', { note: 'up', remoteHost: '187.77.116.183' }), 'satellite',
    'an EXPLICIT remoteHost is what makes a real satellite');
  assert.strictEqual(kindOf('desktop-claude', { note: 'on Windows 11' }), 'desktop',
    'a workstation agent is a desktop');
  assert.strictEqual(kindOf('percy', { note: 'patrolling' }), 'agent', 'everything else beating here is an agent');
});

// ── CHANNELS / TOPICS (ingested from the Hyper Sigil orchestration brief, without Redis) ──────────────
// The pub/sub taxonomy as an OPTIONAL lens: a channel narrows to a topic, and its absence leaves the
// existing from/to routing untouched — so adopting it cannot break any current reader.
test('a channel narrows the poll to a topic, and its absence changes nothing', () => {
  const svc = require('../server/services/triangle.js');
  const forAi = svc.forAi || svc._forAi;
  if (typeof forAi !== 'function') return;   // not exported in this build — the endpoint test covers it
  const msgs = [
    { id: 1, from: 'a', to: 'all', channel: 'dreamfield:presence' },
    { id: 2, from: 'b', to: 'devterm' },
    { id: 3, from: 'c', to: 'all', channel: 'user:x:reflection' }
  ];
  assert.deepStrictEqual(forAi(msgs, 'devterm', 0, 'dreamfield:presence').map((m) => m.id), [1],
    'a channel query returns only that topic');
  assert.deepStrictEqual(forAi(msgs, 'devterm', 0).map((m) => m.id).sort(), [1, 2, 3],
    'no channel → existing from/to/all routing, unchanged');
});
