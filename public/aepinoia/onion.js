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

  // `+v || dflt` is the falsy-zero trap: a deliberate 0 is falsy, so it silently becomes the default
  // instead of clamping to the minimum. Found by a test asserting scale 0 clamps to 0.05 and getting 1.
  function num(v, dflt, lo, hi) {
    if (v == null || v === '') return dflt;
    var n = +v;
    if (!isFinite(n)) return dflt;
    return Math.max(lo, Math.min(hi, n));
  }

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
      zoom: num(spec.zoom, 1, 0.2, 8),
      placements: Array.isArray(spec.placements) ? spec.placements.map(makePlacement) : []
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
        blend: L.blend, visible: L.visible, spin: L.spin, zoom: L.zoom,
        placements: (L.placements || []).map(function (p) {
          return { kind: p.kind, name: p.name, url: p.url, color: p.color, az: p.az, el: p.el,
            w: p.w, roll: p.roll, scale: p.scale, aspect: p.aspect, opacity: p.opacity,
            visible: p.visible }; }) };
    }) };
  }
  function deserialise(doc) {
    if (!doc || !Array.isArray(doc.layers)) return [];
    return doc.layers.map(makeLayer);
  }


  // ── OMNI PLACEMENT — media as billboards on the shell, not only as full domes ─────────────────
  // A layer can be a whole sky (one equirect dome) OR a set of PLACEMENTS: media panels seated at
  // spherical coordinates on that layer's shell, each facing the viewer at the centre. That is the
  // 360-cinema form factor — many screens around you, at chosen bearings, on chosen shells.
  //
  // Every placement carries a 4th coordinate `w`. It is not decoration: the frame rotates in 4D
  // (xw/yz isoclinic, same as the Compass), so a placement's apparent size and opacity change as it
  // turns through w. A billboard "in 4D space" means exactly this — it still faces you, but its
  // distance along an axis you cannot see is real and affects the picture.

  var TRANSFORMS = ['position', 'rotate', 'scale'];   // the forge's own triad, same order

  function wrapDeg(d) { d = +d || 0; d %= 360; return d < 0 ? d + 360 : d; }
  function clampEl(d) { d = +d || 0; return Math.max(-89, Math.min(89, d)); }

  function makePlacement(spec) {
    spec = spec || {};
    var kind = kindOf(spec.kind);
    return {
      id: spec.id || ('P' + (++_seq)),
      kind: kind,
      name: String(spec.name || KINDS[kind].label).slice(0, 48),
      url: spec.url ? String(spec.url) : null,
      color: spec.color || '#20304a',
      az: wrapDeg(spec.az == null ? 0 : spec.az),        // bearing around the horizon, degrees
      el: clampEl(spec.el == null ? 0 : spec.el),        // elevation, clamped off the poles
      w: typeof spec.w === 'number' && isFinite(spec.w) ? Math.max(-1, Math.min(1, spec.w)) : 0,
      roll: wrapDeg(spec.roll || 0),
      scale: num(spec.scale, 1, 0.05, 6),
      aspect: num(spec.aspect, 1.7778, 0.2, 5),
      opacity: spec.opacity == null ? 1 : clamp01(spec.opacity),
      visible: spec.visible !== false
    };
  }

  // Spherical bearing → unit direction. Azimuth 0 is -Z (straight ahead), rising eastward, so the
  // numbers read like a compass rather than like whatever the maths happened to produce.
  function dirFor(az, el) {
    var a = (wrapDeg(az) * Math.PI) / 180, e = (clampEl(el) * Math.PI) / 180;
    var ce = Math.cos(e);
    return { x: Math.sin(a) * ce, y: Math.sin(e), z: -Math.cos(a) * ce };
  }

  // Where a placement actually sits, given its layer's allocated radius and the 4D frame angle.
  // Returns the 3D seat plus the w-derived depth factor the renderer uses for size and fade.
  function placeAt(p, radius, frameAngle) {
    var d = dirFor(p.az, p.el);
    var r = radius * 0.92;                                   // just inside the shell, never on it
    var q = rotate4xw({ x: d.x * r, y: d.y * r, z: d.z * r, w: (p.w || 0) * r * 0.55 },
      frameAngle || 0);
    var dist = 3.2 * r;
    var k = dist / Math.max(1e-6, dist - q.w);               // +w reads nearer
    return { x: q.x, y: q.y, z: q.z, w: q.w, depth: k,
      size: r * 0.22 * (p.scale || 1) * k, fade: clamp01((p.opacity == null ? 1 : p.opacity) * Math.min(1.4, k)) };
  }

  // The same isoclinic double rotation the Compass uses, kept identical on purpose: one 4D convention
  // across the line, so a reader who learns it once has learned it everywhere.
  function rotate4xw(p, a) {
    var ca = Math.cos(a), sa = Math.sin(a);
    return { x: p.x * ca - p.w * sa, y: p.y * ca - p.z * sa,
      z: p.y * sa + p.z * ca, w: p.x * sa + p.w * ca };
  }

  // Ring of N placements evenly around the horizon — the 360-cinema default arrangement.
  function ringOf(n, opts) {
    opts = opts || {};
    var out = [];
    for (var i = 0; i < n; i++) {
      out.push(makePlacement({
        kind: opts.kind || 'color', name: (opts.name || 'screen') + ' ' + (i + 1),
        az: (360 / n) * i, el: opts.el || 0, scale: opts.scale || 1,
        color: opts.color || '#20304a', w: opts.w || 0
      }));
    }
    return out;
  }

  var API = { KINDS: KINDS, BLENDS: BLENDS, R_OUTER: R_OUTER, R_INNER: R_INNER,
    makeLayer: makeLayer, allocate: allocate, composite: composite, reorder: reorder,
    serialise: serialise, deserialise: deserialise, clamp01: clamp01, normBlend: normBlend,
    TRANSFORMS: TRANSFORMS, makePlacement: makePlacement, dirFor: dirFor, placeAt: placeAt,
    rotate4xw: rotate4xw, ringOf: ringOf, wrapDeg: wrapDeg, clampEl: clampEl };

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

      // ── omni placement ──────────────────────────────────────────────────────────────────────
      // bearings read like a compass: 0 straight ahead (-Z), 90 to the right (+X)
      var d0 = dirFor(0, 0), d90 = dirFor(90, 0), d180 = dirFor(180, 0);
      assert.ok(Math.abs(d0.z + 1) < 1e-12 && Math.abs(d0.x) < 1e-12, 'az 0 is straight ahead (-Z)');
      assert.ok(Math.abs(d90.x - 1) < 1e-12, 'az 90 is +X, i.e. to the right');
      assert.ok(Math.abs(d180.z - 1) < 1e-12, 'az 180 is behind');
      [0, 37, 90, 180, 271, 359].forEach(function (a) {
        [-89, -40, 0, 40, 89].forEach(function (e) {
          var d = dirFor(a, e);
          assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-12, 'every bearing is a UNIT vector');
        });
      });
      // elevation is clamped off the poles — at exactly ±90 the billboard's up-vector is undefined
      assert.strictEqual(clampEl(90), 89, 'elevation clamps below the pole');
      assert.strictEqual(clampEl(-2000), -89, 'and above the anti-pole');
      // azimuth wraps rather than running away
      assert.strictEqual(wrapDeg(370), 10);
      assert.strictEqual(wrapDeg(-90), 270);
      assert.strictEqual(makePlacement({ az: 725 }).az, 5, 'a placement wraps its own bearing');
      assert.strictEqual(makePlacement({ el: 300 }).el, 89);
      assert.strictEqual(makePlacement({ w: 9 }).w, 1, 'w clamps to the unit band');
      assert.strictEqual(makePlacement({ w: 'x' }).w, 0, 'a non-numeric w is 0, never NaN');
      assert.strictEqual(makePlacement({ scale: 0 }).scale, 0.05, 'scale never reaches zero');

      // 4D: +w must read NEARER (larger) than -w at the same bearing — the sign is easy to invert
      var near = placeAt(makePlacement({ az: 0, w: 0.8 }), 600, 0);
      var far  = placeAt(makePlacement({ az: 0, w: -0.8 }), 600, 0);
      assert.ok(near.depth > far.depth, '+w is nearer');
      assert.ok(near.size > far.size, 'and therefore larger');
      // and the frame rotation must MOVE things — a 4D frame that does nothing is the classic silent bug
      var atZero = placeAt(makePlacement({ az: 45, w: 0.5 }), 600, 0);
      var atQtr  = placeAt(makePlacement({ az: 45, w: 0.5 }), 600, Math.PI / 2);
      assert.ok(Math.hypot(atZero.x - atQtr.x, atZero.y - atQtr.y, atZero.z - atQtr.z) > 1,
        'rotating the 4D frame must actually move a placement');
      // nothing may produce NaN at any angle
      for (var fa = 0; fa < 6.5; fa += 0.31) {
        var pp = placeAt(makePlacement({ az: 200, el: -30, w: -0.4 }), 500, fa);
        assert.ok(isFinite(pp.x) && isFinite(pp.y) && isFinite(pp.z) && isFinite(pp.size) && pp.size > 0,
          'placement stays finite and visible through the whole turn');
      }

      // a 360-cinema ring: evenly spaced, no two on the same bearing, all distinct directions
      var ring = ringOf(8, { kind: 'color' });
      assert.strictEqual(ring.length, 8);
      var az = {};
      ring.forEach(function (p) { assert.ok(!az[p.az], 'no two screens share a bearing'); az[p.az] = 1; });
      assert.strictEqual(ring[2].az, 90, 'eight screens put the third at 90 degrees');
      assert.strictEqual(ringOf(0).length, 0, 'a ring of none is empty, not a crash');

      // placements survive a serialisation round-trip, including the 4th coordinate
      var withP = [makeLayer({ kind: 'wire', placements: [
        { kind: 'video', url: 'a.mp4', az: 123, el: -20, w: 0.6, scale: 2.5, aspect: 2.35, roll: 15 }] })];
      var backP = deserialise(serialise(withP));
      assert.strictEqual(backP[0].placements.length, 1, 'placements survive');
      ['kind', 'url', 'az', 'el', 'w', 'scale', 'aspect', 'roll'].forEach(function (f) {
        assert.deepStrictEqual(backP[0].placements[0][f], withP[0].placements[0][f], 'round-trip ' + f);
      });
      assert.deepStrictEqual(makeLayer({}).placements, [], 'a layer with no placements has an array');
      assert.deepStrictEqual(makeLayer({ placements: 'nope' }).placements, [], 'malformed placements');
      assert.deepStrictEqual(TRANSFORMS, ['position', 'rotate', 'scale'], 'the forge triad, same order');

      console.log('🟢 aepinoia onion PASS — radii distinct, occlusion reported, kinds/blends normalised, '
        + 'bearings unit + wrapped, 4D frame moves and +w reads nearer, round-trips with placements');
      return;
    }
  }

  if (typeof window !== 'undefined') root.AeOnion = API;
})(typeof window !== 'undefined' ? window : globalThis);
