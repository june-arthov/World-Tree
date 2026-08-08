/* THE CODEX — the archetypal-form node layer, and the gaussian 4D brush.

   Mirrors the forge's tool model rather than inventing one: a .hudl-panel strip of single-glyph buttons,
   each `id="btn-<verb>"` with `title="Name (KEY)"`, switching via setMode() and marked `.active` — the same
   shape as public/forge/index.html's #toolbar. FORGE-RULES.md was read first; the forge itself is NOT
   touched by this file. Mirroring a model is copying a shape, not editing the original.

   Nodes are REAL files and folders under rnd/dreamfield1/, indexed by tools/build-codex-index.mjs. Every
   quality drawn is MEASURED from the document — mass, density, structure, evidence, doubt — never assigned
   for effect. The archetypal form is FNV-1a of the path: stable, learnable, and carrying no claim about
   meaning. A heptad is a fingerprint, not a judgement.

   The BRUSH paints gaussian points into 4-space, which the existing compass rotation then turns. What it
   authors is a real point set that could seed a sigil; it does NOT forge one — forging requires a signature
   from the sovereign key (POST /api/hypersigil/forge), and this file will not pretend otherwise.

   Node self-test: `node public/dreamfield1/compass/codex.js` */
(function (root) {
  'use strict';

  // ── pure geometry ─────────────────────────────────────────────────────────────────────────────

  // An archetypal figure as a closed ring of points. sides<=1 is a point, 0 means spiral.
  function formPoints(sides, radius, turns) {
    var r = radius || 1, out = [];
    if (sides === 0) {                                  // spiral
      var N = 64, T = turns || 2.5;
      for (var s = 0; s < N; s++) {
        var u = s / (N - 1), a = u * Math.PI * 2 * T;
        out.push({ x: Math.cos(a) * r * u, y: Math.sin(a) * r * u });
      }
      return out;
    }
    // A point is still a FIGURE that has to be seen and hit. Returning a single vertex made a
    // THREE.Line draw nothing at all — 3 of 12 nodes were silently invisible and unclickable.
    // A point renders as a small diamond: semantically still the point form, visually present.
    if (sides <= 1) {
      var pr = r * 0.42;
      return [{ x: 0, y: -pr }, { x: pr, y: 0 }, { x: 0, y: pr }, { x: -pr, y: 0 }];
    }
    for (var i = 0; i < sides; i++) {
      var t = (i / sides) * Math.PI * 2 - Math.PI / 2;
      out.push({ x: Math.cos(t) * r, y: Math.sin(t) * r });
    }
    return out;
  }

  // Where a node sits: stable ring + angle from the index, never random at runtime.
  function seat(node, rings) {
    var R = rings || [0.44, 0.78, 1.10];
    var ring = Math.max(0, Math.min(R.length - 1, node.ring | 0));
    var a = (node.theta || 0) * Math.PI * 2;
    return { x: Math.cos(a) * R[ring], y: Math.sin(a) * R[ring], r: R[ring], a: a };
  }

  // Qualities → drawing. Every mapping is declared here in one place so it can be argued with.
  // mass is log-scaled: a 1,412-word digest should not be ten times the figure of a 140-word note.
  function visual(q) {
    q = q || {};
    var mass = Math.max(0, q.mass || 0);
    return {
      size:      0.055 + Math.min(1, Math.log10(1 + mass) / 3.6) * 0.085,
      bright:    0.34 + Math.min(1, (q.evidence || 0) / 3) * 0.66,   // anchored → brighter
      jitter:    Math.min(1, (q.doubt || 0) / 1.2) * 0.05,           // hedged → less certain edges
      spokes:    Math.round(Math.min(6, (q.structure || 0) * 6)),    // organised → more internal rays
      linkPull:  Math.min(1, (q.density || 0) / 2)
    };
  }

  var API = { formPoints: formPoints, seat: seat, visual: visual };

  // ── node self-test ────────────────────────────────────────────────────────────────────────────
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // a pentad has five distinct vertices on the unit circle
      var p5 = formPoints(5, 1);
      assert.strictEqual(p5.length, 5);
      p5.forEach(function (p) { assert.ok(Math.abs(Math.hypot(p.x, p.y) - 1) < 1e-12, 'on the circle'); });
      var uniq = {}; p5.forEach(function (p) { uniq[p.x.toFixed(6) + ',' + p.y.toFixed(6)] = 1; });
      assert.strictEqual(Object.keys(uniq).length, 5, 'no coincident vertices');

      // NOTHING may be invisible: every form must yield at least 2 vertices, or a THREE.Line
      // renders it as empty space and the node cannot be seen or clicked. This caught a real bug.
      for (var sd = 0; sd <= 10; sd++) {
        assert.ok(formPoints(sd, 1).length >= 2,
          'form with sides=' + sd + ' must draw at least a segment, not vanish');
      }
      assert.strictEqual(formPoints(1, 1).length, 4, 'a point draws as a small diamond');
      assert.ok(formPoints(0, 1).length > 8, 'spiral has many samples');
      formPoints(0, 1).forEach(function (p) { assert.ok(isFinite(p.x) && isFinite(p.y), 'spiral finite'); });

      // seating is STABLE and inside the outermost ring
      var n = { ring: 1, theta: 0.3 };
      var s1 = seat(n), s2 = seat(n);
      assert.strictEqual(s1.x, s2.x, 'seat must be deterministic');
      assert.ok(Math.hypot(s1.x, s1.y) <= 1.11, 'seat stays inside the rose');
      // an out-of-range ring must clamp rather than land at undefined
      assert.ok(isFinite(seat({ ring: 99, theta: 0 }).x), 'ring clamps');
      assert.ok(isFinite(seat({}).x), 'a node with no seat fields still seats');

      // visual mapping: log scale, and an EMPTY document must not vanish or NaN
      var vEmpty = visual({});
      assert.ok(vEmpty.size > 0 && isFinite(vEmpty.size), 'empty node still has a figure');
      assert.strictEqual(vEmpty.spokes, 0);
      var vBig = visual({ mass: 1412, evidence: 2.05, structure: 0.57, doubt: 0.14 });
      assert.ok(vBig.size > vEmpty.size, 'more words → larger');
      assert.ok(visual({ mass: 14120 }).size < visual({ mass: 1412 }).size * 2,
        'mass must be LOG scaled — 10x words must not be 10x figure');
      assert.ok(vBig.bright > vEmpty.bright, 'evidence brightens');
      assert.ok(visual({ doubt: 99 }).jitter <= 0.05, 'jitter is clamped');
      assert.ok(visual({ structure: 99 }).spokes <= 6, 'spokes are clamped');

      console.log('🟢 codex core PASS — forms closed and distinct, seats deterministic, '
        + 'qualities log-scaled and clamped');
      return;
    }
  }

  if (typeof window === 'undefined') return;
  root.__codex = API;

  // ── browser ───────────────────────────────────────────────────────────────────────────────────
  var THREE_OK = !!window.THREE;
  var group = null, brushGroup = null, index = null, mode = 'compass', flat = false;
  var picked = null, brushPts = [];

  function $(id) { return document.getElementById(id); }

  function line(pts, colour, opacity, close) {
    var g = new THREE.BufferGeometry(), arr = [];
    for (var i = 0; i < pts.length; i++) arr.push(pts[i].x, pts[i].y, pts[i].z || 0);
    if (close && pts.length > 2) arr.push(pts[0].x, pts[0].y, pts[0].z || 0);
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    return new THREE.Line(g, new THREE.LineBasicMaterial({
      color: colour, transparent: true, opacity: opacity, depthWrite: false }));
  }

  function buildNodes(scene, forms) {
    if (!THREE_OK || !scene || !index) return;
    if (group) { scene.remove(group); }
    group = new THREE.Group();
    var byKey = {};
    (forms || index.forms || []).forEach(function (f) { byKey[f.key] = f; });

    index.nodes.forEach(function (n) {
      var f = byKey[n.form] || { sides: 3 };
      var v = visual(n.qualities);
      var s = seat(n);
      var isFolder = n.kind === 'folder';
      var col = isFolder ? 0xf5c46b : (n.layer === 'library' ? 0x7dd3c0 : 0xa78bfa);

      var pts = formPoints(f.sides, v.size).map(function (p) {
        return { x: s.x + p.x, y: s.y + p.y, z: isFolder ? 0 : (n.ring - 1) * 0.12 };
      });
      var fig = line(pts, col, v.bright, f.sides > 2);
      fig.userData.node = n;
      group.add(fig);

      // internal rays = how organised the document is
      for (var k = 0; k < v.spokes; k++) {
        var a = (k / Math.max(1, v.spokes)) * Math.PI * 2;
        group.add(line([
          { x: s.x, y: s.y, z: pts[0].z },
          { x: s.x + Math.cos(a) * v.size * 0.8, y: s.y + Math.sin(a) * v.size * 0.8, z: pts[0].z }
        ], col, v.bright * 0.5));
      }
      // a tether to the centre, so the rose reads as one figure rather than scattered marks
      group.add(line([{ x: 0, y: 0, z: 0 }, { x: s.x, y: s.y, z: pts[0].z }], col, 0.1));
    });
    scene.add(group);
    group.visible = false;
  }

  // ── the gaussian 4D brush ─────────────────────────────────────────────────────────────────────
  // Paints gaussian-distributed points into 4-space at the pointer. Box-Muller gives a true gaussian;
  // Math.random() alone would give a uniform blob and the name would be wrong.
  function gaussPair() {
    var u = Math.max(1e-9, Math.random()), v = Math.random();
    var r = Math.sqrt(-2 * Math.log(u));
    return [r * Math.cos(2 * Math.PI * v), r * Math.sin(2 * Math.PI * v)];
  }

  function brushAt(x, y, sigma, n) {
    var out = [], s = sigma || 0.07;
    for (var i = 0; i < (n || 24); i++) {
      var a = gaussPair(), b = gaussPair();
      out.push({ x: x + a[0] * s, y: y + a[1] * s, z: b[0] * s * 0.6, w: b[1] * s * 1.2 });
    }
    return out;
  }
  API.brushAt = brushAt;
  API.gaussPair = gaussPair;

  function rebuildBrush(scene) {
    if (!THREE_OK || !scene) return;
    if (brushGroup) scene.remove(brushGroup);
    brushGroup = new THREE.Group();
    if (brushPts.length) {
      var g = new THREE.BufferGeometry(), arr = new Float32Array(brushPts.length * 3);
      for (var i = 0; i < brushPts.length; i++) {
        arr[i * 3] = brushPts[i].x; arr[i * 3 + 1] = brushPts[i].y; arr[i * 3 + 2] = brushPts[i].z;
      }
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      brushGroup.add(new THREE.Points(g, new THREE.PointsMaterial({
        color: 0xff7a5c, size: 0.028, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false })));
    }
    scene.add(brushGroup);
  }

  // ── mode switching, mirroring the forge ───────────────────────────────────────────────────────
  function setMode(m) {
    mode = m;
    ['compass', 'codex', 'brush'].forEach(function (k) {
      var b = $('btn-' + k); if (b) b.classList.toggle('active', k === m);
    });
    var f = root.__compass && root.__compass.field ? root.__compass.field() : null;
    if (group) group.visible = (m === 'codex');
    if (root.__compass && root.__compass.setFieldVisible) root.__compass.setFieldVisible(m !== 'codex');
    var panel = $('nodeinfo'); if (panel && m !== 'codex') panel.style.display = 'none';
    var hint = $('modehint');
    if (hint) {
      hint.textContent = m === 'compass' ? 'ten bearings — your Hypersigil'
        : m === 'codex' ? index ? (index.counts.nodes + ' nodes · measured from real files') : 'codex'
        : 'drag to paint gaussian points in 4-space';
    }
    return mode;
  }
  API.setMode = setMode;
  API.mode = function () { return mode; };
  API.flat = function () { return flat; };
  API.nodeCount = function () { return index ? index.nodes.length : 0; };
  API.brushCount = function () { return brushPts.length; };

  function setFlat(v, scene) {
    flat = !!v;
    var b = $('btn-flat'); if (b) { b.classList.toggle('active', flat); b.textContent = flat ? '▦' : '◱'; }
  }
  API.setFlat = setFlat;

  function showNode(n) {
    var p = $('nodeinfo'); if (!p || !n) return;
    picked = n;
    var q = n.qualities || {};
    p.style.display = 'block';
    p.innerHTML = '<div class="ni-t">' + esc(n.title) + '</div>'
      + '<div class="ni-p">' + esc(n.path) + '</div>'
      + '<div class="ni-q">'
      + qchip('form', n.form) + qchip('layer', n.layer)
      + qchip('mass', (q.mass || 0) + 'w') + qchip('evidence', q.evidence || 0)
      + qchip('structure', q.structure || 0) + qchip('doubt', q.doubt || 0)
      + '</div>'
      + (n.excerpt ? '<div class="ni-x">' + esc(n.excerpt) + '</div>' : '')
      + (n.children ? '<div class="ni-x">' + n.children + ' child node(s)</div>' : '');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function qchip(k, v) { return '<span><b>' + esc(k) + '</b> ' + esc(v) + '</span>'; }
  API.showNode = showNode;
  API.picked = function () { return picked; };

  API.load = async function (scene) {
    try {
      var r = await fetch('/dreamfield1/compass/codex.json', { cache: 'no-store' });
      if (!r.ok) return null;
      index = await r.json();
    } catch (e) { index = null; }
    if (index && scene) buildNodes(scene, index.forms);
    return index;
  };
  API.index = function () { return index; };
  API.rebuildBrush = rebuildBrush;
  API.addBrush = function (pts, scene) {
    brushPts = brushPts.concat(pts);
    if (brushPts.length > 4000) brushPts = brushPts.slice(-4000);   // bounded, no unbounded growth
    rebuildBrush(scene);
  };
  API.clearBrush = function (scene) { brushPts = []; rebuildBrush(scene); };
  API.brushPoints = function () { return brushPts.slice(); };
  API.group = function () { return group; };
})(typeof window !== 'undefined' ? window : globalThis);
