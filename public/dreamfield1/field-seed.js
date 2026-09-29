/* field-seed.js — deterministic randomness (pure, dual-mode).
 *
 * The threejs-game-skills doctrine, ported as one module: generated games ship with a SEEDED RNG and
 * deterministic test hooks so an agent can verify its own work end to end. The field already hashes
 * deterministically (FNV-1a in bot-classes); this gives the same determinism to GAMEPLAY — spawns,
 * quests, world-gen — so the same seed always builds the same world, and a test can assert on it.
 *
 *   mulberry32(seed)  -> a fast 32-bit PRNG (same seed -> same stream)
 *   seedFrom(str)     -> FNV-1a: a string -> a seed (the same hash the swarm uses)
 *   rng(seed)         -> a stateful handle: next/range/int/pick/shuffle/chance
 *
 * Node self-test: `node public/dreamfield1/field-seed.js`
 */
(function (root) {
  'use strict';

  // mulberry32 — fast, high-quality 32-bit PRNG. Deterministic: the same seed yields the same stream.
  function mulberry32(seed) {
    var a = (seed >>> 0);
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // FNV-1a -> uint32 — a string -> a seed. Identical to the bot-classes hash, so a VM id, a scene id,
  // or a name all seed the SAME way the swarm already does (one determinism law, not two).
  function seedFrom(str) {
    var h = 2166136261 >>> 0;
    var s = String(str == null ? '' : str);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h;
  }

  // a deterministic RNG handle — the whole gameplay grammar in one object
  function rng(seed) {
    var next = mulberry32(seed >>> 0);
    return {
      next: next,                                                        // float in [0,1)
      range: function (min, max) { return min + next() * (max - min); }, // float [min,max)
      int: function (min, max) { return Math.floor(min + next() * (max - min + 1)); },  // int [min,max] inclusive
      pick: function (arr) { return (arr && arr.length) ? arr[Math.floor(next() * arr.length)] : undefined; },
      shuffle: function (arr) { var a = (arr || []).slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(next() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; },
      chance: function (p) { return next() < p; }
    };
  }

  var API = { mulberry32: mulberry32, seedFrom: seedFrom, rng: rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') root.FieldSeed = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    // seedFrom is deterministic + stable (the same string, the same seed, always)
    assert.strictEqual(seedFrom('vm-3'), seedFrom('vm-3'), 'seedFrom is deterministic');
    assert.strictEqual(typeof seedFrom('honeypot'), 'number', 'seedFrom yields a number');
    assert.notStrictEqual(seedFrom('a'), seedFrom('b'), 'different strings, different seeds');

    // the same seed yields the same stream
    var r1 = rng(42), r2 = rng(42);
    var s1 = [r1.next(), r1.next(), r1.next()];
    var s2 = [r2.next(), r2.next(), r2.next()];
    assert.deepStrictEqual(s1, s2, 'same seed -> same stream');
    assert.notDeepStrictEqual(rng(42).next(), rng(43).next(), 'different seed -> different stream');

    // int/range stay in bounds
    var r = rng(7);
    for (var i = 0; i < 100; i++) {
      var iv = r.int(1, 6); assert.ok(iv >= 1 && iv <= 6, 'int in [1,6]');
      var rv = r.range(0, 10); assert.ok(rv >= 0 && rv < 10, 'range in [0,10)');
    }

    // pick is a member; shuffle is a permutation of the same members
    var deck = ['sentinel', 'warden', 'honeypot', 'ava'];
    var picked = rng(1).pick(deck);
    assert.ok(deck.indexOf(picked) >= 0, 'pick returns a member');
    var shuffled = rng(2).shuffle(deck);
    assert.strictEqual(shuffled.length, 4, 'shuffle keeps the length');
    shuffled.forEach(function (c) { assert.ok(deck.indexOf(c) >= 0, 'shuffle keeps the members'); });
    assert.deepStrictEqual(rng(2).shuffle(deck), rng(2).shuffle(deck), 'shuffle is deterministic');

    console.log('🟢 field-seed PASS — deterministic randomness: seeded RNG + string→seed (FNV-1a) for reproducible gameplay');
  }
})(typeof window !== 'undefined' ? window : globalThis);
