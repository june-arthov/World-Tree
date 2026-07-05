/* crdt-core.js — the conflict-free object-sync algorithm (plan 45 F3; yjs concept, our engine).
 * A LWW-Element-Set keyed by object id, ordered by a Lamport stamp {clock, client}. NOT the Yjs runtime —
 * just the algorithm, over our JSON-on-WS. Every op carries {id, clock, client, action:'set'|'del', data}.
 * The winner of any conflict is deterministic (higher clock; ties broken by client id) → the same result on
 * every device, independent of arrival order. Deletes are tombstones (a later higher-stamped set resurrects).
 * Commutative + idempotent → replay-safe (kills dupes/lost-edits above wall-clock LWW).
 * Pure + dual-mode (server require + client script tag = ONE source of truth). Self-test: `node crdt-core.js`.
 */
(function (root) {
  'use strict';

  function newState() { return { obj: {}, clock: 0 }; }

  // compare two stamps: >0 if A beats B. Higher clock wins; equal clock → higher client id wins (deterministic).
  function cmp(a, b) {
    if (!b) return 1;
    if (a.clock !== b.clock) return a.clock - b.clock;
    return a.client < b.client ? -1 : (a.client > b.client ? 1 : 0);
  }

  // local clock for a new op: Lamport max-seen + 1 (optionally raise to cover a peer's seen clock).
  function tick(state, seen) { state.clock = Math.max(state.clock, seen || 0) + 1; return state.clock; }

  // build a local op (stamps it). action 'set' carries data; 'del' tombstones.
  function makeOp(state, client, id, action, data) {
    return { id: String(id), client: String(client), clock: tick(state), action: action === 'del' ? 'del' : 'set', data: action === 'del' ? null : data };
  }

  // canonical content key — final, deterministic tie-break when two ops collide on the SAME (clock,client).
  // del ('1') beats set ('0'); among sets, higher JSON(data) wins. A correct Lamport source never emits a
  // stamp collision, but this makes apply() order-independent even under malformed/replayed input (defense in
  // depth — the exact nit two independent adversarial verifiers surfaced, 2026-07-05).
  function contentKey(action, data) { return (action === 'del' ? '1' : '0') + '|' + (data === undefined ? '' : JSON.stringify(data)); }

  // apply one op to state. returns true iff it changed the winning value for that id (LWW by stamp).
  function apply(state, op) {
    if (!op || op.id == null || op.client == null || typeof op.clock !== 'number') return false;
    state.clock = Math.max(state.clock, op.clock);            // advance the logical clock on any observed op
    var cur = state.obj[op.id];
    if (cur) {
      var c = cmp({ clock: op.clock, client: String(op.client) }, { clock: cur.clock, client: cur.client });
      if (c < 0) return false;                                // strictly older → ignore
      if (c === 0) {                                          // same stamp: true dup is idempotent; differing content breaks by contentKey
        var incKey = contentKey(op.action === 'del' ? 'del' : 'set', op.action === 'del' ? undefined : op.data);
        var curKey = contentKey(cur.deleted ? 'del' : 'set', cur.deleted ? undefined : cur.data);
        if (incKey <= curKey) return false;
      }
    }
    state.obj[op.id] = {
      clock: op.clock, client: String(op.client),
      deleted: op.action === 'del',
      data: op.action === 'del' ? (cur ? cur.data : null) : op.data,  // keep last-known data on a tombstone
    };
    return true;
  }

  // the live objects (tombstones hidden) — what a renderer reads.
  function live(state) {
    var out = {};
    for (var id in state.obj) if (!state.obj[id].deleted) out[id] = state.obj[id].data;
    return out;
  }

  // merge state B into A (state-vector-lite catch-up on reconnect). commutative: merge order doesn't matter.
  function merge(a, b) {
    for (var id in b.obj) { var c = b.obj[id]; apply(a, { id: id, clock: c.clock, client: c.client, action: c.deleted ? 'del' : 'set', data: c.data }); }
    return a;
  }

  // ops in B that A hasn't seen (clock strictly newer) — the delta to send a rejoining peer.
  function diff(a, b) {
    var ops = [];
    for (var id in b.obj) { var c = b.obj[id], cur = a.obj[id];
      if (!cur || cmp({ clock: c.clock, client: c.client }, { clock: cur.clock, client: cur.client }) > 0)
        ops.push({ id: id, clock: c.clock, client: c.client, action: c.deleted ? 'del' : 'set', data: c.data });
    }
    return ops;
  }

  var API = { newState: newState, cmp: cmp, tick: tick, makeOp: makeOp, apply: apply, live: live, merge: merge, diff: diff };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CRDT = API;

  // ── self-test (node) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var a = require('assert');
    // idempotency: applying the same op twice changes nothing the second time
    var s = newState(); var op = { id: 'x', clock: 1, client: 'A', action: 'set', data: 1 };
    a.strictEqual(apply(s, op), true); a.strictEqual(apply(s, op), false, 'idempotent');
    // LWW by clock
    apply(s, { id: 'x', clock: 2, client: 'A', action: 'set', data: 2 }); a.strictEqual(live(s).x, 2);
    a.strictEqual(apply(s, { id: 'x', clock: 1, client: 'Z', action: 'set', data: 9 }), false, 'stale ignored'); a.strictEqual(live(s).x, 2);
    // tie-break by client id (equal clock → higher client wins)
    var t = newState(); apply(t, { id: 'y', clock: 5, client: 'A', action: 'set', data: 'a' });
    apply(t, { id: 'y', clock: 5, client: 'B', action: 'set', data: 'b' }); a.strictEqual(live(t).y, 'b', 'B>A at equal clock');
    // delete tombstones; a later higher-stamped set resurrects
    apply(t, { id: 'y', clock: 6, client: 'A', action: 'del' }); a.ok(!('y' in live(t)), 'deleted hidden');
    apply(t, { id: 'y', clock: 7, client: 'A', action: 'set', data: 're' }); a.strictEqual(live(t).y, 're', 'resurrected by higher set');
    // commutativity: two orders of the same ops → identical live state
    var ops = [{ id: 'n', clock: 1, client: 'A', action: 'set', data: 1 }, { id: 'n', clock: 2, client: 'B', action: 'set', data: 2 }, { id: 'm', clock: 3, client: 'A', action: 'set', data: 3 }, { id: 'n', clock: 2, client: 'A', action: 'del' }];
    // canonical (order-independent) serialization — live() key order depends on op order, the STATE does not
    function canon(o) { return JSON.stringify(Object.keys(o).sort().map(function (k) { return [k, o[k]]; })); }
    function run(order) { var st = newState(); order.forEach(function (o) { apply(st, o); }); return canon(live(st)); }
    a.strictEqual(run(ops), run(ops.slice().reverse()), 'commutative (forward == reverse)');
    a.strictEqual(run(ops), run([ops[2], ops[0], ops[3], ops[1]]), 'commutative (shuffled)');
    // equal-stamp collision (malformed/dup input) is now order-independent — del beats set, higher data wins
    a.strictEqual(run([{ id: 'k', clock: 2, client: 'A', action: 'set', data: 's' }, { id: 'k', clock: 2, client: 'A', action: 'del' }]),
      run([{ id: 'k', clock: 2, client: 'A', action: 'del' }, { id: 'k', clock: 2, client: 'A', action: 'set', data: 's' }]), 'equal-stamp set/del deterministic');
    // merge convergence: merge(a,b).live == merge(b,a).live
    var A = newState(); apply(A, { id: 'p', clock: 3, client: 'A', action: 'set', data: 'A3' });
    var B = newState(); apply(B, { id: 'p', clock: 4, client: 'B', action: 'set', data: 'B4' }); apply(B, { id: 'q', clock: 1, client: 'B', action: 'set', data: 'q' });
    var ab = merge(merge(newState(), A), B), ba = merge(merge(newState(), B), A);
    a.strictEqual(canon(live(ab)), canon(live(ba)), 'merge converges both ways');
    console.log('crdt-core self-test: 10/10 OK (incl equal-stamp hardening)');
  }
})(typeof window !== 'undefined' ? window : globalThis);
