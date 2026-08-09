/* THE COMPASS — stage D of the Hypersigil sequence, as a V01 sub-app.

   Renders the ten bearings of a Hypersigil as a radial volumetric field, rotating through a real 4D
   double rotation. Reads identity from the sovereign keypair and the forged sigil; invents nothing.

   Three honesty rules are enforced in code below, not just in comments:
     1. Scores are NEVER fabricated. No sigil forged → every axis reads 0 and says UNFORGED.
     2. "Gaussian splat" here means a gaussian-falloff sprite with additive blending, NOT 3D Gaussian
        Splatting. No trained model, no spherical harmonics, no splat rasteriser.
     3. The 4D rotation is a genuine isoclinic double rotation in the xw and yz planes, then a
        perspective projection from w. It is not a 3D spin dressed up.

   Node self-test: `node public/dreamfield1/compass/compass.js`
   Exposes window.__compass for the live checks. */
(function (root) {
  'use strict';

  // The ten bearings, in the order the Hypersigil contract declares them
  // (rnd/MIRROR-UX-INTERFACE-MAP.md → `Hypersigil` public Compass projection).
  var AXES = [
    { key: 'xp',      label: 'XP',      src: 'ledger' },
    { key: 'mp',      label: 'MP',      src: 'ledger' },
    { key: 'comms',   label: 'COMMS',   src: 'ledger' },
    { key: 'focus',   label: 'FOCUS',   src: 'mixed'  },
    { key: 'will',    label: 'WILL',    src: 'ledger' },
    { key: 'joy',     label: 'JOY',     src: 'self'   },
    { key: 'service', label: 'SERVICE', src: 'ledger' },
    { key: 'eros',    label: 'EROS',    src: 'self'   },
    { key: 'ground',  label: 'GROUND',  src: 'self'   },
    { key: 'flow',    label: 'FLOW',    src: 'mixed'  }
  ];

  // ── pure geometry, unit-testable without a browser ────────────────────────────────────────────

  // A genuine 4D isoclinic double rotation: xw and yz planes turn together.
  function rotate4(p, a) {
    var ca = Math.cos(a), sa = Math.sin(a);
    return {
      x: p.x * ca - p.w * sa,
      y: p.y * ca - p.z * sa,
      z: p.y * sa + p.z * ca,
      w: p.x * sa + p.w * ca
    };
  }

  // Perspective projection from 4D to 3D. Points further along +w read smaller and fainter, which is
  // what makes the double rotation legible as a turn through a dimension rather than a wobble.
  function project4(p, dist) {
    var d = dist || 3.2;
    var k = d / (d - p.w);
    return { x: p.x * k, y: p.y * k, z: p.z * k, k: k };
  }

  // Where an axis sits on the compass rose, lifted into 4D.
  function axisDir(i, n) {
    var t = (i / n) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.cos(t), y: Math.sin(t), z: 0, w: 0 };
  }

  // Gaussian falloff — the shape of every sprite and of the density along an axis.
  function gauss(x, sigma) { var s = sigma || 1; return Math.exp(-(x * x) / (2 * s * s)); }

  // Scores arrive from the server and are NOT trusted blindly: clamp to 0..100 and treat anything
  // missing or non-finite as 0. A malformed payload must read as "no bearing", never as a wild spike.
  function readScores(sigil) {
    var out = {}, any = false;
    for (var i = 0; i < AXES.length; i++) {
      var raw = sigil && sigil.scores ? sigil.scores[AXES[i].key] : undefined;
      var v = (typeof raw === 'number' && isFinite(raw)) ? Math.max(0, Math.min(100, raw)) : 0;
      out[AXES[i].key] = v;
      if (v > 0) any = true;
    }
    out.__any = any;
    return out;
  }

  var API = { AXES: AXES, rotate4: rotate4, project4: project4, axisDir: axisDir, gauss: gauss,
    readScores: readScores };

  // ── node self-test ────────────────────────────────────────────────────────────────────────────
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // a 4D rotation must preserve length — the single strongest check that it is a real rotation
      var p = { x: 0.3, y: -0.7, z: 0.2, w: 0.6 };
      var len = function (q) { return Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w); };
      for (var a = 0; a < 6.5; a += 0.37) {
        assert.ok(Math.abs(len(rotate4(p, a)) - len(p)) < 1e-12, '4D rotation must preserve length');
      }
      // and a full turn must return the point to itself
      var full = rotate4(p, Math.PI * 2);
      assert.ok(Math.abs(full.x - p.x) < 1e-9 && Math.abs(full.w - p.w) < 1e-9, '2pi returns identity');
      // isoclinic: it is NOT the identity at pi/2 (a real 4D turn, not a no-op)
      assert.ok(Math.abs(rotate4(p, Math.PI / 2).x - p.x) > 0.1, 'quarter turn must actually move it');

      // projection: +w reads larger (nearer), -w smaller. Guard the sign, it is easy to invert.
      assert.ok(project4({ x: 1, y: 0, z: 0, w: 0.5 }).k > project4({ x: 1, y: 0, z: 0, w: -0.5 }).k,
        '+w must project nearer than -w');

      // ten axes evenly spaced, first one straight up
      assert.strictEqual(AXES.length, 10, 'the contract declares exactly ten bearings');
      var d0 = axisDir(0, 10);
      assert.ok(Math.abs(d0.x) < 1e-12 && Math.abs(d0.y + 1) < 1e-12, 'axis 0 points up (-y screen up)');
      var seen = {};
      for (var i = 0; i < 10; i++) { var d = axisDir(i, 10); seen[d.x.toFixed(6) + ',' + d.y.toFixed(6)] = 1; }
      assert.strictEqual(Object.keys(seen).length, 10, 'no two axes may coincide');

      // gaussian: peak at 0, monotone decreasing, never negative
      assert.strictEqual(gauss(0), 1);
      assert.ok(gauss(1) > gauss(2) && gauss(2) > 0, 'gaussian falls off and stays positive');

      // THE HONESTY TEST: no sigil, or a malformed one, must read as all-zero and any=false.
      var none = readScores(null);
      assert.strictEqual(none.__any, false, 'no sigil must produce no bearing');
      for (var j = 0; j < AXES.length; j++) assert.strictEqual(none[AXES[j].key], 0);
      var junk = readScores({ scores: { xp: NaN, mp: 'lots', will: -40, joy: 900, flow: Infinity } });
      assert.strictEqual(junk.xp, 0, 'NaN reads 0');
      assert.strictEqual(junk.mp, 0, 'a string reads 0');
      assert.strictEqual(junk.will, 0, 'negative clamps to 0');
      assert.strictEqual(junk.joy, 100, 'above range clamps to 100');
      assert.strictEqual(junk.flow, 0, 'Infinity reads 0');
      assert.strictEqual(junk.__any, true, 'joy survived, so there IS a bearing');

      console.log('🟢 compass core PASS — 4D rotation is length-preserving, ten axes distinct, '
        + 'scores never fabricated');
      return;
    }
  }

  if (typeof window === 'undefined') return;
  root.__compass = API;

  // ── browser ───────────────────────────────────────────────────────────────────────────────────
  var $ = function (id) { return document.getElementById(id); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var scene, cam, rend, field, spokes, ring, raf = 0, t0 = 0;
  var scores = readScores(null), started = false;

  // A gaussian sprite, drawn once. This is where the "splat" look comes from — an additively blended
  // radial falloff, not a rasterised 3D gaussian.
  function gaussSprite() {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d'); if (!g) return null;
    var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (var i = 0; i <= 10; i++) {
      var x = i / 10;
      grd.addColorStop(x, 'rgba(255,255,255,' + gauss(x * 2.1).toFixed(4) + ')');
    }
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    var tex = new THREE.Texture(c); tex.needsUpdate = true; return tex;
  }

  function build() {
    var cv = $('cv'); if (!cv || !window.THREE) return false;
    scene = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.01, 100);
    cam.position.set(0, 0, 3.05);
    rend = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    rend.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    rend.setSize(innerWidth, innerHeight);

    var tex = gaussSprite();

    // the volumetric field: points along each bearing, density gaussian about the axis
    var PER = 190, N = AXES.length * PER;
    var pos = new Float32Array(N * 3), col = new Float32Array(N * 3), base = [];
    var inkC = new THREE.Color('#7dd3c0'), lavC = new THREE.Color('#a78bfa');
    for (var a = 0; a < AXES.length; a++) {
      var dir = axisDir(a, AXES.length);
      for (var i = 0; i < PER; i++) {
        var u = i / (PER - 1);                       // 0..1 along the bearing
        var spread = 0.055 + u * 0.085;              // widens outward
        var jx = (Math.random() - 0.5) * spread, jy = (Math.random() - 0.5) * spread;
        var jz = (Math.random() - 0.5) * spread * 1.5;
        // the 4th coordinate is what the double rotation acts on; seeded per point so the field
        // has genuine hyper-depth rather than a flat disc pushed through w
        var jw = (Math.random() - 0.5) * 0.5;
        var idx = a * PER + i;
        base.push({ a: a, u: u, x: dir.x + jx, y: dir.y + jy, z: jz, w: jw });
        var c = inkC.clone().lerp(lavC, u);
        col[idx * 3] = c.r; col[idx * 3 + 1] = c.g; col[idx * 3 + 2] = c.b;
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    field = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.05, map: tex, vertexColors: true, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    }));
    field.userData.base = base;
    scene.add(field);

    // the rose: ten faint spokes, always visible so an unforged compass still reads as a compass
    var sg = new THREE.BufferGeometry(), sp = [];
    for (var s = 0; s < AXES.length; s++) {
      var d = axisDir(s, AXES.length);
      sp.push(0, 0, 0, d.x * 1.16, d.y * 1.16, 0);
    }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    spokes = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({
      color: 0x2a3358, transparent: true, opacity: 0.85 }));
    scene.add(spokes);

    var rg = new THREE.RingGeometry(1.155, 1.168, 128);
    ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({
      color: 0x7dd3c0, transparent: true, opacity: 0.24, side: THREE.DoubleSide }));
    scene.add(ring);

    addEventListener('resize', onResize, { passive: true });
    return true;
  }

  function onResize() {
    if (!rend || !cam) return;
    cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    rend.setSize(innerWidth, innerHeight);
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!rend || !scene || !cam || !field) return;
    if (!t0) t0 = ts;
    var t = (ts - t0) / 1000;
    var ang = reduced ? 0.6 : t * 0.16;              // the 4D turn
    var spin = reduced ? 0 : t * 0.05;

    var base = field.userData.base, arr = field.geometry.attributes.position.array;
    for (var i = 0; i < base.length; i++) {
      var b = base[i];
      // reach along the bearing is the SCORE — an unforged compass collapses to its centre, which is
      // the truthful picture of having no bearing yet
      var reach = 0.12 + (scores[AXES[b.a].key] / 100) * 1.0;
      var p = rotate4({ x: b.x * b.u * reach, y: b.y * b.u * reach, z: b.z, w: b.w }, ang);
      var q = project4(p);
      arr[i * 3] = q.x; arr[i * 3 + 1] = q.y;
      arr[i * 3 + 2] = field.userData.flat ? 0 : q.z;
    }
    field.geometry.attributes.position.needsUpdate = true;
    field.rotation.z = spin;
    if (spokes) spokes.rotation.z = spin;
    if (ring) ring.rotation.z = -spin * 0.5;
    rend.render(scene, cam);
  }

  // ── identity ──────────────────────────────────────────────────────────────────────────────────
  function b64ToBytes(s) {
    try {
      var bin = atob(String(s || '').replace(/-/g, '+').replace(/_/g, '/'));
      var out = []; for (var i = 0; i < bin.length; i++) out.push(bin.charCodeAt(i) & 0xff);
      return out;
    } catch (e) { return []; }
  }

  function setState(txt, colour) {
    var el = $('statetxt'); if (el) el.textContent = txt;
    var d = document.querySelector('#state .dot');
    if (d && colour) { d.style.background = colour; }
    var s = $('state'); if (s && colour) s.style.color = colour;
  }

  function paintLegend() {
    var el = $('legend'); if (!el) return;
    el.innerHTML = '';
    for (var i = 0; i < AXES.length; i++) {
      var v = scores[AXES[i].key];
      var d = document.createElement('div');
      d.className = 'ax' + (v > 0 ? '' : ' zero');
      // PROVENANCE, VISIBLE — not hidden in a title attribute. A tooltip does not exist on a phone,
      // which is where master reads this, so "where did this number come from" was unanswerable on the
      // device it matters on. Every axis now carries its source as a mark you can see:
      //   ◆ ledger-derived — computed from recorded activity, not asserted
      //   ○ self-reported  — you said so; nothing verified it
      //   ◐ mixed          — partly each
      // This is the smallest honest version of wish-1786265883123: a number shown about a person should
      // say how it was arrived at, at the moment it is shown.
      var mark = AXES[i].src === 'ledger' ? '◆' : AXES[i].src === 'self' ? '○' : '◐';
      var srcWord = AXES[i].src === 'ledger' ? 'derived from the ledger'
        : AXES[i].src === 'self' ? 'self-reported — nothing verified it' : 'mixed source';
      d.title = AXES[i].label + ' — ' + srcWord;
      d.setAttribute('data-src', AXES[i].src);
      d.innerHTML = '<span class="pv" aria-label="' + srcWord + '">' + mark + '</span>'
        + '<span>' + AXES[i].label + '</span><span class="v">' + v + '</span>';
      el.appendChild(d);
    }
  }

  async function identify() {
    var note = $('note');
    var ik = root.Identikey, hs = root.Hypersigil;
    if (!ik || !hs) {
      setState('NO KEYRING', '#ff7a5c');
      if (note) note.innerHTML = '<b>The keyring did not load.</b> identikey.js / hypersigil.js are '
        + 'served from /farmforge/lib/ and this page only reads them — it cannot forge without them.';
      return;
    }
    var me = null;
    try { me = await ik.mine(); } catch (e) { me = null; }
    if (!me || !me.pub) {
      setState('NO KEY', '#f5c46b');
      if (note) note.innerHTML = '<b>No sovereign key on this device yet.</b> The Compass needs one to '
        + 'derive anything — it is minted at the Threshold, and the private half never leaves this origin.';
      return;
    }

    var pubBytes = b64ToBytes(me.pub);
    // Tonal, Bija and the glyph seed are DERIVED FROM THE KEY ALONE — real even with nothing forged
    var tonal = null, bija = null;
    try { tonal = hs.tonalFor(pubBytes); } catch (e) { /* leave null; reported as — below */ }
    try { bija = hs.bijaFor(me.name || '', '', pubBytes); } catch (e) { /* same */ }

    if ($('ren')) $('ren').textContent = me.short || me.name || '—';
    if ($('tonal')) $('tonal').textContent = tonal && tonal.name ? tonal.name : '—';
    if ($('bija')) $('bija').textContent = bija ? String(bija) : '—';
    if ($('wt1')) $('wt1').textContent = me.name || '';

    // Now the forged sigil, if there is one. Ask the LIST first — it always answers 200, whereas
    // /api/hypersigil/<name> correctly 404s for an unforged key and that 404 is logged by the browser
    // as a console error on every single load. An expected, handled absence must not look like a fault:
    // "zero console errors" is the bar, and a gate that cries wolf trains you to ignore it.
    var sig = null;
    try {
      var lr = await fetch('/api/hypersigil', { cache: 'no-store' });
      if (lr.ok) {
        var lj = await lr.json();
        var list = (lj && (lj.hypersigils || lj.items)) || [];
        var found = null;
        for (var k = 0; k < list.length; k++) {
          var it = list[k];
          if (it && (it.wt1 === me.name || it.name === me.name)) { found = it; break; }
        }
        if (found) {
          // it exists, so the detail call will be a 200
          var r = await fetch('/api/hypersigil/' + encodeURIComponent(me.name), { cache: 'no-store' });
          sig = r.ok ? await r.json().then(function (j) { return j && (j.hypersigil || j.sigil || j); })
                     : found;
        }
      }
    } catch (e) { sig = null; }

    scores = readScores(sig);
    paintLegend();

    if (sig && sig.telos && $('telos')) $('telos').textContent = sig.telos;

    if (!sig || !scores.__any) {
      setState('UNFORGED', '#f5c46b');
      if (note) note.innerHTML = '<b>Nothing forged yet — so every bearing reads zero.</b> '
        + 'Your name, Tonal and Bija above are real: they derive from your key alone. The ten scores '
        + 'come from a forged Hypersigil, and this compass will not invent them to look impressive.';
    } else {
      setState('BEARING SET', '#7dd3c0');
      if (note) note.style.display = 'none';
    }
  }

  // ── the threshold ─────────────────────────────────────────────────────────────────────────────
  function begin() {
    if (started) return;
    started = true;
    var g = $('gate'); if (g) g.classList.add('gone');
    var h = $('hud'); if (h) h.classList.add('on');
    setTimeout(function () { if (g) g.style.display = 'none'; }, 950);
    if (build()) raf = requestAnimationFrame(frame);
    identify();
    var cx = root.__codex;
    if (cx && cx.load) {
      cx.load(scene).then(function () {
        wireTools();
        cx.setMode('compass');
        var tb = $('toolbar'); if (tb) tb.classList.add('on');
        var mh = $('modehint'); if (mh) mh.classList.add('on');
      });
    }
  }

  function ready() {
    paintLegend();
    var b = $('start');
    if (b) {
      b.addEventListener('click', begin);
      b.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); begin(); }
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();

  // ── hooks the Codex layer calls ───────────────────────────────────────────────────────────────
  API.field = function () { return field; };
  API.scene = function () { return scene; };
  API.setFieldVisible = function (v) {
    if (field) field.visible = !!v;
    if (spokes) spokes.visible = !!v;
    if (ring) ring.visible = !!v;
    var lg = $('legend'); if (lg) lg.style.display = v ? 'flex' : 'none';
  };

  // pointer → world, on the z=0 plane the rose lives on. A raycast is overkill for a flat plane and
  // would need a mesh to hit; this is the same answer with no invisible geometry to keep in sync.
  function toWorld(ev) {
    if (!cam) return null;
    var r = rend.domElement.getBoundingClientRect();
    var x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    var y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    var v = new THREE.Vector3(x, y, 0.5).unproject(cam);
    var dir = v.sub(cam.position).normalize();
    if (Math.abs(dir.z) < 1e-6) return null;
    var t = -cam.position.z / dir.z;
    return { x: cam.position.x + dir.x * t, y: cam.position.y + dir.y * t };
  }

  function nearestNode(w) {
    var cx = root.__codex; if (!cx || !cx.index || !cx.index()) return null;
    var best = null, bd = 0.13;                       // a real hit radius, not "closest at any distance"
    cx.index().nodes.forEach(function (n) {
      var s = cx.seat(n), d = Math.hypot(s.x - w.x, s.y - w.y);
      if (d < bd) { bd = d; best = n; }
    });
    return best;
  }

  function wireTools() {
    var cx = root.__codex; if (!cx) return;
    ['compass', 'codex', 'brush'].forEach(function (m) {
      var b = $('btn-' + m);
      if (b) b.addEventListener('click', function () { cx.setMode(m); });
    });
    var fb = $('btn-flat');
    if (fb) fb.addEventListener('click', function () {
      cx.setFlat(!cx.flat());
      // flatten = drop the rose to a plane; the 4D turn keeps running, it just has no z to show
      if (field) field.userData.flat = cx.flat();
      var g = cx.group(); if (g) g.scale.z = cx.flat() ? 0.001 : 1;
    });
    var cb = $('btn-clear');
    if (cb) cb.addEventListener('click', function () { cx.clearBrush(scene); });

    var cv = $('cv'); if (!cv) return;
    var painting = false;
    function paint(ev) {
      if (cx.mode() !== 'brush') return;
      var w = toWorld(ev); if (!w) return;
      cx.addBrush(cx.brushAt(w.x, w.y, 0.06, 14), scene);
    }
    cv.addEventListener('pointerdown', function (ev) {
      var w = toWorld(ev); if (!w) return;
      if (cx.mode() === 'codex') { var n = nearestNode(w); if (n) cx.showNode(n); return; }
      if (cx.mode() === 'brush') { painting = true; cv.setPointerCapture(ev.pointerId); paint(ev); }
    });
    cv.addEventListener('pointermove', function (ev) { if (painting) paint(ev); });
    cv.addEventListener('pointerup', function (ev) {
      painting = false;
      try { cv.releasePointerCapture(ev.pointerId); } catch (e) { /* capture may already be gone */ }
    });

    addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var k = e.key.toLowerCase();
      if (k === 'c') cx.setMode('compass');
      else if (k === 'x') cx.setMode('codex');
      else if (k === 'b') cx.setMode('brush');
      else if (k === 'v') { var fb2 = $('btn-flat'); if (fb2) fb2.click(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') cx.clearBrush(scene);
    });
  }

  API.begin = begin;
  API.state = function () {
    return { started: started, scores: scores, any: !!scores.__any,
      hasField: !!field, axes: AXES.length };
  };
})(typeof window !== 'undefined' ? window : globalThis);
