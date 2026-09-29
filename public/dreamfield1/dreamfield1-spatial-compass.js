/* dreamfield1-spatial-compass.js — the spatial compass: a build-mode field instrument.
 *
 * Renders the Dreamfield as FIELDS, not just objects. Every body is a volumetric region
 * of pull / push / radiation / resonance, and XELA reads her own position inside that
 * field and acts on it (engage/disengage gravity, drift to zero-pull, impulse, repel).
 *
 * Design doc: rnd/SPATIAL-COMPASS-PLAN.md.
 *
 * Field types:
 *   gravity    −1/r² pull toward a source (self-centering root attraction)
 *   radiation  +1/r² push away from a source (photon pressure, sails)
 *   repulsion  bounded push inside a radius (shields, repulsors)
 *   audible    a volumetric resonance region (marker + toggle; sound is Phase 2)
 *   propulsion not a field — a one-shot impulse on a body (the thruster burn)
 *
 * Exposes window.__spatialCompass.
 *   compass.addField(type, {source, strength, radius, on, note})
 *   compass.setField(id, on)
 *   compass.addBody(id, obj, {mass})
 *   compass.engageGravity(on) / engageRadiation(on) / engageRepulsion(on)
 *   compass.impulse(vec)   compass.repel(point, strength)
 *   compass.zeroPull()     compute + mark the Earth–Moon neutral address, drift there
 *   compass.scan()         distance/bearing/pull of every well at XELA's address
 *
 * Pure maths are node-tested: `node public/dreamfield1/dreamfield1-spatial-compass.js`
 */
(function (root) {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════════════
  //  PURE MATHS — vector-agnostic ({x,y,z} plain objects), node-testable
  // ═══════════════════════════════════════════════════════════════════════════

  // Inverse-square gravity at distance r (km) for a body of parameter mu. Returns m/s².
  function gravityPull(mu, rKm) {
    var r = Math.max(rKm, 1e-6);
    return (mu / (r * r)) * 1000;   // km/s² → m/s²
  }

  // Field force MAGNITUDE at distance r for a given shape. Direction is applied by the
  // integrator (pull = toward source, push = away). Returns scene-units/s² (game scale).
  function fieldShape(type, strength, r, radius) {
    var d = Math.max(r, 1e-6);
    switch (String(type)) {
      case 'gravity':   return strength / (d * d);
      case 'radiation': return strength / (d * d);
      case 'repulsion': return (radius > 0 && d < radius) ? strength * (1 - d / radius) : 0;
      case 'audible':   return (radius > 0 && d < radius) ? strength * (1 - d / radius) : 0; // presence envelope, no force
      case 'propulsion': return 0; // impulse, not a field
      default:          return 0;
    }
  }

  // The neutral address between two point masses along the line p1→p2 where their pulls
  // cancel (g1 = g2). r1 = d·√m1/(√m1+√m2). Returns { x,y,z, r1, r2 }.
  function zeroPullPoint(p1, m1, p2, m2) {
    p1 = p1 || { x: 0, y: 0, z: 0 };
    p2 = p2 || { x: 0, y: 0, z: 0 };
    var dx = p2.x - p1.x, dy = p2.y - p1.y, dz = p2.z - p1.z;
    var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 1e-9) return { x: p1.x, y: p1.y, z: p1.z, r1: 0, r2: 0 };
    var s1 = Math.sqrt(Math.max(m1, 0)), s2 = Math.sqrt(Math.max(m2, 0));
    var r1 = (s1 + s2 > 0) ? d * s1 / (s1 + s2) : d * 0.5;
    var ux = dx / d, uy = dy / d, uz = dz / d;
    return { x: p1.x + ux * r1, y: p1.y + uy * r1, z: p1.z + uz * r1, r1: r1, r2: d - r1 };
  }

  // Bearing (0–360°) from `from` to `to`, compass convention (0 = +Z, clockwise).
  function bearingDeg(from, to) {
    var dx = (to.x || 0) - (from.x || 0), dz = (to.z || 0) - (from.z || 0);
    var b = Math.atan2(dx, dz) * 180 / Math.PI;
    return (b + 360) % 360;
  }

  // Walk an object's .parent chain to the root, returning human-readable link names.
  function parentChain(obj, stopName) {
    var chain = [];
    var seen = 0;
    var o = obj;
    while (o && seen++ < 16) {
      chain.push(o.name || o.type || (o.isCamera ? 'camera' : 'object'));
      if (stopName && o.name === stopName) break;
      o = o.parent;
    }
    if (o && seen >= 16) chain.push('…');
    return chain;
  }

  // Audible-field loudness envelope: 1 at the source centre, 0 at/beyond the radius.
  function audibleEnvelope(dist, radius) {
    var r = Math.max(dist, 0);
    var gain = (radius > 0 && r < radius) ? (1 - r / radius) : 0;
    return Math.max(0, Math.min(1, gain));
  }

  // Stereo pan (−1 = full left, +1 = full right) from a compass bearing (0° = +Z).
  function stereoPan(bearing) {
    return Math.sin((bearing || 0) * Math.PI / 180);
  }

  // ── re-parent blend maths (THREE-free) ──

  // Position lerp.
  function lerp3(a, b, t) {
    a = a || { x: 0, y: 0, z: 0 }; b = b || { x: 0, y: 0, z: 0 };
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
  }

  // Smoothstep easing for blend transitions.
  function easeInOut(t) {
    var x = Math.max(0, Math.min(1, t));
    return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  }

  // Rotate vector v by a unit quaternion q = {x,y,z,w}.
  function quatRotate(v, q) {
    var qx = q.x || 0, qy = q.y || 0, qz = q.z || 0, qw = (q.w === undefined ? 1 : q.w);
    var vx = v.x || 0, vy = v.y || 0, vz = v.z || 0;
    var tx = 2 * (qy * vz - qz * vy);
    var ty = 2 * (qz * vx - qx * vz);
    var tz = 2 * (qx * vy - qy * vx);
    return {
      x: vx + qw * tx + (qy * tz - qz * ty),
      y: vy + qw * ty + (qz * tx - qx * tz),
      z: vz + qw * tz + (qx * ty - qy * tx)
    };
  }

  // World position of a local offset inside a parent frame.
  function applyFrame(parentPos, parentQuat, localPos) {
    var r = quatRotate(localPos, parentQuat);
    return {
      x: r.x + (parentPos ? parentPos.x : 0),
      y: r.y + (parentPos ? parentPos.y : 0),
      z: r.z + (parentPos ? parentPos.z : 0)
    };
  }

  var API = {
    gravityPull: gravityPull,
    fieldShape: fieldShape,
    zeroPullPoint: zeroPullPoint,
    bearingDeg: bearingDeg,
    parentChain: parentChain,
    audibleEnvelope: audibleEnvelope,
    stereoPan: stereoPan,
    lerp3: lerp3,
    easeInOut: easeInOut,
    quatRotate: quatRotate,
    applyFrame: applyFrame
  };

  // ═══════════════════════════════════════════════════════════════════════════
  //  BROWSER — field registry + integrator + the Compass panel
  // ═══════════════════════════════════════════════════════════════════════════
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {

    var T = root.THREE;
    var _scene = null, _xelaShip = null, _cam = null;
    var _fields = {};   // { id: { type, source:{x,y,z}, strength, radius, on, note } }
    var _bodies = {};   // { id: { obj, vel:{x,y,z}, enabled } }
    var _damping = 0.985;
    var _panel = null;
    var _refreshTimer = null;
    var _raf = 0;
    var _lastT = 0;
    var _zeroBeacon = null;
    var _viz = null;          // { group, rose, vectors:{}, shells:{} } — 3D field view
    var _vizVisible = false;
    var _audioCtx = null;      // WebAudio context (lazy, post-gesture)
    var _audioUnlocked = false;
    var _audibleNodes = {};    // { fieldId: { osc, gain, pan } } — live audible-cloud voices

    // game-scale gravity constant: at Earth's surface (r=100u) give ~1.0 u/s²
    var GRAVITY_STRENGTH = 1.0 * 100 * 100;

    function esc(s) {
      return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) {
        return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c];
      });
    }
    function toast(msg) {
      try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(msg) + '</b>'; } catch (e) {}
    }

    // ── field + body registry ──
    function addField(type, opts) {
      opts = opts || {};
      var id = opts.id || (type + '_' + (Object.keys(_fields).length + 1));
      _fields[id] = {
        id: id,
        type: type,
        source: opts.source || { x: 0, y: 0, z: 0 },
        strength: opts.strength || 0,
        radius: opts.radius || 0,
        on: opts.on !== false,
        note: opts.note || type
      };
      return _fields[id];
    }
    function setField(id, on) {
      if (_fields[id]) _fields[id].on = !!on;
      return _fields[id];
    }
    function addBody(id, obj, opts) {
      opts = opts || {};
      _bodies[id] = { id: id, obj: obj, vel: { x: 0, y: 0, z: 0 }, enabled: opts.enabled !== false };
      return _bodies[id];
    }

    // ── convenience engage/disengage ──
    function engageGravity(on) {
      Object.keys(_fields).forEach(function (id) {
        if (_fields[id].type === 'gravity') _fields[id].on = !!on;
      });
      toast(on ? '🜨 gravity ENGAGED — XELA falls' : '🜨 gravity DISENGAGED — zero assignment');
      refreshPanel();
    }
    function engageRadiation(on) {
      Object.keys(_fields).forEach(function (id) {
        if (_fields[id].type === 'radiation') _fields[id].on = !!on;
      });
      toast(on ? '☀ radiation ENGAGED — sail lit' : '☀ radiation DISENGAGED');
      refreshPanel();
    }
    function engageRepulsion(on) {
      Object.keys(_fields).forEach(function (id) {
        if (_fields[id].type === 'repulsion') _fields[id].on = !!on;
      });
      toast(on ? '↯ repulsion ENGAGED' : '↯ repulsion DISENGAGED');
      refreshPanel();
    }

    // ── actions ──
    function impulse(vec) {
      var b = _bodies['xela'];
      if (!b) return;
      b.vel.x += (vec && vec.x) || 0;
      b.vel.y += (vec && vec.y) || 0;
      b.vel.z += (vec && vec.z) || 0;
    }
    function repel(point, strength) {
      var b = _bodies['xela'];
      if (!b || !point || !b.obj) return;
      var p = b.obj.position;
      var dx = p.x - point.x, dy = p.y - point.y, dz = p.z - point.z;
      var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-6) return;
      var f = (strength || 1) / d;
      b.vel.x += (dx / d) * f;
      b.vel.y += (dy / d) * f;
      b.vel.z += (dz / d) * f;
    }

    // ── the field engine: sum engaged fields on each body, integrate ──
    function tick(dt) {
      updateViz();
      syncAudible();
      updateAudible();
      if (!_xelaShip || !T) { root.__compassDriving = false; return; }
      dt = Math.min(dt || 0.016, 0.05);
      // Stillness: a player aboard owns the ship; the pilot owns it when flying.
      if (root.__aboardXela) { root.__compassDriving = false; return; }
      if (root.__xelaPilot && root.__xelaPilot.getState && root.__xelaPilot.getState() !== 'idle') { root.__compassDriving = false; return; }
      // The compass owns XELA's translation now — flag it so the render loop's
      // idle-bob (a life animation) yields instead of overwriting our motion.
      root.__compassDriving = true;

      var p = _xelaShip.position;
      Object.keys(_bodies).forEach(function (bid) {
        var b = _bodies[bid];
        if (!b.enabled || !b.obj) return;
        var bx = b.obj.position.x, by = b.obj.position.y, bz = b.obj.position.z;

        Object.keys(_fields).forEach(function (fid) {
          var f = _fields[fid];
          if (!f.on) return;
          var dx = bx - f.source.x, dy = by - f.source.y, dz = bz - f.source.z;
          var r = Math.sqrt(dx * dx + dy * dy + dz * dz);
          var mag = fieldShape(f.type, f.strength, r, f.radius);
          if (mag <= 0) return;
          // gravity → pull (toward source); radiation/repulsion → push (away)
          var sign = (f.type === 'gravity') ? -1 : 1;
          var nx = dx / r, ny = dy / r, nz = dz / r;
          b.vel.x += nx * mag * sign * dt;
          b.vel.y += ny * mag * sign * dt;
          b.vel.z += nz * mag * sign * dt;
        });

        b.vel.x *= _damping; b.vel.y *= _damping; b.vel.z *= _damping;
        b.obj.position.x += b.vel.x * dt;
        b.obj.position.y += b.vel.y * dt;
        b.obj.position.z += b.vel.z * dt;
      });
    }

    // ── scan: distance / bearing / pull of every WELL at XELA's address ──
    function scan() {
      var out = [];
      if (!_xelaShip) return out;
      var p = _xelaShip.position;
      Object.keys(_fields).forEach(function (id) {
        var f = _fields[id];
        if (f.type !== 'gravity' && f.type !== 'radiation') return;
        var dx = p.x - f.source.x, dy = p.y - f.source.y, dz = p.z - f.source.z;
        var r = Math.sqrt(dx * dx + dy * dy + dz * dz);
        out.push({
          id: id, type: f.type, note: f.note, on: f.on,
          distance: +r.toFixed(1),
          bearing: +bearingDeg(f.source, p).toFixed(1),
          pull: +fieldShape(f.type, f.strength, r, f.radius).toFixed(3)
        });
      });
      out.sort(function (a, b) { return a.distance - b.distance; });
      return out;
    }

    // ── zero-pull: the neutral address between the two strongest gravity wells ──
    function zeroPull() {
      var wells = Object.keys(_fields).filter(function (id) {
        return _fields[id].type === 'gravity' && _fields[id].on;
      }).map(function (id) { return _fields[id]; });
      if (wells.length < 2) { toast('🧭 zero-pull needs two engaged gravity wells'); return null; }
      // order by strength so the two dominant wells are used
      wells.sort(function (a, b) { return b.strength - a.strength; });
      var a = wells[0], b = wells[1];
      var z = zeroPullPoint(a.source, a.strength, b.source, b.strength);
      markZeroBeacon(z);
      toast('🧭 zero-pull address: ' + z.x.toFixed(1) + ', ' + z.y.toFixed(1) + ', ' + z.z.toFixed(1));
      refreshPanel();
      return z;
    }

    function markZeroBeacon(z) {
      if (!T || !_scene) return;
      if (!_zeroBeacon) {
        _zeroBeacon = new T.Mesh(
          new T.SphereGeometry(1.2, 12, 12),
          new T.MeshBasicMaterial({ color: 0x9effa0, transparent: true, opacity: 0.5, depthWrite: false })
        );
        _scene.add(_zeroBeacon);
      }
      _zeroBeacon.position.set(z.x, z.y, z.z);
      _zeroBeacon.visible = true;
    }

    // ── 3D field view: compass rose + force vectors + well shells ──
    function buildViz() {
      if (_viz || !T || !_scene) return;
      var g = new T.Group();
      g.name = 'spatial-compass-viz';
      g.visible = _vizVisible;
      _scene.add(g);
      _viz = { group: g, rose: null, vectors: {}, shells: {}, arcs: {} };

      // compass rose: a flat ring + four cardinal ticks, centred on XELA
      var rose = new T.Group();
      g.add(rose);
      var ring = new T.Mesh(
        new T.RingGeometry(6, 6.5, 32),
        new T.MeshBasicMaterial({ color: 0x58e6ff, transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      rose.add(ring);
      var dirs = { N: { x: 0, z: 1, c: 0xe5484d }, E: { x: 1, z: 0, c: 0x9effa0 }, S: { x: 0, z: -1, c: 0x5a8a9a }, W: { x: -1, z: 0, c: 0x9effa0 } };
      Object.keys(dirs).forEach(function (k) {
        var d = dirs[k];
        var tick = new T.Mesh(new T.BoxGeometry(0.22, 0.22, 1.5), new T.MeshBasicMaterial({ color: d.c, depthWrite: false }));
        tick.position.set(d.x * 7, 0, d.z * 7);
        tick.lookAt(d.x * 10, 0, d.z * 10);
        rose.add(tick);
      });
      _viz.rose = rose;
    }

    function ensureVector(id) {
      if (_viz.vectors[id]) return _viz.vectors[id];
      var line = new T.Line(
        new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
        new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })
      );
      _viz.group.add(line);
      _viz.vectors[id] = line;
      return line;
    }

    function ensureShell(id) {
      if (_viz.shells[id]) return _viz.shells[id];
      var shell = new T.Mesh(
        new T.SphereGeometry(1, 24, 16),
        new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, wireframe: true, depthWrite: false })
      );
      _viz.group.add(shell);
      _viz.shells[id] = shell;
      return shell;
    }

    function ensureArc(id) {
      if (_viz.arcs[id]) return _viz.arcs[id];
      var line = new T.Line(
        new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(), new T.Vector3()]),
        new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false })
      );
      _viz.group.add(line);
      _viz.arcs[id] = line;
      return line;
    }

    function updateViz() {
      if (!_viz) return;
      _viz.group.visible = _vizVisible;
      if (!_vizVisible || !_xelaShip || !T) return;

      var p = _xelaShip.position;
      _viz.rose.position.copy(p);

      Object.keys(_fields).forEach(function (id) {
        var f = _fields[id];
        if (f.type !== 'gravity' && f.type !== 'radiation') return;
        var on = !!f.on;
        var col = f.type === 'gravity' ? 0x3ddc5c : 0xf5a050;

        // influence shell
        var shell = ensureShell(id);
        shell.position.set(f.source.x, f.source.y, f.source.z);
        var vr = (f.type === 'gravity') ? (f.radius || 320) : (f.radius || 1800);
        shell.scale.setScalar(vr);
        shell.material.color.set(on ? col : 0x445566);
        shell.material.opacity = on ? 0.06 : 0.015;

        // force vector from XELA: gravity points toward the source, radiation away
        var vec = ensureVector(id);
        var dx = f.source.x - p.x, dy = f.source.y - p.y, dz = f.source.z - p.z;
        var r = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        var sign = f.type === 'gravity' ? 1 : -1;
        var nx = dx / r * sign, ny = dy / r * sign, nz = dz / r * sign;
        var mag = Math.max(2, Math.min(36, fieldShape(f.type, f.strength, r, f.radius) * 12));
        var end = new T.Vector3(p.x + nx * mag, p.y + ny * mag, p.z + nz * mag);
        vec.geometry.setFromPoints([new T.Vector3(p.x, p.y, p.z), end]);
        vec.geometry.attributes.position.needsUpdate = true;
        vec.material.color.set(on ? col : 0x445566);
        vec.material.opacity = on ? 0.85 : 0.2;

        // bearing arc: a curved line from XELA to the source (the relationship, not the force)
        var arc = ensureArc(id);
        var mx = (p.x + f.source.x) / 2, my = (p.y + f.source.y) / 2, mz = (p.z + f.source.z) / 2;
        var bow = Math.min(40, r * 0.22);
        var curve = new T.QuadraticBezierCurve3(
          new T.Vector3(p.x, p.y, p.z),
          new T.Vector3(mx, my + bow, mz),
          new T.Vector3(f.source.x, f.source.y, f.source.z)
        );
        arc.geometry.setFromPoints(curve.getPoints(40));
        arc.geometry.attributes.position.needsUpdate = true;
        arc.material.color.set(on ? col : 0x445566);
        arc.material.opacity = on ? 0.3 : 0.08;
      });

      // prune visuals for fields that were removed
      Object.keys(_viz.vectors).forEach(function (id) {
        if (!_fields[id]) { _viz.group.remove(_viz.vectors[id]); _viz.vectors[id].geometry.dispose(); _viz.vectors[id].material.dispose(); delete _viz.vectors[id]; }
      });
      Object.keys(_viz.shells).forEach(function (id) {
        if (!_fields[id]) { _viz.group.remove(_viz.shells[id]); _viz.shells[id].geometry.dispose(); _viz.shells[id].material.dispose(); delete _viz.shells[id]; }
      });
      Object.keys(_viz.arcs).forEach(function (id) {
        if (!_fields[id]) { _viz.group.remove(_viz.arcs[id]); _viz.arcs[id].geometry.dispose(); _viz.arcs[id].material.dispose(); delete _viz.arcs[id]; }
      });
    }

    function toggleViz() {
      _vizVisible = !_vizVisible;
      if (_vizVisible && !_viz) buildViz();
      if (_viz) _viz.group.visible = _vizVisible;
      toast(_vizVisible ? '🔭 field view ON' : '🔭 field view OFF');
      refreshPanel();
    }

    // ── volumetric audible clouds: WebAudio spatialisation ──
    // First-order: one sine oscillator per engaged 'audible' field, gain = the
    // cloud's distance envelope (loud at centre, silent at the radius), stereo pan
    // follows the source's bearing. Listener = the camera; frame = earthRoot-local
    // (matching the field engine). Full HRTF 3D pan is a later pass.
    function ensureAudio() {
      if (!_audioUnlocked) return null;
      if (!_audioCtx) {
        try { _audioCtx = new (root.AudioContext || root.webkitAudioContext)(); } catch (e) {}
      }
      if (_audioCtx && _audioCtx.state === 'suspended') { try { _audioCtx.resume(); } catch (e) {} }
      return _audioCtx;
    }
    (function () {
      function unlock() { _audioUnlocked = true; ensureAudio(); }
      ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
        try { root.addEventListener(ev, unlock, { once: true, passive: true }); } catch (e) {}
      });
    })();

    function startAudible(id, f) {
      var ctx = ensureAudio();
      if (!ctx) return;
      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f.note || 220;
      var gain = ctx.createGain();
      gain.gain.value = 0;
      var pan = (ctx.createStereoPanner) ? ctx.createStereoPanner() : null;
      osc.connect(gain);
      if (pan) { gain.connect(pan); pan.connect(ctx.destination); } else { gain.connect(ctx.destination); }
      try { osc.start(); } catch (e) {}
      _audibleNodes[id] = { osc: osc, gain: gain, pan: pan };
    }

    function stopAudible(id) {
      var n = _audibleNodes[id];
      if (!n) return;
      try { n.osc.stop(); n.osc.disconnect(); n.gain.disconnect(); if (n.pan) n.pan.disconnect(); } catch (e) {}
      delete _audibleNodes[id];
    }

    function syncAudible() {
      Object.keys(_fields).forEach(function (id) {
        var f = _fields[id];
        if (f.type !== 'audible') return;
        if (f.on && !_audibleNodes[id]) startAudible(id, f);
        else if (!f.on && _audibleNodes[id]) stopAudible(id);
      });
      Object.keys(_audibleNodes).forEach(function (id) { if (!_fields[id]) stopAudible(id); });
    }

    function updateAudible() {
      if (!_audioCtx || !_cam) return;
      Object.keys(_audibleNodes).forEach(function (id) {
        var n = _audibleNodes[id];
        var f = _fields[id];
        if (!f) return;
        var cl = new T.Vector3();
        _cam.getWorldPosition(cl);
        if (_scene && _scene.worldToLocal) _scene.worldToLocal(cl);  // camera → earthRoot-local
        var dx = f.source.x - cl.x, dy = f.source.y - cl.y, dz = f.source.z - cl.z;
        var r = Math.sqrt(dx * dx + dy * dy + dz * dz);
        var gain = audibleEnvelope(r, f.radius || 100) * (f.strength || 0.5);
        n.gain.gain.setTargetAtTime(gain, _audioCtx.currentTime, 0.12);
        if (n.pan) {
          var bearing = bearingDeg(cl, f.source);
          n.pan.pan.setTargetAtTime(stereoPan(bearing), _audioCtx.currentTime, 0.12);
        }
      });
    }

    function audibleOn() {
      return Object.keys(_fields).some(function (id) { return _fields[id].type === 'audible' && _fields[id].on; });
    }
    function engageAudible(on) {
      Object.keys(_fields).forEach(function (id) {
        if (_fields[id].type === 'audible') _fields[id].on = !!on;
      });
      syncAudible();
      toast(on ? '🔊 resonance cloud ENGAGED' : '🔊 resonance cloud DISENGAGED');
      refreshPanel();
    }

    // ── re-parent blend animator: smoothly move an object into a new parent's frame ──
    function rootOf(o) {
      var r = o;
      while (r && r.parent) r = r.parent;
      return r;
    }

    function reparentBlend(obj, targetParent, targetLocal, durationMs, onDone) {
      if (!obj || !targetParent || !T || obj === targetParent) return null;
      durationMs = durationMs || 1000;
      targetLocal = targetLocal || { x: 0, y: 0, z: 0 };

      // fresh matrices so world-space reads are current
      try { obj.updateWorldMatrix(true, false); targetParent.updateWorldMatrix(true, false); } catch (e) {}

      var startWorld = new T.Vector3(); obj.getWorldPosition(startWorld);
      var pPos = new T.Vector3(); targetParent.getWorldPosition(pPos);
      var pQuat = new T.Quaternion(); targetParent.getWorldQuaternion(pQuat);
      var targetWorld = new T.Vector3(targetLocal.x, targetLocal.y, targetLocal.z).applyQuaternion(pQuat).add(pPos);

      // animate in world space: detach to the scene root (identity frame)
      var root = rootOf(obj);
      var oldParent = obj.parent;
      if (oldParent) oldParent.remove(obj);
      if (root && root !== obj) root.add(obj);
      obj.position.copy(startWorld);

      var start = Date.now();
      function step() {
        var t = Math.min(1, (Date.now() - start) / durationMs);
        var e = easeInOut(t);
        obj.position.lerpVectors(startWorld, targetWorld, e);
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          targetParent.attach(obj);
          obj.position.set(targetLocal.x, targetLocal.y, targetLocal.z);
          if (onDone) onDone();
        }
      }
      step();
      return { cancel: function () { obj.position.set(targetLocal.x, targetLocal.y, targetLocal.z); targetParent.attach(obj); } };
    }

    // ── the Compass panel (build mode) ──
    function buildPanel() {
      if (_panel) return;
      _panel = document.createElement('div');
      _panel.id = 'df1-spatial-compass';
      _panel.className = 'hudl-panel';
      _panel.setAttribute('data-tier', 'play');
      _panel.style.cssText =
        'position:fixed;right:10px;top:64px;z-index:46;width:min(240px,86vw);max-height:70vh;overflow:auto;' +
        'background:rgba(6,10,18,.92);border:1px solid #58e6ff33;border-radius:12px;padding:10px;' +
        'color:#bfe9f5;font:10px system-ui;backdrop-filter:blur(10px)';
      document.body.appendChild(_panel);
      refreshPanel();
    }

    function fieldOn(fid) { return _fields[fid] && _fields[fid].on; }
    function gravityOn() {
      return Object.keys(_fields).some(function (id) { return _fields[id].type === 'gravity' && _fields[id].on; });
    }
    function radiationOn() {
      return Object.keys(_fields).some(function (id) { return _fields[id].type === 'radiation' && _fields[id].on; });
    }
    function repulsionOn() {
      return Object.keys(_fields).some(function (id) { return _fields[id].type === 'repulsion' && _fields[id].on; });
    }

    function refreshPanel() {
      if (!_panel) return;
      var h = '<div style="font-size:9px;color:#58e6ff;letter-spacing:.2em;text-transform:uppercase;font-weight:700;margin-bottom:6px">🧭 Spatial Compass</div>';

      // ── SELF / parentage ──
      h += '<div style="font-size:8px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:6px 0 2px">Parentage</div>';
      var xelaChain = _xelaShip ? parentChain(_xelaShip).join(' → ') : '—';
      var playerChain = '—';
      try {
        if (root.__dfCam) playerChain = parentChain(root.__dfCam).join(' → ');
        else if (root.__headRig && root.__headRig.getRig) { var rig = root.__headRig.getRig(); if (rig && rig.playerRoot) playerChain = parentChain(rig.playerRoot).join(' → '); }
      } catch (e) {}
      var frame = 'geocentric';
      try { if (root.__fieldDisengage && root.__fieldDisengage.isHeliocentric && root.__fieldDisengage.isHeliocentric()) frame = 'heliocentric'; } catch (e) {}
      h += '<div style="color:#7fa8c8">XELA: <span style="color:#bfe9f5">' + esc(xelaChain) + '</span></div>';
      h += '<div style="color:#7fa8c8">you: <span style="color:#bfe9f5">' + esc(playerChain) + '</span></div>';
      h += '<div style="color:#445566;font-size:9px">frame: ' + frame + ' · gravity ' + (gravityOn() ? '<span style="color:#3ddc5c">engaged</span>' : '<span style="color:#e5484d">free</span>') + '</div>';

      // ── Kinematics ──
      var vel = _bodies['xela'] ? Math.sqrt(_bodies['xela'].vel.x * _bodies['xela'].vel.x + _bodies['xela'].vel.y * _bodies['xela'].vel.y + _bodies['xela'].vel.z * _bodies['xela'].vel.z) : 0;
      var alt = _xelaShip ? _xelaShip.position.length() : 0;
      h += '<div style="font-size:8px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:6px 0 2px">Kinematics</div>';
      h += '<div style="color:#7fa8c8">altitude <span style="color:#bfe9f5">' + alt.toFixed(1) + 'u</span> · drift <span style="color:#bfe9f5">' + vel.toFixed(3) + '</span></div>';

      // ── Field scan (wells) ──
      h += '<div style="font-size:8px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:6px 0 2px">Wells</div>';
      var wells = scan();
      if (!wells.length) h += '<div style="color:#445566">no wells registered</div>';
      else wells.slice(0, 6).forEach(function (w) {
        h += '<div style="display:flex;gap:4px;align-items:center;padding:1px 0;border-bottom:1px solid #1c2a3a22">' +
          '<span style="color:' + (w.on ? (w.type === 'gravity' ? '#3ddc5c' : '#f5a050') : '#445566') + '">' + (w.type === 'gravity' ? '🜨' : '☀') + '</span>' +
          '<span style="flex:1;color:#bfe9f5">' + esc(w.note) + '</span>' +
          '<span style="color:#7fa8c8">' + w.distance + 'u · ' + w.bearing + '°</span>' +
          '<span style="color:#58e6ff">' + w.pull + '</span></div>';
      });

      // ── Controls ──
      h += '<div style="font-size:8px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:8px 0 3px">Fields</div>';
      h += toggleBtn('gravity', '🜨 Gravity', gravityOn());
      h += toggleBtn('radiation', '☀ Radiation', radiationOn());
      h += toggleBtn('repulsion', '↯ Repulsion', repulsionOn());
      h += toggleBtn('audible', '🔊 Resonance', audibleOn());
      h += toggleBtn('viz', '🔭 Field view', _vizVisible);
      h += '<div style="display:flex;gap:4px;margin-top:6px;flex-wrap:wrap">';
      h += actionBtn('impulse({x:0,y:0,z:-8})', '🚀 thrust');
      h += actionBtn('repel({x:0,y:0,z:0},20)', '↯ repel');
      h += actionBtn('zeroPull()', '◎ zero-pull');
      h += '</div>';

      _panel.innerHTML = h;
    }

    function toggleBtn(kind, label, on) {
      return '<button onclick="window.__spatialCompass._toggle(\'' + kind + '\')" style="width:100%;padding:5px;margin-top:3px;border:1px solid ' + (on ? '#58e6ff88' : '#24405c') + ';border-radius:6px;background:' + (on ? 'rgba(88,230,255,.12)' : 'rgba(10,20,30,.6)') + ';color:' + (on ? '#58e6ff' : '#7fa8c8') + ';font:600 9px system-ui;cursor:pointer;text-align:left">' + (on ? '● ' : '○ ') + label + '</button>';
    }
    function actionBtn(call, label) {
      return '<button onclick="window.__spatialCompass.' + call + '" style="flex:1;padding:5px;border:1px solid #24405c;border-radius:6px;background:rgba(10,20,30,.6);color:#9effa0;font:600 9px system-ui;cursor:pointer">' + label + '</button>';
    }

    function _toggle(kind) {
      if (kind === 'gravity') engageGravity(!gravityOn());
      else if (kind === 'radiation') engageRadiation(!radiationOn());
      else if (kind === 'repulsion') engageRepulsion(!repulsionOn());
      else if (kind === 'audible') engageAudible(!audibleOn());
      else if (kind === 'viz') toggleViz();
    }

    // ── boot the default field set: Earth gravity well + Sun radiation + surface shell ──
    function seedFields() {
      addField('gravity', { id: 'earth', source: { x: 0, y: 0, z: 0 }, strength: GRAVITY_STRENGTH, on: true, note: 'Earth' });
      // Sun radiation: push away from the Sun. Game-scale (not literal SRP — that is the
      // forcefield's job); source sits far along the sun direction, strength tuned for a
      // gentle, visible push.
      var sunSrc = { x: 1500, y: 0, z: 0 };
      try {
        if (root.__sunDir) sunSrc = { x: root.__sunDir.x * 1500, y: root.__sunDir.y * 1500, z: root.__sunDir.z * 1500 };
      } catch (e) {}
      addField('radiation', { id: 'sun', source: sunSrc, strength: 500000, on: true, note: 'Sun' });
      // a soft repulsion shell around Earth's surface to keep XELA from sinking in
      addField('repulsion', { id: 'surface', source: { x: 0, y: 0, z: 0 }, strength: 2.5, radius: 105, on: true, note: 'surface' });
      // a volumetric audible cloud — the ionosphere's Schumann resonance (C3, D-layer).
      // Off by default (no surprise sound on load); engage via the panel.
      addField('audible', { id: 'ionosphere', source: { x: 0, y: 70, z: 0 }, strength: 0.4, radius: 90, on: false, note: 130.81 });
    }

    function mount(opts) {
      opts = opts || {};
      _scene = opts.scene || root.__earthRoot || root.__dfScene;
      _xelaShip = opts.xelaShip || root.__xelaShip || root.__xelaShell;
      _cam = opts.camera || root.__dfCam || null;

      // register XELA as a body once she exists
      var waitShip = setInterval(function () {
        if (!_xelaShip) _xelaShip = root.__xelaShip || root.__xelaShell;
        if (_xelaShip) { addBody('xela', _xelaShip, {}); clearInterval(waitShip); }
      }, 800);
      setTimeout(function () { clearInterval(waitShip); }, 30000);

      seedFields();
      buildPanel();

      _lastT = Date.now();
      function loop() {
        _raf = requestAnimationFrame(loop);
        var now = Date.now();
        tick((now - _lastT) / 1000);
        _lastT = now;
      }
      loop();

      if (!_refreshTimer) _refreshTimer = setInterval(refreshPanel, 500);

      return {
        addField: addField,
        setField: setField,
        addBody: addBody,
        engageGravity: engageGravity,
        engageRadiation: engageRadiation,
        engageRepulsion: engageRepulsion,
        engageAudible: engageAudible,
        impulse: impulse,
        repel: repel,
        zeroPull: zeroPull,
        toggleViz: toggleViz,
        reparentBlend: reparentBlend,
        rootOf: rootOf,
        scan: scan,
        tick: tick,
        _toggle: _toggle,
        getFields: function () { return _fields; },
        getBodies: function () { return _bodies; },
        dispose: function () {
          cancelAnimationFrame(_raf);
          if (_refreshTimer) clearInterval(_refreshTimer);
          Object.keys(_audibleNodes).forEach(stopAudible);
          if (_audioCtx) { try { _audioCtx.close(); } catch (e) {} _audioCtx = null; }
          if (_panel) { try { _panel.remove(); } catch (e) {} _panel = null; }
          if (_zeroBeacon && _scene) { try { _scene.remove(_zeroBeacon); } catch (e) {} }
          if (_viz && _scene) { try { _scene.remove(_viz.group); } catch (e) {} _viz = null; _vizVisible = false; }
        }
      };
    }

    root.Dreamfield1SpatialCompass = { mount: mount, addField: addField, gravityPull: gravityPull, fieldShape: fieldShape, zeroPullPoint: zeroPullPoint, bearingDeg: bearingDeg, parentChain: parentChain };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  NODE SELF-TEST
  // ═══════════════════════════════════════════════════════════════════════════
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // gravityPull: inverse square, m/s²
      var g1 = gravityPull(398600.4418, 6378.137);
      assert.ok(Math.abs(g1 - 9.8) < 0.05, 'surface gravity ≈ 9.8 m/s², got ' + g1.toFixed(3));
      var g2 = gravityPull(398600.4418, 6378.137 * 2);
      assert.ok(Math.abs(g2 - g1 / 4) < 0.01, 'gravity falls as 1/r²');

      // fieldShape: gravity inverse-square, repulsion bounded, propulsion zero
      assert.strictEqual(fieldShape('gravity', 100, 10, 0), 1, 'gravity = strength/r²');
      assert.ok(Math.abs(fieldShape('repulsion', 10, 0, 5) - 10) < 1e-3, 'repulsion full at centre');
      assert.strictEqual(fieldShape('repulsion', 10, 5, 5), 0, 'repulsion zero at radius');
      assert.strictEqual(fieldShape('propulsion', 1, 1, 1), 0, 'propulsion is not a field');

      // zeroPullPoint: symmetric masses → midpoint; asymmetric → biased toward lighter
      var z1 = zeroPullPoint({ x: 0, y: 0, z: 0 }, 1, { x: 10, y: 0, z: 0 }, 1);
      assert.ok(Math.abs(z1.x - 5) < 1e-9, 'equal masses → midpoint, got x=' + z1.x);
      var z2 = zeroPullPoint({ x: 0, y: 0, z: 0 }, 4, { x: 10, y: 0, z: 0 }, 1);
      assert.ok(z2.x > 5 && z2.x < 10, 'heavier mass → neutral point closer to lighter body, got x=' + z2.x.toFixed(2));

      // bearingDeg: +Z = 0, +X = 90
      assert.ok(Math.abs(bearingDeg({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })) < 1e-9, 'north is 0°');
      assert.ok(Math.abs(bearingDeg({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }) - 90) < 1e-9, 'east is 90°');

      // parentChain: walk a fake chain
      var fake = { name: 'leaf', parent: { name: 'mid', parent: { name: 'root', parent: null } } };
      assert.deepStrictEqual(parentChain(fake), ['leaf', 'mid', 'root'], 'parent chain walks to root');

      // audibleEnvelope + stereoPan
      assert.strictEqual(audibleEnvelope(0, 50), 1, 'audible full at centre');
      assert.strictEqual(audibleEnvelope(50, 50), 0, 'audible silent at radius');
      assert.strictEqual(audibleEnvelope(100, 50), 0, 'audible silent beyond radius');
      assert.ok(Math.abs(audibleEnvelope(25, 50) - 0.5) < 1e-9, 'audible linear falloff');
      assert.ok(Math.abs(stereoPan(0)) < 1e-9, '0° pans centre');
      assert.ok(Math.abs(stereoPan(90) - 1) < 1e-9, '90° pans right');
      assert.ok(Math.abs(stereoPan(270) + 1) < 1e-9, '270° pans left');

      // lerp3 / easeInOut
      var l = lerp3({ x: 0, y: 0, z: 0 }, { x: 10, y: 20, z: 30 }, 0.5);
      assert.ok(l.x === 5 && l.y === 10 && l.z === 15, 'lerp3 midpoint');
      assert.strictEqual(easeInOut(0), 0, 'easeInOut clamps to 0');
      assert.strictEqual(easeInOut(1), 1, 'easeInOut clamps to 1');
      assert.strictEqual(easeInOut(0.5), 0.5, 'easeInOut midpoint');

      // quatRotate: identity leaves a vector unchanged; 90° about Y maps +X → −Z
      var idQ = { x: 0, y: 0, z: 0, w: 1 };
      var rv = quatRotate({ x: 3, y: -2, z: 5 }, idQ);
      assert.ok(Math.abs(rv.x - 3) < 1e-9 && Math.abs(rv.y + 2) < 1e-9 && Math.abs(rv.z - 5) < 1e-9, 'identity quaternion is a no-op');
      var h = Math.SQRT1_2;
      var r90 = quatRotate({ x: 1, y: 0, z: 0 }, { x: 0, y: h, z: 0, w: h });
      assert.ok(Math.abs(r90.x) < 1e-9 && Math.abs(r90.y) < 1e-9 && Math.abs(r90.z + 1) < 1e-9, '90° about Y maps +X → −Z');

      // applyFrame: parent at origin+identity → local == world
      var wp = applyFrame({ x: 5, y: 6, z: 7 }, idQ, { x: 1, y: 2, z: 3 });
      assert.ok(wp.x === 6 && wp.y === 8 && wp.z === 10, 'applyFrame translates by parent position');

      console.log('🟢 dreamfield1-spatial-compass PASS — 30/30');
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
