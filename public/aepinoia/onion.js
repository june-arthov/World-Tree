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

  // The SAME five blends as public/farmforge/lib/env-layers.js — the Skydome Layer Compositor that
  // already existed when this was written. Its list is the house vocabulary (Hydra modes) and diverging
  // by one would make the two stacks silently lossy across a round-trip. 'difference' is carried in the
  // MODEL even though this page's MeshBasicMaterial domes cannot render it — see toEnvLayers below.
  var BLENDS = ['normal', 'add', 'multiply', 'screen', 'difference'];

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
      placements: Array.isArray(spec.placements) ? spec.placements.map(makePlacement) : [],
      // env-layers' audio-reactivity. This page does not act on it; it is preserved so a
      // round-trip through env-layers does not silently discard someone's VJ setup.
      react: num(spec.react, 0, 0, 1)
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
  // SOLO, and why it lives here rather than in the outliner. The obvious implementation is to walk the
  // stack setting visible=false on everything else — and it destroys information: un-soloing cannot know
  // which layers the user had already hidden by hand. So solo is a VIEW applied at composite time and
  // never written back. Each row still reports its own `visible` untouched, plus `mutedBySolo` so the UI
  // can say WHY a layer went dark instead of appearing to have switched itself off.
  // Modul8's most-used live control, and the cheapest one we could add (W1, rnd/LAYER-STACK-UX-MODUL8.md).
  function composite(layers, opts) {
    var solo = (opts && opts.solo) || null;
    var soloExists = solo !== null && layers.some(function (L) { return L.id === solo; });
    var radii = allocate(layers);
    var out = [], blockedBy = null;
    for (var i = 0; i < layers.length; i++) {
      var L = layers[i];
      // A solo naming a layer that is not in the stack is ignored rather than blanking everything —
      // a stale id from a deleted layer should not black out the sky.
      var muted = soloExists && L.id !== solo;
      var eff = (L.visible && !muted) ? clamp01(L.opacity) : 0;
      var occluded = blockedBy !== null;
      out.push({
        id: L.id, kind: L.kind, name: L.name, radius: radii[i], effective: occluded ? 0 : eff,
        blend: normBlend(L.blend), occludedBy: occluded ? blockedBy : null, visible: !!L.visible,
        mutedBySolo: muted, soloed: soloExists && L.id === solo
      });
      // an opaque, visible, non-additive layer hides everything inside it. A muted layer cannot occlude
      // — it is not on screen, so pretending it blocks the view would report a hiding that is not real.
      if (!occluded && !muted && eff >= 0.999 && L.visible && L.blend === 'normal' && L.kind !== 'wire') {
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
        blend: L.blend, visible: L.visible, spin: L.spin, zoom: L.zoom, react: L.react,
        placements: (L.placements || []).map(function (p) {
          return { kind: p.kind, name: p.name, url: p.url, color: p.color, az: p.az, el: p.el,
            w: p.w, roll: p.roll, scale: p.scale, aspect: p.aspect, opacity: p.opacity,
            visible: p.visible, trit: p.trit, sx: p.sx, sy: p.sy, sz: p.sz,
            t0: p.t0, dur: p.dur }; }) };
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


  // ── TRINARY — the trit, taken from rnd/SPATIAL-FRONTIER-WATCHTOWER.md, not invented here ──────
  // That doc defines the World-Tree Spatial Element:
  //   WSE := { trit : EMPTY | SURFACE | VOLUME, geometry : voxel|SDF|gaussian(μ,Σ), motion : Δ(t) }
  // and states the SVO is already ternary — every region of space answers one of three ways.
  // A placement here IS a WSE at a bearing, so it carries the same trit and its representation follows:
  //   EMPTY   nothing is drawn, but the seat is DECLARED and keeps its row. A hole you meant.
  //   SURFACE a billboard — flat, facing you. The 360-cinema screen.
  //   VOLUME  a gaussian cloud (μ at the seat, Σ from spread) — occupies space rather than facing you.
  //
  // ⚠ TWO DIFFERENT "4D"s ARE IN PLAY, and conflating them would be wrong:
  //   · the WSE's 4th dimension is MOTION, Δ(t) — time, as in 4D Gaussian Splatting
  //   · this file's `w` is a 4th SPATIAL axis, rotated isoclinically like the Compass
  // Both are implemented and kept apart: `w` is spatial, `t0`/`dur` below are the motion field.
  // Nothing here pretends a spatial w is 4DGS time.

  var TRITS = ['EMPTY', 'SURFACE', 'VOLUME'];
  function normTrit(t) {
    var u = String(t || '').toUpperCase();
    return TRITS.indexOf(u) >= 0 ? u : 'SURFACE';
  }

  // Σ for a VOLUME placement: an axis-aligned spread, so a cloud can be a sphere, a slab or a needle
  // without carrying a full covariance matrix this prototype would not use.
  function sigmaOf(p) {
    var sc = p && p.scale ? p.scale : 1;
    return { x: Math.max(0.02, (p && p.sx != null ? +p.sx : 1) * sc),
      y: Math.max(0.02, (p && p.sy != null ? +p.sy : 1) * sc),
      z: Math.max(0.02, (p && p.sz != null ? +p.sz : 0.6) * sc) };
  }

  // Does this placement contribute anything to the picture?
  function contributes(p) {
    if (!p || !p.visible) return false;
    if (normTrit(p.trit) === 'EMPTY') return false;
    return (p.opacity == null ? 1 : p.opacity) > 0.001;
  }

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
      visible: spec.visible !== false,
      trit: normTrit(spec.trit),
      sx: num(spec.sx, 1, 0.02, 8), sy: num(spec.sy, 1, 0.02, 8), sz: num(spec.sz, 0.6, 0.02, 8),
      // the WSE motion field: Δ(t). A loop start and duration in seconds; 0 duration means static.
      t0: num(spec.t0, 0, 0, 3600), dur: num(spec.dur, 0, 0, 3600)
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


  // ── BRIDGE TO env-layers.js — align, do not rival (x10 doctrine: ALIGN not add) ────────────────
  // rnd/ENVIRONMENT-SYSTEM-X10.md counts ~8 independent copies of the same HDRI loader chain in this
  // repo and states the doctrine plainly: "ten times more ITSELF, not ten times bigger". env-layers.js
  // is the existing Skydome Layer Compositor — ONE dome, up to 4 equirect layers, blended IN-SHADER,
  // audio-reactive, crossfading, and MP-shared through serialize()/applyRemote().
  //
  // aepinoia is NOT a replacement for it. It is the same idea taken outward: many nested shells rather
  // than one dome, unlimited layers, omni placement, the trit, a 4D frame. So the two must interoperate
  // rather than diverge, and these two functions are that seam.
  //
  // WHAT IS LOST IN EACH DIRECTION, stated rather than discovered later:
  //   → env-layers takes only the first 4 DOME layers. Placements, shells beyond the fourth, and the
  //     trit have no representation there and are dropped. The count of what was dropped is returned.
  //   ← coming back, `react` (audio reactivity) and `fade` are preserved on the layer but this page does
  //     not act on them; env-layers does. A round-trip therefore keeps them alive rather than eating them.
  function toEnvLayers(layers, opts) {
    var MAX = (opts && opts.max) || 4;
    var domes = layers.filter(function (L) { return !(L.placements && L.placements.length) || true; });
    var out = [], dropped = 0, placementsDropped = 0;
    for (var i = 0; i < domes.length; i++) {
      if (out.length >= MAX) { dropped++; continue; }
      var L = domes[i];
      placementsDropped += (L.placements || []).length;
      // `kind` is an EXTRA field env-layers does not read and will ignore. Without it a procedural
      // sky or a wire shell round-trips as a flat colour, because the env-layers row carries only a
      // url — and a null url can only be guessed as 'color'. Verified in a two-browser test: A's
      // sky,color,wire,color arrived as color,color,color,color. Adding one ignored field makes the
      // trip lossless between aepinoia peers while staying readable by anything speaking env-layers.
      out.push({ url: L.url || null, op: clamp01(L.opacity), blend: normBlend(L.blend),
        rot: ((L.spin || 0) * 360) % 360, react: +L.react || 0, on: L.visible ? 1 : 0,
        kind: L.kind, name: L.name });
    }
    return { layers: out, fade: 0,
      _dropped: dropped, _placementsDropped: placementsDropped,
      _lossy: dropped > 0 || placementsDropped > 0 };
  }

  function fromEnvLayers(doc) {
    if (!doc || !Array.isArray(doc.layers)) return [];
    return doc.layers.map(function (l) {
      return makeLayer({
        // prefer an explicit kind when the sender provided one; fall back to inferring from the url,
        // which is all a genuine env-layers document can offer
        kind: l.kind ? kindOf(l.kind)
          : l.url ? (/\.hdr(\?|$)/i.test(l.url) ? 'hdr'
          : /\.exr(\?|$)/i.test(l.url) ? 'exr'
          : /\.(mp4|webm)(\?|$)/i.test(l.url) ? 'video' : 'image') : 'color',
        name: l.name || undefined,
        url: l.url || null,
        opacity: l.op == null ? 1 : l.op,
        blend: normBlend(l.blend),
        spin: (+l.rot || 0) / 360,
        visible: l.on == null ? true : !!l.on,
        react: +l.react || 0
      });
    });
  }

  var API = { KINDS: KINDS, BLENDS: BLENDS, R_OUTER: R_OUTER, R_INNER: R_INNER,
    makeLayer: makeLayer, allocate: allocate, composite: composite, reorder: reorder,
    serialise: serialise, deserialise: deserialise, clamp01: clamp01, normBlend: normBlend,
    TRANSFORMS: TRANSFORMS, TRITS: TRITS, normTrit: normTrit, sigmaOf: sigmaOf,
    contributes: contributes, toEnvLayers: toEnvLayers, fromEnvLayers: fromEnvLayers,
    makePlacement: makePlacement, dirFor: dirFor, placeAt: placeAt,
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

      // ── the trit ────────────────────────────────────────────────────────────────────────────
      assert.deepStrictEqual(TRITS, ['EMPTY', 'SURFACE', 'VOLUME'], 'the ternary spatial answer');
      assert.strictEqual(makePlacement({}).trit, 'SURFACE', 'a placement defaults to a surface');
      assert.strictEqual(makePlacement({ trit: 'volume' }).trit, 'VOLUME', 'case is normalised');
      assert.strictEqual(makePlacement({ trit: 'banana' }).trit, 'SURFACE', 'an unknown trit falls back');
      // EMPTY is a DECLARED hole: it keeps its seat and its row, and contributes nothing
      var e = makePlacement({ trit: 'EMPTY', opacity: 1, visible: true });
      assert.strictEqual(contributes(e), false, 'EMPTY draws nothing even at full opacity');
      assert.ok(placeAt(e, 500, 0).size > 0, 'but it still HAS a seat — the hole is somewhere specific');
      assert.strictEqual(contributes(makePlacement({ trit: 'SURFACE' })), true);
      assert.strictEqual(contributes(makePlacement({ trit: 'VOLUME' })), true);
      assert.strictEqual(contributes(makePlacement({ trit: 'VOLUME', visible: false })), false);
      assert.strictEqual(contributes(makePlacement({ opacity: 0 })), false);
      assert.strictEqual(contributes(null), false, 'a missing placement contributes nothing, not a crash');

      // Σ: never zero or negative in any axis, and scale multiplies it
      var sg = sigmaOf(makePlacement({ scale: 2, sx: 1, sy: 0.5, sz: 0.25 }));
      assert.ok(sg.x > 0 && sg.y > 0 && sg.z > 0, 'sigma is positive on every axis');
      assert.ok(sg.x > sg.y && sg.y > sg.z, 'anisotropy survives — a needle stays a needle');
      assert.ok(sigmaOf(makePlacement({ sx: 0 })).x >= 0.02, 'a zero axis clamps, never collapses');
      assert.ok(sigmaOf(null).x > 0, 'sigma of nothing is still valid');

      // motion Δ(t) is a SEPARATE field from the spatial w — the two 4Ds must not be conflated
      var mv = makePlacement({ w: 0.5, t0: 3, dur: 12 });
      assert.strictEqual(mv.w, 0.5, 'w is spatial');
      assert.strictEqual(mv.dur, 12, 'dur is time');
      assert.strictEqual(makePlacement({ dur: 0 }).dur, 0, 'zero duration means static, not default');
      var backT = deserialise(serialise([makeLayer({ placements: [{ trit: 'VOLUME', sx: 3, dur: 7 }] })]));
      assert.strictEqual(backT[0].placements[0].trit, 'VOLUME', 'trit round-trips');
      assert.strictEqual(backT[0].placements[0].dur, 7, 'motion round-trips');

      // ── the env-layers bridge ───────────────────────────────────────────────────────────────
      // the blend vocabularies MUST match exactly, or a round-trip is silently lossy
      var envBlends = ['normal', 'add', 'multiply', 'screen', 'difference'];
      assert.deepStrictEqual(BLENDS, envBlends, 'blend list must match env-layers.js exactly');

      var stack6 = [];
      for (var q = 0; q < 6; q++) stack6.push(makeLayer({ kind: 'image', url: 'l' + q + '.jpg',
        opacity: 0.5, blend: 'screen', spin: 0.25, visible: q !== 2 }));
      stack6[0].placements = [makePlacement({}), makePlacement({})];
      var env = toEnvLayers(stack6);
      assert.strictEqual(env.layers.length, 4, 'env-layers takes at most four');
      assert.strictEqual(env._dropped, 2, 'and REPORTS the two it could not take');
      assert.strictEqual(env._placementsDropped, 2, 'and the placements it cannot represent');
      assert.strictEqual(env._lossy, true, 'the conversion says outright that it lost something');
      assert.strictEqual(env.layers[0].blend, 'screen');
      assert.strictEqual(env.layers[0].rot, 90, 'spin 0.25 is 90 degrees in env-layers units');
      assert.strictEqual(env.layers[2].on, 0, 'a hidden layer round-trips as on:0');

      // a four-layer stack is NOT lossy, and that must be reported truthfully too
      var small = toEnvLayers(stack6.slice(0, 4).map(function (L) {
        return makeLayer({ kind: L.kind, url: L.url, opacity: L.opacity, blend: L.blend }); }));
      assert.strictEqual(small._lossy, false, 'four dome layers convert without loss');

      // coming back: kinds are inferred from the url, and react/opacity survive
      var back2 = fromEnvLayers({ layers: [
        { url: 'a.hdr', op: 0.4, blend: 'difference', rot: 180, react: 0.7, on: 1 },
        { url: 'b.exr', op: 1, blend: 'add', rot: 0, react: 0, on: 0 },
        { url: 'c.mp4', op: 1, blend: 'normal', rot: 0, react: 0, on: 1 },
        { url: null, op: 1, blend: 'normal', rot: 0, react: 0, on: 1 }
      ] });
      assert.strictEqual(back2.length, 4);
      assert.strictEqual(back2[0].kind, 'hdr', '.hdr is recognised');
      assert.strictEqual(back2[1].kind, 'exr', '.exr is recognised');
      assert.strictEqual(back2[2].kind, 'video', '.mp4 is recognised');
      assert.strictEqual(back2[3].kind, 'color', 'no url means a colour layer, not a broken image');
      assert.strictEqual(back2[0].blend, 'difference', 'difference survives even though we cannot draw it');
      assert.strictEqual(back2[0].react, 0.7, 'audio reactivity is PRESERVED, not eaten');
      assert.strictEqual(back2[0].spin, 0.5, '180 degrees is spin 0.5');
      assert.strictEqual(back2[1].visible, false, 'on:0 becomes hidden');
      assert.deepStrictEqual(fromEnvLayers(null), [], 'garbage in, empty out');
      assert.deepStrictEqual(fromEnvLayers({ layers: 'no' }), []);

      // kinds that are not url-backed must survive an aepinoia→aepinoia trip
      var kinded = [makeLayer({ kind: 'sky', name: 'horizon' }), makeLayer({ kind: 'wire' }),
        makeLayer({ kind: 'color' })];
      var kb = fromEnvLayers(toEnvLayers(kinded));
      assert.deepStrictEqual(kb.map(function (l) { return l.kind; }), ['sky', 'wire', 'color'],
        'sky and wire must not degrade to colour across the wire');
      assert.strictEqual(kb[0].name, 'horizon', 'the name travels too');
      // but a GENUINE env-layers doc, with no kind field, still infers correctly
      var inferred = fromEnvLayers({ layers: [{ url: 'a.hdr', on: 1 }, { url: null, on: 1 }] });
      assert.strictEqual(inferred[0].kind, 'hdr');
      assert.strictEqual(inferred[1].kind, 'color', 'no kind and no url is still a colour layer');

      // and react survives OUR serialisation too, so the value cannot be lost by a save/load either
      assert.strictEqual(deserialise(serialise(back2))[0].react, 0.7, 'react round-trips locally');
      // ── SOLO (W1) ────────────────────────────────────────────────────────────────────────────
      var st = [makeLayer({ id: 'a', kind: 'color', opacity: 1, blend: 'normal' }),
                makeLayer({ id: 'b', kind: 'color', opacity: 1, blend: 'screen' }),
                makeLayer({ id: 'c', kind: 'color', opacity: 1, blend: 'screen', visible: false })];
      var plain = composite(st);
      var solo = composite(st, { solo: 'b' });

      assert.ok(solo[1].effective > 0, 'the soloed layer still reaches the eye');
      assert.strictEqual(solo[0].effective, 0, 'every other layer is muted');
      assert.ok(solo[1].soloed && !solo[0].soloed, 'only one layer is marked soloed');
      assert.ok(solo[0].mutedBySolo && !solo[1].mutedBySolo, 'and the others say WHY they went dark');

      // THE POINT OF DOING IT AS A VIEW: solo must not consume the user's own hide flags.
      assert.strictEqual(solo[0].visible, true, 'a layer the user left ON still reports visible:true');
      assert.strictEqual(solo[2].visible, false, 'and one they had hidden by hand stays hidden');
      assert.deepStrictEqual(composite(st).map(function (r) { return r.effective; }),
        plain.map(function (r) { return r.effective; }),
        'clearing solo restores exactly the previous picture — nothing was written back');

      // a stale solo id must not black out the sky
      var ghost = composite(st, { solo: 'deleted-layer' });
      assert.deepStrictEqual(ghost.map(function (r) { return r.effective; }),
        plain.map(function (r) { return r.effective; }),
        'a solo naming a layer that no longer exists is ignored, not obeyed');
      assert.ok(!ghost.some(function (r) { return r.mutedBySolo; }), 'and mutes nobody');

      // a muted layer cannot occlude — it is not on screen
      var occ = composite([makeLayer({ id: 'p', kind: 'color', opacity: 1, blend: 'normal' }),
                           makeLayer({ id: 'q', kind: 'color', opacity: 1, blend: 'normal' })], { solo: 'q' });
      assert.strictEqual(occ[1].occludedBy, null,
        'the soloed layer is not reported as hidden behind a layer that solo just muted');


      console.log('🟢 aepinoia onion PASS — radii distinct, occlusion reported, kinds/blends normalised, '
        + 'bearings unit + wrapped, 4D frame moves and +w reads nearer, round-trips with placements, '
        + 'env-layers bridge lossless where it can be and LOUD where it cannot');
      return;
    }
  }

  if (typeof window !== 'undefined') root.AeOnion = API;
})(typeof window !== 'undefined' ? window : globalThis);
