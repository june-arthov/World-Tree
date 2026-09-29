/* field-mycelia-render.js — the mycelium, rendered (P2 of rnd/MYCELIA-VIEW-PHASES.md).
 *
 * P1 (field-mycelia.js) computes the strands; this draws them. Given a golden-thread graph
 * ({nodes with x/y/z positions, edges}), it renders each typed relationship as a curved Three.js
 * line — colour + weight by type — inside a named 'mycelia' group, with a toggle and per-type
 * visibility (the "special view settings"). The raycaster (P3) reads strand.userData.{metrics,type}.
 *
 * Degrades gracefully: without CatmullRomCurve3/Line it stands up a plain Group per strand (the
 * smoke harness has a thin THREE stub), so the logic is testable headless.
 *
 *   var m = FieldMyceliaRender.mount(THREE, scene, { visibleTypes:null });
 *   m.draw(graph);            // graph.nodes carry x/y/z (resolved by the caller — GPS→field, scouts→field)
 *   m.setVisible(['crisis','emergency']);  m.toggle();
 */
(function (root) {
  'use strict';

  // pure: the curve points a strand carries (delegates to the P1 strand)
  function strandPoints(strand) {
    return (strand && strand.points) ? strand.points : [];
  }

  // pure: the "raytrace cast" readout — a hit strand's userData -> one HUD line
  // "🤝 friend · 40 u · 12° up · dir(0.30, 0.10, -0.90)"
  function readout(hit) {
    if (!hit) return null;
    var m = hit.metrics || {};
    var dir = m.direction;
    var s = (hit.glyph || '·') + ' ' + (hit.type || '?');
    if (m.distance != null) s += ' · ' + (m.distance >= 10 ? Math.round(m.distance) : (+m.distance).toFixed(1)) + ' u';
    if (m.angleFromUp != null) s += ' · ' + Math.round(m.angleFromUp) + '° up';
    if (dir && typeof dir.x === 'number') s += ' · dir(' + dir.x.toFixed(2) + ', ' + dir.y.toFixed(2) + ', ' + dir.z.toFixed(2) + ')';
    return s;
  }

  // pure: a smooth 0..1 pulse over a period (sin² — rises and falls gently, no hard edges)
  function pulse(tMs, periodMs) {
    periodMs = periodMs || 2000;
    var ph = ((+tMs || 0) % periodMs) / periodMs;   // 0..1 within the period
    var s = Math.sin(ph * Math.PI);
    return s * s;
  }

  function mount(THREE, scene, opts) {
    if (!THREE || !scene) return null;
    opts = opts || {};
    var Mycelia = root.FieldMycelia;
    var resolver = opts.resolve || (root.FieldResolve && root.FieldResolve.resolvePosition) || null;   // optional node → {x,y,z}
    var group = new THREE.Group();
    group.name = 'mycelia';
    scene.add(group);
    var lines = [];
    var glows = [];   // strand glow materials — pulsed by the shared animation loop
    var visibleTypes = opts.visibleTypes || null;   // null = all types visible

    // the strand animation: the glows breathe on a shared clock (subtle, alive, not distracting)
    var _pulseOn = false;
    function ensurePulse() {
      if (_pulseOn || typeof requestAnimationFrame === 'undefined' && typeof setTimeout === 'undefined') return;
      _pulseOn = true;
      var raf = (typeof requestAnimationFrame !== 'undefined') ? requestAnimationFrame : function (cb) { setTimeout(cb, 16); };
      (function loop() {
        var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        var p = pulse(now, 2400);
        for (var i = 0; i < glows.length; i++) {
          var g = glows[i];
          if (g) g.opacity = 0.10 + 0.12 * p;
        }
        raf(loop);
      })();
    }

    function clear() {
      lines.forEach(function (l) {
        try {
          group.remove(l);
          if (l.traverse) l.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
          if (l.geometry) l.geometry.dispose(); if (l.material) l.material.dispose();
        } catch (e) {}
      });
      lines = [];
      glows = [];
    }

    function draw(graph) {
      clear();
      if (!Mycelia || !graph) return 0;
      var nodes = graph.nodes;
      if (resolver) {
        nodes = nodes.map(function (n) { var p = resolver(n); return p ? Object.assign({}, n, p) : n; });
      }
      var strands = Mycelia.myceliaGraph(nodes, graph.edges).strands;
      strands.forEach(function (s) {
        if (visibleTypes && visibleTypes.indexOf(s.type) < 0) return;
        var pts = s.points.map(function (p) { return new THREE.Vector3(p.x, p.y, p.z); });
        var line;
        if (THREE.CatmullRomCurve3 && THREE.TubeGeometry && THREE.Mesh) {
          // tube + glow — the strand is a 3D tube (thickness by relationship weight) with an additive halo
          var curve = new THREE.CatmullRomCurve3(pts);
          var r = 0.025 + ((s.weight || 1) * 0.012);   // thickness by relationship weight
          line = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r, 8, false),
            new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: 0.78 }));
          var glowMat = new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false });
          line.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r * 3, 8, false), glowMat));
          glows.push(glowMat);   // register the glow so the shared pulse loop can breathe it
          ensurePulse();
        } else if (THREE.CatmullRomCurve3 && THREE.BufferGeometry && THREE.Line) {
          var curve2 = new THREE.CatmullRomCurve3(pts);
          var geom = new THREE.BufferGeometry().setFromPoints(curve2.getPoints(24));
          line = new THREE.Line(geom, new THREE.LineBasicMaterial({ color: s.color, transparent: true, opacity: 0.7 }));
        } else {
          // degraded stub — a plain Group standing in for the strand (thin-THREE smoke harness)
          line = new THREE.Group();
          if (pts[0]) line.position = pts[0];
        }
        line.userData = { from: s.from, to: s.to, type: s.type, metrics: s.metrics, glyph: s.glyph };
        group.add(line);
        lines.push(line);
      });
      return lines.length;
    }

    function setVisible(types) { visibleTypes = types; }
    function toggle() { group.visible = !group.visible; return group.visible; }
    // the raytrace cast (P3): hover a strand -> its {type, metrics, glyph} for the readout
    function pick(raycaster, camera, pointer) {
      if (!THREE.Raycaster || !raycaster || !camera || !pointer) return null;
      try {
        raycaster.setFromCamera(pointer, camera);
        var hits = raycaster.intersectObjects(lines, false);
        return (hits.length && hits[0].object && hits[0].object.userData) ? hits[0].object.userData : null;
      } catch (e) { return null; }
    }

    return { group: group, draw: draw, clear: clear, setVisible: setVisible, toggle: toggle, pick: pick, count: function () { return lines.length; } };
  }

  var API = { mount: mount, strandPoints: strandPoints, readout: readout, pulse: pulse };
  root.FieldMyceliaRender = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test (a thin THREE stub — the same shape the smoke harness uses) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var Vec3 = function (x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; };
    var Group = function () { this.children = []; this.visible = true; this.name = ''; this.position = new Vec3(); };
    Group.prototype.add = function (c) { this.children.push(c); };
    Group.prototype.remove = function (c) { var i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); };
    var THREE = { Group: Group, Vector3: Vec3 };   // no CatmullRomCurve3/Line -> the degraded path

    // a fake FieldMycelia (the real one is required by the browser; here we stub the graph fold)
    root.FieldMycelia = {
      myceliaGraph: function (nodes, edges) {
        return { strands: edges.map(function (e) {
          var a = nodes[0], b = nodes[1];
          return { from: e.from, to: e.to, type: e.type, color: 0xffffff, weight: 2, glyph: '?',
            metrics: { distance: 5 }, points: [{ x: a.x, y: a.y, z: a.z }, { x: b.x, y: b.y, z: b.z }, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 1, z: 0 }] };
        }) };
      }
    };

    var scene = new Group();
    var m = mount(THREE, scene);
    assert.ok(m, 'mounts against a thin THREE');

    var g = { nodes: [{ id: 'a', x: 0, y: 0, z: 0 }, { id: 'b', x: 5, y: 0, z: 0 }],
      edges: [{ from: 'a', to: 'b', type: 'friend' }, { from: 'a', to: 'b', type: 'crisis' }] };
    assert.strictEqual(m.draw(g), 2, 'draws two strands');

    m.setVisible(['crisis']);
    assert.strictEqual(m.draw(g), 1, 'per-type filter hides the friend');
    assert.ok(m.toggle() === false && m.toggle() === true, 'the toggle flips the group');

    // P3 — the raytrace readout: a hit strand -> one HUD line with distance/angle/direction
    assert.strictEqual(readout(null), null, 'no hit -> no readout');
    var line = readout({ type: 'friend', glyph: '🤝', metrics: { distance: 40, angleFromUp: 12, direction: { x: 0.3, y: 0.1, z: -0.9 } } });
    assert.ok(line.indexOf('🤝 friend') === 0, 'readout names the relationship');
    assert.ok(line.indexOf('40 u') >= 0 && line.indexOf('12° up') >= 0, 'readout carries distance + angle');
    assert.ok(line.indexOf('dir(0.30, 0.10, -0.90)') >= 0, 'readout carries the direction vector');
    // pick degrades to null without a THREE.Raycaster (the thin smoke harness has none)
    assert.strictEqual(m.pick(null, null, null), null, 'pick degrades without a Raycaster');

    // the strand animation pulse: 0 at the period start, peaks at half, 0 at the end, smooth in between
    assert.strictEqual(pulse(0, 2000), 0, 'pulse starts at 0');
    assert.strictEqual(pulse(1000, 2000), 1, 'pulse peaks at half the period');
    assert.strictEqual(pulse(2000, 2000), 0, 'pulse returns to 0 at the period');
    assert.ok(pulse(500, 2000) > 0.49 && pulse(500, 2000) < 0.51, 'pulse is ~0.5 a quarter in');

    console.log('🟢 field-mycelia-render PASS — the mycelium, rendered: typed strands, toggle + filter, and the raytrace readout');
  }
})(typeof window !== 'undefined' ? window : globalThis);
