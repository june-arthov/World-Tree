/* hypersigil.js — Hypersigil v1: pure, deterministic derivation from an IdentiKey pubkey.
 * (rnd/MIRROR-PATHWORKING-PLAN.md, bd dashboard_v3-y0vo.7). Deliberately NO AI/LLM here — that's
 * Phase 4's mapping engine, later. Same shape as ranks.js: pure functions, dual CJS/browser,
 * node-testable (`node hypersigil.js`).
 *
 *   Hypersigil.tonalFor(pubBytes)             -> { name, glyph }        (soul-companion, fixed table)
 *   Hypersigil.bijaFor(ren, telos, pubBytes)   -> "abc123"               (short deterministic seed code)
 *   Hypersigil.glyphSeedFor(pubBytes)          -> { hue, shapes, jitter, radiusRatio }
 */
(function (root) {
  'use strict';

  // FNV-1a 32-bit — fast, deterministic, no crypto needed for non-security-critical picks.
  function fnv1a(bytes) {
    var h = 0x811c9dc5;
    for (var i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  function strBytes(s) { var out = []; s = String(s || ''); for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff); return out; }
  function hashOf(pubBytes, context) { return fnv1a((Array.prototype.slice.call(pubBytes || [])).concat(strBytes(context))); }

  var TONALS = [
    { name: 'Owl', glyph: '🦉' }, { name: 'Fox', glyph: '🦊' }, { name: 'Wolf', glyph: '🐺' },
    { name: 'Raven', glyph: '🐦' }, { name: 'Serpent', glyph: '🐍' }, { name: 'Stag', glyph: '🦌' },
    { name: 'Hawk', glyph: '🦅' }, { name: 'Bear', glyph: '🐻' }, { name: 'Turtle', glyph: '🐢' },
    { name: 'Moth', glyph: '🦋' }, { name: 'Otter', glyph: '🦦' }, { name: 'Crow', glyph: '🐦' }
  ];
  function tonalFor(pubBytes) { return TONALS[hashOf(pubBytes, 'tonal') % TONALS.length]; }

  var B32 = 'abcdefghijklmnopqrstuvwxyz234567';
  function bijaFor(ren, telos, pubBytes) {
    var h = fnv1a((Array.prototype.slice.call(pubBytes || [])).concat(strBytes(String(ren || '') + '|' + String(telos || ''))));
    var out = '', v = h;
    for (var j = 0; j < 6; j++) { out += B32[v % 32]; v = Math.floor(v / 32); }
    return out;
  }

  function glyphSeedFor(pubBytes) {
    return {
      hue: hashOf(pubBytes, 'hue') % 360,
      shapes: 3 + (hashOf(pubBytes, 'shapes') % 5),               // 3-7
      jitter: (hashOf(pubBytes, 'jitter') % 100) / 100,           // 0.00-0.99
      radiusRatio: 0.4 + (hashOf(pubBytes, 'radius') % 60) / 100  // 0.40-0.99
    };
  }

  var API = { tonalFor: tonalFor, bijaFor: bijaFor, glyphSeedFor: glyphSeedFor, TONALS: TONALS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') root.Hypersigil = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var pubA = []; for (var i = 0; i < 32; i++) pubA.push(i);
    var pubB = pubA.map(function (x) { return x + 1; });

    assert.deepStrictEqual(tonalFor(pubA), tonalFor(pubA), 'tonal deterministic — same key, same tonal');
    assert.ok(TONALS.indexOf(tonalFor(pubA)) !== -1, 'tonal is always from the fixed table');
    // distribution sanity — NOT "any two keys differ" (a hash may legitimately collide), but the
    // table isn't degenerate: many distinct keys should hit more than one tonal.
    var seen = {};
    for (var t = 0; t < 40; t++) { var pk = pubA.map(function (x) { return (x + t) & 0xff; }); seen[tonalFor(pk).name] = 1; }
    assert.ok(Object.keys(seen).length > 1, 'tonal table is not degenerate across many keys');

    assert.strictEqual(bijaFor('Ren', 'Telos', pubA), bijaFor('Ren', 'Telos', pubA), 'bija deterministic');
    assert.notStrictEqual(bijaFor('Ren', 'Telos', pubA), bijaFor('Different', 'Telos', pubA), 'different ren -> different bija');
    assert.strictEqual(bijaFor('Ren', 'Telos', pubA).length, 6, 'bija is 6 chars');
    assert.ok(/^[a-z2-7]+$/.test(bijaFor('Ren', 'Telos', pubA)), 'bija is base32-safe');

    var gs = glyphSeedFor(pubA);
    assert.deepStrictEqual(gs, glyphSeedFor(pubA), 'glyph seed deterministic');
    assert.ok(gs.hue >= 0 && gs.hue < 360, 'hue in range');
    assert.ok(gs.shapes >= 3 && gs.shapes <= 7, 'shapes in range');
    assert.ok(gs.jitter >= 0 && gs.jitter < 1, 'jitter in range');
    assert.ok(gs.radiusRatio >= 0.4 && gs.radiusRatio < 1, 'radiusRatio in range');

    console.log('hypersigil self-test: 12/12 OK');
  }
})(typeof window !== 'undefined' ? window : this);
