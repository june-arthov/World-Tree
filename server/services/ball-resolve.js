'use strict';
/* ball-resolve.js — walk a nested dreamball safely.
 *
 * P2 of rnd/DREAMFORGE-LAYERS-X10.md. A ball may now contain other balls via the noun
 * {prim:"ball", ref:"<sha256>"}, which turns a flat object list into a DAG. A DAG demands
 * three limits that containment never did, and rnd/BALL-FORMAT-EXECUTION-ROOT.md insists
 * they ship in the SAME COMMIT as the noun — nesting without them is a denial-of-service,
 * not a feature with a known issue.
 *
 * ─── THE THREE LIMITS, AND WHY EACH IS SHAPED THE WAY IT IS ──────────────────────────
 *
 * 1. DEPTH — a chain a→b→c→… is unbounded recursion in any naive renderer. Capped.
 *
 * 2. CYCLES — a→b→a never terminates. Detected by tracking the ANCESTOR PATH, not a
 *    global visited-set, and the distinction is load-bearing:
 *
 *        a ─┬─> b ─┐
 *           └─> c ─┴─> d        d appears twice. This is a DIAMOND, and it is LEGAL.
 *
 *    A global visited-set would reject that as a repeat — and a diamond is exactly the
 *    case we most want, because it is ten vessels sharing one hull (VESSEL-RND.md). Only
 *    a ref appearing inside its own ancestor chain is a cycle. Path-based, therefore.
 *
 * 3. EXPANSION — the hash-linked equivalent of a zip bomb: a 1 KB manifest whose children
 *    fan out to millions of nodes. Depth alone does not stop it (a wide, shallow tree is
 *    still a bomb), and cycle detection does not stop it (the graph is acyclic). So nodes
 *    are counted GLOBALLY across the whole resolution — the one place a global counter is
 *    correct, precisely because it is measuring total work rather than repetition.
 *
 * Pure and node-testable: resolution takes a `fetch(ref) -> ball | null` callback, so the
 * caller decides where balls come from and the walker never touches the network or disk.
 *
 *   const { resolveBall, LIMITS } = require('./ball-resolve');
 *   const r = resolveBall(rootBall, (ref) => store[ref]);
 *   r.ok, r.objects, r.stats, r.why
 */

const LIMITS = {
  MAX_DEPTH: 8,       // project -> milestone -> task is 3; 8 is generous without being unbounded
  MAX_NODES: 2000,    // total resolved objects across the ENTIRE tree
  MAX_REFS: 500,      // total ball-refs followed, so a wide fan-out cannot grind
};

const isHash = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/i.test(s);

/* Walk a ball, following {prim:"ball", ref} nouns, returning the flattened object list.
 * Never throws on malformed input — returns { ok:false, why } so a caller can report
 * rather than crash. A missing child is a REPORTED failure, not a silent omission: a ball
 * that quietly renders without the parts it declared is worse than one that says it cannot. */
function resolveBall(root, fetchRef, opts) {
  const L = Object.assign({}, LIMITS, opts || {});
  const stats = { nodes: 0, refs: 0, maxDepth: 0, missing: [] };

  if (!root || typeof root !== 'object') return { ok: false, why: 'root is not an object', stats };

  const out = [];

  function walk(ball, ancestors, depth) {
    if (depth > L.MAX_DEPTH) return { ok: false, why: 'depth > ' + L.MAX_DEPTH + ' (nesting too deep)' };
    if (depth > stats.maxDepth) stats.maxDepth = depth;

    const objs = ball && ball.layers && ball.layers.scene && ball.layers.scene.objects;
    if (!Array.isArray(objs)) return { ok: false, why: 'layers.scene.objects missing at depth ' + depth };

    for (const o of objs) {
      if (!o || typeof o !== 'object') return { ok: false, why: 'bad object at depth ' + depth };

      if (o.prim !== 'ball') {
        // an ordinary leaf — count it toward the global expansion budget
        if (++stats.nodes > L.MAX_NODES) return { ok: false, why: 'expansion > ' + L.MAX_NODES + ' nodes' };
        out.push(Object.assign({}, o, { _depth: depth }));
        continue;
      }

      // ── the ball noun ──
      if (!isHash(o.ref)) return { ok: false, why: 'ball ref is not a sha256 hash' };
      if (ancestors.indexOf(o.ref) !== -1) {
        // path-based: this ref is inside its OWN ancestor chain
        return { ok: false, why: 'cycle: ' + o.ref.slice(0, 12) + ' contains itself' };
      }
      if (++stats.refs > L.MAX_REFS) return { ok: false, why: 'followed > ' + L.MAX_REFS + ' refs' };

      let child = null;
      try { child = fetchRef(o.ref); } catch (e) { child = null; }
      if (!child) {
        // reported, never silently skipped
        stats.missing.push(o.ref);
        return { ok: false, why: 'missing child ball ' + o.ref.slice(0, 12) };
      }

      const r = walk(child, ancestors.concat([o.ref]), depth + 1);
      if (!r.ok) return r;
    }
    return { ok: true };
  }

  const res = walk(root, [], 0);
  if (!res.ok) return { ok: false, why: res.why, stats };
  return { ok: true, objects: out, stats };
}

/* Walk a ball's LINEAGE — its ancestry (what it grew from) via layers.lineage.parents.
 * The same three limits as resolveBall (depth / cycle / expansion), applied to the DERIVATION graph
 * rather than the containment graph. One difference: a diamond in the ancestry (two parents sharing
 * one grandparent) is DEDUPED — we want the SET of ancestors, not a re-expansion — so a global
 * seen-set is correct here, where resolveBall deliberately uses the ancestor PATH (a shared hull
 * must be re-rendered for every vessel that wears it). A true cycle (an ancestor that loops into
 * itself) is still reported, via the ancestor path, never silently skipped. */
function walkLineage(root, fetchRef, opts) {
  const L = Object.assign({}, LIMITS, opts || {});
  const stats = { nodes: 0, refs: 0, maxDepth: 0, missing: [] };
  if (!root || typeof root !== 'object') return { ok: false, why: 'root is not an object', stats };
  const seen = {};   // hash -> true: dedupes a shared ancestor (a legal diamond)
  const out = [];

  function visit(ball, ancestors, depth) {
    if (depth > L.MAX_DEPTH) return { ok: false, why: 'lineage depth > ' + L.MAX_DEPTH };
    if (depth > stats.maxDepth) stats.maxDepth = depth;

    const parents = ball && ball.layers && ball.layers.lineage && ball.layers.lineage.parents;
    if (parents == null) return { ok: true };   // a root ball — nothing above it
    if (!Array.isArray(parents)) return { ok: false, why: 'lineage.parents is not an array at depth ' + depth };

    for (const ref of parents) {
      if (!isHash(ref)) return { ok: false, why: 'lineage parent is not a sha256 hash' };
      if (ancestors.indexOf(ref) !== -1) return { ok: false, why: 'lineage cycle: ' + ref.slice(0, 12) + ' contains itself' };
      if (++stats.refs > L.MAX_REFS) return { ok: false, why: 'lineage followed > ' + L.MAX_REFS + ' refs' };
      if (seen[ref]) continue;   // shared ancestor — already walked (a diamond, legal)

      let parent = null;
      try { parent = fetchRef(ref); } catch (e) { parent = null; }
      if (!parent) { stats.missing.push(ref); return { ok: false, why: 'missing lineage ancestor ' + ref.slice(0, 12) }; }

      seen[ref] = true;
      if (++stats.nodes > L.MAX_NODES) return { ok: false, why: 'lineage expansion > ' + L.MAX_NODES + ' nodes' };
      out.push({ hash: ref, name: (parent && parent.name) || null, depth: depth + 1 });

      const r = visit(parent, ancestors.concat([ref]), depth + 1);
      if (!r.ok) return r;
    }
    return { ok: true };
  }

  const res = visit(root, [], 0);
  if (!res.ok) return { ok: false, why: res.why, stats };
  return { ok: true, ancestors: out, stats };
}

module.exports = { resolveBall, walkLineage, LIMITS, isHash };

// ── self-test: node server/services/ball-resolve.js ──
if (require.main === module) {
  const assert = require('assert');
  const h = (c) => String(c).repeat(64);   // a valid sha256-shaped ref

  // resolveBall — a nested ball flattens, a diamond re-expands (shared hull legal)
  const child = { name: 'hull', layers: { scene: { objects: [{ prim: 'cube' }] } } };
  const diamond = { name: 'vessel', layers: { scene: { objects: [{ prim: 'ball', ref: h('e') }, { prim: 'ball', ref: h('e') }] } } };
  const sr = resolveBall(diamond, () => child);
  assert.strictEqual(sr.ok, true, 'resolveBall flattens nested balls');
  assert.strictEqual(sr.objects.length, 2, 'a diamond re-expands the shared hull twice');

  // walkLineage — A → B → D and A → C → D: D is a shared ancestor, deduped
  const A = { name: 'A', layers: { lineage: { parents: [h('b'), h('c')] } } };
  const B = { name: 'B', layers: { lineage: { parents: [h('d')] } } };
  const C = { name: 'C', layers: { lineage: { parents: [h('d')] } } };
  const D = { name: 'D', layers: { lineage: { parents: [] } } };
  const store = { [h('a')]: A, [h('b')]: B, [h('c')]: C, [h('d')]: D };
  const w = walkLineage(A, (ref) => store[ref]);
  assert.strictEqual(w.ok, true, 'lineage resolves');
  assert.strictEqual(w.ancestors.length, 3, 'three ancestors (D deduped)');
  assert.strictEqual(w.ancestors.filter((a) => a.name === 'D').length, 1, 'the shared ancestor appears once');
  assert.ok(w.ancestors.some((a) => a.name === 'B') && w.ancestors.some((a) => a.name === 'C'), 'both parents are ancestors');

  // a true lineage cycle is reported (A → B → A)
  const A2 = { name: 'A', layers: { lineage: { parents: [h('b')] } } };
  const B2 = { name: 'B', layers: { lineage: { parents: [h('a')] } } };
  const store2 = { [h('a')]: A2, [h('b')]: B2 };
  assert.strictEqual(walkLineage(A2, (ref) => store2[ref]).ok, false, 'lineage cycle reported');

  // a missing ancestor is reported, never skipped
  assert.strictEqual(walkLineage({ name: 'A', layers: { lineage: { parents: [h('z')] } } }, () => null).ok, false, 'missing ancestor reported');

  // a root ball (no lineage) resolves to zero ancestors
  assert.strictEqual(walkLineage({ name: 'root', layers: {} }, () => null).ancestors.length, 0, 'a root has no ancestors');

  console.log('🟢 ball-resolve PASS — nested-object walk + lineage walk (diamond-dedup, cycle/missing/depth guards)');
}
