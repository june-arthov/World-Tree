// spatial-markers.js — the spatial nodes, rendered as DOM markers over the field.
//
// Consumes spatial-node.js (the camera relation + sigma) + the live camera to draw glowing dots at
// far-away points, with off-screen edge indicators (the compass). The fleet (scouts), the wishes,
// the presence-in-space — any far point — registers here as a world position + a color, and this
// overlay projects it, fades it by distance, and clamps it to the screen edge when it is out of
// view. One projection + one fade per point, never a mesh.
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // pure — clamp a screen-space point (x,y in [-1,1]) to the screen edge (the off-screen indicator).
  // Returns {x, y, onEdge} — onEdge=true means it was outside and now sits on the rim.
  function clampToEdge(sx, sy, margin) {
    margin = margin || 0.1;
    var m = 1 - margin;
    var ax = Math.abs(sx), ay = Math.abs(sy);
    if (ax <= m && ay <= m) return { x: sx, y: sy, onEdge: false };
    var s = m / Math.max(ax, ay);
    return { x: sx * s, y: sy * s, onEdge: true };
  }

  // pure — the "gather you to each other" edges: pairs of markers within bondDistance world-units.
  // The Wishing Tree's wish, made geometry: the field shows who is NEAR whom, not just who is here.
  function proximityBonds(markers, bondDistance) {
    var names = Object.keys(markers), pairs = [];
    for (var i = 0; i < names.length; i++) {
      for (var j = i + 1; j < names.length; j++) {
        var a = markers[names[i]], b = markers[names[j]];
        if (!a.pos || !b.pos) continue;
        var dx = a.pos.x - b.pos.x, dy = a.pos.y - b.pos.y, dz = a.pos.z - b.pos.z;
        var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d <= bondDistance) pairs.push({ a: names[i], b: names[j], d: d });
      }
    }
    return pairs;
  }

  function mount(opts) {
    opts = opts || {};
    var host = document.createElement('div');
    host.id = 'spatial-markers';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483400;pointer-events:none;overflow:hidden;';
    document.body.appendChild(host);

    var markers = {};      // name -> { pos, color, label, el }
    var arcs = {};         // "a|b" -> { color, alt } — great-circle flights between markers
    var cam = opts.camera || root.__dfCam || null;

    // the bond layer — an SVG for the constellation edges between near travelers
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.style.cssText = 'position:absolute;inset:0;';
    host.appendChild(svg);

    var style = document.createElement('style');
    style.textContent = '@keyframes sm-pulse{0%{box-shadow:0 0 8px 2px #fff,0 0 20px 6px #d4af37;transform:translate(-50%,-50%) scale(1)}50%{box-shadow:0 0 24px 10px #fff,0 0 60px 20px #d4af37;transform:translate(-50%,-50%) scale(2.4)}100%{box-shadow:0 0 8px 2px #fff,0 0 20px 6px #d4af37;transform:translate(-50%,-50%) scale(1)}}';
    document.head.appendChild(style);

    function register(name, pos, color, label, spike, layer, detail) {
      if (pos === null && !color) return null;
      var el = document.createElement('div');
      el.className = 'sm-dot';
      el.style.cssText = 'position:absolute;width:8px;height:8px;border-radius:50%;transform:translate(-50%,-50%);transition:opacity .3s,width .3s,height .3s;';
      if (label) el.title = label;
      el.style.cursor = 'pointer';
      el.addEventListener('click', function (e) { e.stopPropagation(); select(name, e.clientX, e.clientY); });
      host.appendChild(el);
      markers[name] = { pos: pos, getPos: null, color: color || '#d4af37', label: label || '', el: el, spike: spike || 0, layer: layer || 'default', detail: detail || null };
      return markers[name];
    }
    // a marker whose position is a FUNCTION, re-evaluated each frame (a live scout, a moving ship)
    function registerDynamic(name, getPos, color, label, layer) {
      var m = register(name, null, color, label, 0, layer);
      if (m) m.getPos = getPos;
      return m;
    }
    function unregister(name) { var m = markers[name]; if (m) { if (m.el.parentNode) m.el.parentNode.removeChild(m.el); delete markers[name]; } }
    function setCamera(c) { cam = c; }
    // layers — name the data (fleet / wish / event / presence) and toggle each
    var layerVisible = {};
    function setLayerVisible(layer, visible) { layerVisible[layer] = visible !== false; }
    function layers() { var seen = {}; Object.keys(markers).forEach(function (k) { seen[markers[k].layer] = true; }); return Object.keys(seen); }
    // layer OPACITY + BLEND — the layer-stack: per-layer fade and composite mode
    var layerOpacity = {}, layerBlend = {};
    function setLayerOpacity(layer, o) { layerOpacity[layer] = Math.max(0, Math.min(1, Number(o) || 0)); }
    function setLayerBlend(layer, mode) { layerBlend[layer] = mode || 'normal'; }
    // HIGHLIGHT + SELECT — the mouse layer: one layer or one marker can be made to pop
    var highlightedLayer = null, selected = null;
    function highlightLayer(layer, on) { highlightedLayer = on ? layer : null; }
    function select(name, cx, cy) {
      if (selected === name) { selected = null; if (root.InfoCard) root.InfoCard.hide(); return; }   // toggle off
      selected = name;
      pulse(name);
      var m = markers[name];
      if (m && root.InfoCard) {
        var x = (cx != null) ? cx : (m.scr ? m.scr.x : innerWidth / 2);
        var y = (cy != null) ? cy : (m.scr ? m.scr.y : innerHeight / 2);
        var lines = [];
        if (m.detail) {
          Object.keys(m.detail).forEach(function (k) { if (k !== 'name' && k !== 'travel') lines.push(k + ' · ' + m.detail[k]); });
        } else {
          lines.push(m.label || name);
        }
        lines.push('layer · ' + m.layer);
        var opts = null;
        if (m.detail && m.detail.travel) {
          opts = { action: { label: '🚪 travel →', onClick: function () { window.location.href = m.detail.travel; } } };
        }
        root.InfoCard.show((m.detail && m.detail.name) || m.label || name, lines, x, y, opts);
      }
    }
    function isHighlighted(name, layer) { return layer === highlightedLayer || selected === name; }
    // arc(a, b, color, alt) — a great-circle flight between two markers (the constellation's web)
    function arc(nameA, nameB, color, alt) {
      arcs[nameA + '|' + nameB] = { color: color || '#7170ff', alt: alt };
    }
    // pulse(name) — flare a marker: the "call" answer, one light answering another. The Wishing
    // Tree's "find each other before any bot reaches them" — a dreamer signals, the near ones flare.
    function pulse(name) {
      var m = markers[name];
      if (!m) return false;
      m.el.style.animation = 'sm-pulse 0.9s ease-out 3';
      setTimeout(function () { if (m.el) m.el.style.animation = ''; }, 3000);
      return true;
    }

    function project(worldPos, w, h) {
      if (root.THREE && cam && cam.matrixWorldInverse && cam.projectionMatrix) {
        var v = new root.THREE.Vector3(worldPos.x, worldPos.y, worldPos.z);
        v.applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
        if (v.z > 1 || v.z < 0) return null;   // behind the camera
        return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, inFront: true };
      }
      return null;
    }

    function update() {
      var w = innerWidth, h = innerHeight;
      var N = root.SpatialNode;
      Object.keys(markers).forEach(function (k) {
        var m = markers[k];
        if (m.getPos) m.pos = m.getPos();   // refresh a dynamic marker's world position
        if (!m.pos || layerVisible[m.layer] === false) { m.scr = null; m.el.style.opacity = '0'; return; }
        var rel = N ? N.relation(m.pos, cam ? cam.position || cam : { x: 0, y: 0, z: 0 }, cam ? cam.forward || null : null, opts.fov || 70) : null;
        var s = N ? N.markerStyle(rel, { near: opts.near || 20, far: opts.far || 400, baseSize: opts.baseSize || 10, color: m.color }) : null;
        var scr = project(m.pos, w, h);
        if (!scr || !s || !s.show) { m.scr = null; m.el.style.opacity = '0'; return; }
        m.scr = scr;
        m.el.style.left = scr.x + 'px';
        m.el.style.top = scr.y + 'px';
        m.el.style.width = s.size + 'px';
        m.el.style.height = s.size + 'px';
        m.el.style.background = s.color;
        m.el.style.boxShadow = '0 0 ' + (s.size) + 'px ' + s.color;
        // highlight / select — a highlighted layer or a clicked marker pops
        if (isHighlighted(k, m.layer)) {
          m.el.style.width = (s.size * 1.8) + 'px';
          m.el.style.height = (s.size * 1.8) + 'px';
          m.el.style.boxShadow = '0 0 ' + (s.size * 3) + 'px #ffffff, 0 0 ' + (s.size * 2.5) + 'px ' + s.color;
          m.el.style.outline = '1px solid rgba(255,255,255,.85)';
        } else {
          m.el.style.outline = 'none';
        }
        var lo = (layerOpacity[m.layer] == null) ? 1 : layerOpacity[m.layer];
        m.el.style.opacity = String(s.opacity * lo);
        m.el.style.mixBlendMode = layerBlend[m.layer] || 'normal';
      });

      // draw the bonds — near travelers connect with a faint gold thread
      var bondD = opts.bondDistance || 20;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      proximityBonds(markers, bondD).forEach(function (p) {
        var a = markers[p.a], b = markers[p.b];
        if (!a.scr || !b.scr) return;
        var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', a.scr.x); line.setAttribute('y1', a.scr.y);
        line.setAttribute('x2', b.scr.x); line.setAttribute('y2', b.scr.y);
        var t = 1 - (p.d / bondD);   // closer = stronger thread
        line.setAttribute('stroke', '#d4af37');
        line.setAttribute('stroke-opacity', String(0.12 + t * 0.45));
        line.setAttribute('stroke-width', String(0.4 + t * 1.4));
        line.setAttribute('stroke-dasharray', '2 5');
        svg.appendChild(line);
      });

      // draw the arcs — great-circle flights hugging the globe (the constellation's web)
      if (root.GreatCircle) {
        Object.keys(arcs).forEach(function (k) {
          var names = k.split('|');
          var a = markers[names[0]], b = markers[names[1]];
          if (!a || !b || !a.pos || !b.pos) return;
          var pts = root.GreatCircle.greatCircle(a.pos, b.pos, { R: 100, alt: arcs[k].alt || 6, n: 24 });
          var d = '';
          pts.forEach(function (p, i) {
            var scr = project(p, w, h);
            if (!scr) return;
            d += (d === '' ? 'M' : 'L') + scr.x.toFixed(1) + ' ' + scr.y.toFixed(1) + ' ';
          });
          if (!d) return;
          var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('d', d);
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', arcs[k].color);
          path.setAttribute('stroke-width', '1');
          path.setAttribute('stroke-opacity', '0.5');
          path.setAttribute('stroke-dasharray', '3 4');
          svg.appendChild(path);
        });
      }

      // draw the spikes — light-pillars rising outward from the events (the Earth pulsing up)
      Object.keys(markers).forEach(function (k) {
        var m = markers[k];
        if (!m.spike || !m.scr || !m.pos) return;
        var rad = Math.sqrt(m.pos.x * m.pos.x + m.pos.y * m.pos.y + m.pos.z * m.pos.z) || 1;
        var f = (rad + m.spike * 2) / rad;   // extend outward along the radial
        var tip = project({ x: m.pos.x * f, y: m.pos.y * f, z: m.pos.z * f }, w, h);
        if (!tip) return;
        var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', m.scr.x); line.setAttribute('y1', m.scr.y);
        line.setAttribute('x2', tip.x); line.setAttribute('y2', tip.y);
        line.setAttribute('stroke', m.color);
        line.setAttribute('stroke-width', '1.5');
        line.setAttribute('stroke-opacity', String(0.65 * ((layerOpacity[m.layer] == null) ? 1 : layerOpacity[m.layer])));
        svg.appendChild(line);
      });
    }

    var raf = requestAnimationFrame(function loop() { update(); raf = requestAnimationFrame(loop); });
    return { register: register, registerDynamic: registerDynamic, unregister: unregister, setCamera: setCamera, pulse: pulse, arc: arc, setLayerVisible: setLayerVisible, setLayerOpacity: setLayerOpacity, setLayerBlend: setLayerBlend, highlightLayer: highlightLayer, select: select, layers: layers, update: update, clampToEdge: clampToEdge, stop: function () { cancelAnimationFrame(raf); } };
  }

  root.SpatialMarkers = { mount: mount, clampToEdge: clampToEdge, proximityBonds: proximityBonds };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount, clampToEdge: clampToEdge, proximityBonds: proximityBonds };

  // self-boot in the field: register the presence-in-space (who is here AND where) as markers,
  // then the fleet constellation — the spawned scouts as live gold stars that follow their ships
  var _tries = 0;
  (function boot() {
    if (root.__dfCam && root.SpatialNode) {
      if (!root.__spatialMarkers) {
        root.__spatialMarkers = mount({});
        fetch('/api/field/state').then(function (r) { return r.json(); }).then(function (j) {
          (j.presence || []).forEach(function (p) { root.__spatialMarkers.register(p.name, { x: p.pos[0], y: p.pos[1], z: p.pos[2] }, p.kind === 'agent' ? '#55bb77' : '#7170ff', p.name + ' · ' + (p.realm || ''), 0, 'presence'); });
        }).catch(function () {});
      }
      if (!root.__fleetStars && root.__vmScouts && root.__vmScouts.getScouts && root.THREE) {
        var scouts = root.__vmScouts.getScouts();
        Object.keys(scouts).forEach(function (vmId) {
          var scout = scouts[vmId];
          if (!scout || !scout.ship) return;
          root.__spatialMarkers.registerDynamic('scout:' + vmId, (function (ship) {
            return function () { return ship.getWorldPosition(new root.THREE.Vector3()); };
          })(scout.ship), '#d4af37', scout.name || vmId, 'fleet');
        });
        root.__fleetStars = true;
      }
    } else if (++_tries < 300) setTimeout(boot, 500);
  })();

  // node self-test (pure clampToEdge)
  if (typeof require !== 'undefined' && require.main === module) {
    var center = clampToEdge(0, 0, 0.1);
    var inside = clampToEdge(0.5, 0.5, 0.1);
    var edge = clampToEdge(1.5, 0, 0.1);       // far right → clamped to the rim
    var corner = clampToEdge(1.5, 1.5, 0.1);   // far corner → rim, scaled
    var ok = center.onEdge === false && center.x === 0 && center.y === 0;
    ok = ok && inside.onEdge === false && Math.abs(inside.x - 0.5) < 1e-9;
    ok = ok && edge.onEdge === true && edge.x > 0.8 && edge.x < 1;
    ok = ok && corner.onEdge === true && corner.x === corner.y;   // corner clamps along the diagonal
    // proximityBonds: two near markers bond, a far one does not
    var mb = { a: { pos: { x: 0, y: 0, z: 0 } }, b: { pos: { x: 5, y: 0, z: 0 } }, c: { pos: { x: 50, y: 0, z: 0 } } };
    var bonds = proximityBonds(mb, 20);
    ok = ok && bonds.length === 1 && bonds[0].a === 'a' && bonds[0].b === 'b';
    console.log(ok ? '🟢 spatial-markers PASS — clampToEdge + proximityBonds (the bonds of togetherness)' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
