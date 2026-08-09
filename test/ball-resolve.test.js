// P2 — nesting balls inside balls, and the three limits a DAG demands.
// rnd/DREAMFORGE-LAYERS-X10.md + rnd/BALL-FORMAT-EXECUTION-ROOT.md
const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const { resolveBall, LIMITS, isHash } = require(path.join(__dirname, '..', 'server', 'services', 'ball-resolve.js'));

const H = (n) => String(n).repeat(64).slice(0, 64).replace(/[^a-f0-9]/g, 'a');
const ball = (objects) => ({ format: 'dreamball/v1', name: 'b', layers: { scene: { objects } } });
const leaf = (prim) => ({ prim: prim || 'cube', p: [0, 0, 0] });
const ref = (h) => ({ prim: 'ball', ref: h });

test('a flat ball resolves to its own objects', () => {
  const r = resolveBall(ball([leaf(), leaf('sphere')]), () => null);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.objects.length, 2);
  assert.strictEqual(r.stats.refs, 0);
});

test('a nested ball flattens its child objects and records depth', () => {
  const childHash = H('1');
  const store = { [childHash]: ball([leaf('cone'), leaf('torus')]) };
  const r = resolveBall(ball([leaf(), ref(childHash)]), (h) => store[h]);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.objects.length, 3, 'parent leaf + two child leaves');
  assert.strictEqual(r.stats.maxDepth, 1);
  assert.strictEqual(r.stats.refs, 1);
});

/* THE TEST THAT CATCHES A LAZY IMPLEMENTATION. A global visited-set would call this a
 * repeat and reject it — but a diamond is legal and is exactly the case we want, because
 * it is ten vessels sharing one hull (VESSEL-RND.md). Only an ancestor-path repeat is a
 * cycle. If someone "simplifies" the walker to a Set, this test fails loudly. */
test('a DIAMOND is legal — the same child reached by two paths is not a cycle', () => {
  const d = H('d'), b = H('b'), c = H('c');
  const store = {
    [d]: ball([leaf('plane')]),
    [b]: ball([ref(d)]),
    [c]: ball([ref(d)]),
  };
  const r = resolveBall(ball([ref(b), ref(c)]), (h) => store[h]);
  assert.strictEqual(r.ok, true, r.why);
  assert.strictEqual(r.objects.length, 2, 'the shared child resolves once per path');
});

test('a direct cycle is refused', () => {
  const a = H('a');
  const store = {}; store[a] = ball([ref(a)]);
  const r = resolveBall(ball([ref(a)]), (h) => store[h]);
  assert.strictEqual(r.ok, false);
  assert.match(r.why, /cycle/);
});

test('an indirect cycle a->b->a is refused', () => {
  const a = H('a'), b = H('b');
  const store = { [a]: ball([ref(b)]), [b]: ball([ref(a)]) };
  const r = resolveBall(ball([ref(a)]), (h) => store[h]);
  assert.strictEqual(r.ok, false);
  assert.match(r.why, /cycle/);
});

test('depth beyond the cap is refused', () => {
  // build a chain longer than MAX_DEPTH
  const store = {}; let prev = null;
  for (let i = 0; i < LIMITS.MAX_DEPTH + 3; i++) {
    const h = H(String(i % 10));
    const hh = (h.slice(0, 60) + String(i).padStart(4, '0')).slice(0, 64).toLowerCase().replace(/[^a-f0-9]/g, 'a');
    store[hh] = prev ? ball([ref(prev)]) : ball([leaf()]);
    prev = hh;
  }
  const r = resolveBall(ball([ref(prev)]), (h) => store[h]);
  assert.strictEqual(r.ok, false);
  assert.match(r.why, /depth/);
});

/* The expansion cap must catch a WIDE, SHALLOW bomb — depth alone would pass it and the
 * graph is perfectly acyclic, so neither of the other two limits helps. */
test('a wide shallow fan-out is refused by the expansion cap, not by depth or cycles', () => {
  const childHash = H('e');
  const fat = ball(new Array(300).fill(0).map(() => leaf()));
  const store = { [childHash]: fat };
  const root = ball(new Array(20).fill(0).map(() => ref(childHash)));   // 20 x 300 = 6000 > MAX_NODES
  const r = resolveBall(root, (h) => store[h], { MAX_REFS: 1000 });
  assert.strictEqual(r.ok, false);
  assert.match(r.why, /expansion/);
  assert.ok(r.stats.maxDepth <= 1, 'shallow — depth was never the thing that stopped it');
});

test('a missing child is reported, never silently skipped', () => {
  const missing = H('9');
  const r = resolveBall(ball([leaf(), ref(missing)]), () => null);
  assert.strictEqual(r.ok, false);
  assert.match(r.why, /missing child/);
  assert.strictEqual(r.stats.missing.length, 1);
});

test('a ref that is not a sha256 is refused', () => {
  const r = resolveBall(ball([{ prim: 'ball', ref: '../../etc/passwd' }]), () => ball([leaf()]));
  assert.strictEqual(r.ok, false);
  assert.match(r.why, /sha256/);
});

test('isHash accepts only a full 64-char hex digest', () => {
  assert.strictEqual(isHash('b2897fdb4ae2d09fb56671042cca79faf08bf41b4b0a92bb83454464a0baa6d5'), true);
  assert.strictEqual(isHash('b2897fdb4ae2'), false, 'the short display form is not a ref');
  assert.strictEqual(isHash(''), false);
  assert.strictEqual(isHash(null), false);
});

test('a malformed root does not throw', () => {
  assert.doesNotThrow(() => resolveBall(null, () => null));
  assert.strictEqual(resolveBall(null, () => null).ok, false);
  assert.strictEqual(resolveBall({}, () => null).ok, false);
});
