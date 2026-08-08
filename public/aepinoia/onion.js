/* AEPINOIA — the onion-layer media compositor.

   The idea this exists to test, taken from rnd/EPINOIA-FORGE-MERGE-STUDY.md: in the forge the sky is
   CONFIGURATION (one env, one procedural dome, a few sliders); in field-onion-layer.js the shells are
   OBJECTS. Treat sky as a LAYER STACK and you get both — many domes at once, each a row in an outliner with
   its own source, opacity, blend and radius, composited from the outside in.

   This file is the model only: no THREE, no DOM. It is what the page renders and what the tests check.
   Node self-test: `node public/aepinoia/onion.js`

   Deliberate boundaries:
     · Radii are ALLOCATED, never author-supplied, so two layers can never land on the same shell and
       z-fight. The allocator is the reason the stack is a stack rather than a pile.
     · Blend modes are a whitelist. An unknown blend falls back to 'normal' rather than being passed to
       THREE, where an undefined constant silently renders as normal anyway and hides the typo.
     · Nothing here loads media. A layer holds a SOURCE DESCRIPTOR; the page resolves it. That keeps the
       model testable and means a failed load degrades one layer instead of the stack. */
(function (root) {
  'use strict';

  // Layer kinds and what each needs. `needsUrl` is what the UI validates against, so a kind added here
  // is immediately enforced everywhere rather than in three places that drift.
  var KINDS = {
    sky:   { label: 'procedural sky', needsUrl: false, glyph: '☀' },
    color: { label: 'flat colour',    needsUrl: false, glyph: '▓' },
    wire:  { label: 'wire shell',     needsUrl: false, glyph: '⬡' },
    image: { label: 'image (equirect)', needsUrl: true, glyph: '🖼' },
    hdr:   { label: 'HDR (radiance)',   needsUrl: true, glyph: '☼' },
    exr:   { label: 'EXR (openexr)',    needsUrl: true, glyph: '✦' },
    video: { label: 'video sky',        needsUrl: true, glyph: '▶' }
  };

  var BLENDS = ['normal', 'add', 'multiply', 'screen'];

  // The shells the stack can occupy. Outermost first, so index 0 is the furthest dome — the same reading
  // order as an outliner top row, which is what stops the UI and the geometry disagreeing.
  var R_OUTER = 900, R_INNER = 260;

  function clamp01(v) { return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; }

  function normBlend(b) { return BLENDS.indexOf(b) >= 0 ? b : 'normal'; }

  function kindOf(k) { return Object.prototype.hasOwnProperty.call(KINDS, k) ? k : 'color'; }

  var _seq = 0;
  function makeLayer(spec) {
    spec = spec || {};
    var kind = kindOf(spec.kind);
    return {
      id: spec.id || ('L' + (++_seq)),
      kind: kind,
      name: String(spec.name || KINDS[kind].label).slice(0, 48),
      url: spec.url ? String(spec.url) : null,
      color: spec.color || '#101828',
      opacity: spec.opacity == null ? 1 : clamp01(spec.opacity),
      blend: normBlend(spec.blend),
      visible: spec.visible !== false,
      spin: typeof spec.spin === 'number' && isFinite(spec.spin) ? spec.spin : 0,
      zoom: spec.zoom == null ? 1 : Math.max(0.2, Math.min(8, +spec.zoom || 1))
    };
  }

  // Allocate one distinct radius per layer, outermost → innermost, evenly spaced. Two layers must never
  // share a radius: co-planar BackSide spheres z-fight into flickering garbage.
  function allocate(layers) {
    var n = layers.length;
    if (n === 0) return [];
    if (n === 1) return [R_OUTER];
    var step = (R_OUTER - R_INNER) / (n - 1);
    var out = [];
    for (var i = 0; i < n; i++) out.push(R_OUTER - step * i);
    return out;
  }

  // What actually reaches the eye. A layer inside an opaque one is occluded; the model reports that so the
  // outliner can SAY "hidden behind L2" instead of leaving a user wondering why a layer does nothing.
  function composite(layers) {
    var radii = allocate(layers);
    var out = [], blockedBy = null;
    for (var i = 0; i < layers.length; i++) {
      var L = layers[i];
      var eff = L.visible ? clamp01(L.opacity) : 0;
      var occluded = blockedBy !== null;
      out.push({
        id: L.id, kind: L.kind, name: L.name, radius: radii[i], effective: occluded ? 0 : eff,
        blend: normBlend(L.blend), occludedBy: occluded ? blockedBy : null, visible: !!L.visible
      });
      // an opaque, visible, non-additive layer hides everything inside it
      if (!occluded && eff >= 0.999 && L.visible && L.blend === 'normal' && L.kind !== 'wire') {
        blockedBy = L.id;
      }
    }
    return out;
  }

  function reorder(layers, from, to) {
    if (!Array.isArray(layers)) return layers;
    if (from < 0 || from >= layers.length || to < 0 || to >= layers.length || from === to) return layers.slice();
    var a = layers.slice(), m = a.splice(from, 1)[0];
    a.splice(to, 0, m);
    return a;
  }

  function serialise(layers) {
    return { v: 1, layers: layers.map(function (L) {
      return { kind: L.kind, name: L.name, url: L.url, color: L.color, opacity: L.opacity,
        blend: L.blend, visible: L.visible, spin: L.spin, zoom: L.zoom };
    }) };
  }
  function deserialise(doc) {
    if (!doc || !Array.isArray(doc.layers)) return [];
    return doc.layers.map(makeLayer);
  }

  var API = { KINDS: KINDS, BLENDS: BLENDS, R_OUTER: R_OUTER, R_INNER: R_INNER,
    makeLayer: makeLayer, allocate: allocate, composite: composite, reorder: reorder,
    serialise: serialise, deserialise: deserialise, clamp01: clamp01, normBlend: normBlend };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // radii: distinct, ordered outermost→innermost, inside the declared band
      for (var n = 1; n <= 12; n++) {
        var ls = []; for (var i = 0; i < n; i++) ls.push(makeLayer({ kind: 'color' }));
        var r = allocate(ls);
        assert.strictEqual(r.length, n);
        var seen = {};
        r.forEach(function (v) {
          assert.ok(isFinite(v) && v > 0, 'radius finite and positive');
          assert.ok(v <= R_OUTER + 1e-9 && v >= R_INNER - 1e-9, 'radius inside the band');
          assert.ok(!seen[v.toFixed(6)], 'NO TWO LAYERS MAY SHARE A RADIUS — co-planar domes z-fight');
          seen[v.toFixed(6)] = 1;
        });
        for (var k = 1; k < r.length; k++) assert.ok(r[k] < r[k - 1], 'strictly inward');
      }
      assert.deepStrictEqual(allocate([]), [], 'no layers, no radii');

      // unknown kinds and blends must be normalised, not passed through
      assert.strictEqual(makeLayer({ kind: 'nonsense' }).kind, 'color', 'unknown kind falls back');
      assert.strictEqual(makeLayer({ blend: 'overlay' }).blend, 'normal', 'unknown blend falls back');
      assert.strictEqual(makeLayer({ opacity: 5 }).opacity, 1, 'opacity clamps high');
      assert.strictEqual(makeLayer({ opacity: -2 }).opacity, 0, 'opacity clamps low');
      assert.strictEqual(makeLayer({ opacity: NaN }).opacity, 1, 'NaN opacity is not NaN');
      assert.strictEqual(makeLayer({ zoom: 99 }).zoom, 8, 'zoom clamps');
      assert.ok(makeLayer({}).id, 'every layer gets an id');
      assert.notStrictEqual(makeLayer({}).id, makeLayer({}).id, 'ids are unique');

      // compositing: hidden means zero, and occlusion is REPORTED rather than silent
      var stack = [
        makeLayer({ id: 'A', kind: 'image', url: 'a.jpg', opacity: 0.5 }),
        makeLayer({ id: 'B', kind: 'color', opacity: 1 }),        // opaque → hides what is inside it
        makeLayer({ id: 'C', kind: 'image', url: 'c.jpg', opacity: 1 })
      ];
      var comp = composite(stack);
      assert.strictEqual(comp[0].effective, 0.5);
      assert.strictEqual(comp[1].effective, 1);
      assert.strictEqual(comp[2].effective, 0, 'a layer behind an opaque one contributes nothing');
      assert.strictEqual(comp[2].occludedBy, 'B', 'and the model SAYS which layer hid it');
      assert.strictEqual(comp[0].occludedBy, null);

      // invisible layers do not occlude, and read as zero
      var s2 = composite([makeLayer({ id: 'X', kind: 'color', opacity: 1, visible: false }),
        makeLayer({ id: 'Y', kind: 'image', url: 'y.jpg', opacity: 0.8 })]);
      assert.strictEqual(s2[0].effective, 0, 'hidden layer contributes nothing');
      assert.strictEqual(s2[1].effective, 0.8, 'and does NOT occlude what is behind it');
      assert.strictEqual(s2[1].occludedBy, null);

      // additive and wire layers must never occlude — they are transparent by nature
      var s3 = composite([makeLayer({ id: 'P', kind: 'color', opacity: 1, blend: 'add' }),
        makeLayer({ id: 'Q', kind: 'image', url: 'q.jpg', opacity: 1 })]);
      assert.strictEqual(s3[1].effective, 1, 'an additive layer does not occlude');
      var s4 = composite([makeLayer({ id: 'W', kind: 'wire', opacity: 1 }),
        makeLayer({ id: 'Z', kind: 'color', opacity: 1 })]);
      assert.strictEqual(s4[1].effective, 1, 'a wire shell does not occlude');

      // reorder: in range, out of range, and no-ops
      var ord = [makeLayer({ id: '1' }), makeLayer({ id: '2' }), makeLayer({ id: '3' })];
      assert.deepStrictEqual(reorder(ord, 0, 2).map(function (l) { return l.id; }), ['2', '3', '1']);
      assert.deepStrictEqual(reorder(ord, 2, 0).map(function (l) { return l.id; }), ['3', '1', '2']);
      assert.deepStrictEqual(reorder(ord, 1, 1).map(function (l) { return l.id; }), ['1', '2', '3']);
      assert.deepStrictEqual(reorder(ord, -1, 9).map(function (l) { return l.id; }), ['1', '2', '3']);
      assert.strictEqual(reorder(ord, 0, 1).length, 3, 'reorder never loses a layer');

      // serialisation round-trips every field that affects the picture
      var orig = [makeLayer({ kind: 'video', url: 'v.mp4', opacity: 0.35, blend: 'screen', spin: 0.2, zoom: 2 }),
        makeLayer({ kind: 'wire', color: '#ff0000', visible: false })];
      var back = deserialise(serialise(orig));
      assert.strictEqual(back.length, 2);
      ['kind', 'url', 'color', 'opacity', 'blend', 'visible', 'spin', 'zoom'].forEach(function (f) {
        assert.deepStrictEqual(back[0][f], orig[0][f], 'round-trip ' + f);
        assert.deepStrictEqual(back[1][f], orig[1][f], 'round-trip ' + f);
      });
      assert.deepStrictEqual(deserialise(null), [], 'garbage in, empty out');
      assert.deepStrictEqual(deserialise({ layers: 'nope' }), [], 'malformed layers array');

      // every kind declared must have a label and a glyph — an unlabelled kind would render a blank row
      Object.keys(KINDS).forEach(function (k) {
        assert.ok(KINDS[k].label && KINDS[k].glyph, k + ' needs a label and a glyph');
      });

      console.log('🟢 aepinoia onion PASS — radii always distinct, occlusion reported not silent, '
        + 'unknown kinds/blends normalised, serialisation round-trips');
      return;
    }
  }

  if (typeof window !== 'undefined') root.AeOnion = API;
})(typeof window !== 'undefined' ? window : globalThis);
