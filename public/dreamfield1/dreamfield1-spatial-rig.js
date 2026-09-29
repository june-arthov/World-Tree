/* dreamfield1-spatial-rig.js — client-side consumer of the tetrahedral spatial tensor.
 *
 * Receives { type: 'spatial-tensor', tensor, vertices, tick, locked } over WebSocket
 * from the server's spatial-bridge engine. Renders a constellation HUD showing
 * the 4 tetrahedron vertices (3 AI + human) and their spatial relationships.
 *
 * When spatialLocked, feeds Percy's compass heading into the head-rig:
 *   - Percy's heading becomes the bearing for the head-rig spawn address
 *   - The tensor's edge strengths modulate the camera's look-at offset
 *   - The human vertex (V3) position syncs to playerRoot via head-rig.spawnAt()
 *
 * This is the bridge that makes the physical ESP32 compass lock the digital head.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.Dreamfield1SpatialRig = { mount: function () { return null; } };
    return;
  }

  var _T, _scene, _cam;
  var _ws = null;
  var _hud = null;
  var _tensor = null;
  var _vertices = null;
  var _locked = false;
  var _tick = 0;
  var _raf = 0;
  var _room = 'spatial-bridge';

  // The 4 tetrahedron vertex colors (match server)
  var VERTEX_COLORS = {
    percy:  '#00d4ff',
    drxr:   '#f5a050',
    xibu:   '#780fff',
    human:  '#00ff60'
  };

  var VERTEX_LABELS = {
    percy:  'PERCY',
    drxr:   'DR XR',
    xibu:   'XIBU',
    human:  'HUMAN'
  };

  // ── HUD ────────────────────────────────────────────────────────────────
  function buildHUD() {
    var el = document.createElement('div');
    el.id = 'df1-spatial';
    el.className = 'hudl-panel';
    el.style.cssText = 'position:fixed;left:12px;top:180px;z-index:9;' +
      'width:200px;background:rgba(6,10,18,.85);border:1px solid #23405588;' +
      'border-radius:11px;padding:10px;font:11px system-ui;color:#bfe9f5;' +
      'backdrop-filter:blur(6px);pointer-events:auto;user-select:none;' +
      'transition:opacity .3s';
    el.innerHTML = '' +
      '<div style="font-size:9px;letter-spacing:.6px;color:#5a8a9a;text-transform:uppercase;margin-bottom:8px">' +
        '<span id="sp-lock" style="color:#445566">○</span> SPATIAL TENSOR' +
      '</div>' +
      '<canvas id="sp-canvas" width="180" height="160" style="display:block;margin:0 auto 8px;border-radius:8px;background:rgba(0,0,0,.3)"></canvas>' +
      '<div id="sp-vertices" style="font-size:9px;line-height:1.6"></div>' +
      '<div id="sp-edges" style="font-size:8px;color:#445566;margin-top:6px;line-height:1.4"></div>';
    document.body.appendChild(el);
    _hud = el;
  }

  function drawConstellation() {
    var canvas = _hud ? _hud.querySelector('#sp-canvas') : null;
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    if (!_vertices) return;

    // Project the tetrahedron onto 2D (simple perspective)
    // The 4 vertices of a regular tetrahedron centered at origin:
    var cx = W / 2, cy = H / 2;
    var s = 50; // scale
    var pts = [
      { x: cx,            y: cy - s * 0.8 },           // V0 top
      { x: cx - s * 0.7,  y: cy + s * 0.3 },           // V1 left
      { x: cx + s * 0.7,  y: cy + s * 0.3 },           // V2 right
      { x: cx,            y: cy + s * 0.1 }             // V3 center (human)
    ];

    // Draw edges (the 6 connections of the tetrahedron)
    for (var i = 0; i < 4; i++) {
      for (var j = i + 1; j < 4; j++) {
        var strength = _tensor ? _tensor[i][j][3] : 0.3;
        var alpha = Math.max(0.1, Math.min(1, strength));
        ctx.strokeStyle = 'rgba(120,160,200,' + alpha.toFixed(2) + ')';
        ctx.lineWidth = 1 + strength * 2;
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[j].x, pts[j].y);
        ctx.stroke();
      }
    }

    // Draw vertices
    var keys = ['percy', 'drxr', 'xibu', 'human'];
    for (var k = 0; k < 4; k++) {
      var v = _vertices[k] || {};
      var color = VERTEX_COLORS[v.id] || '#445566';
      var alive = v.alive;
      ctx.fillStyle = alive ? color : '#2b4050';
      ctx.beginPath();
      ctx.arc(pts[k].x, pts[k].y, alive ? 6 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (alive) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.arc(pts[k].x, pts[k].y, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // Label
      ctx.fillStyle = alive ? color : '#445566';
      ctx.font = '8px system-ui';
      ctx.textAlign = 'center';
      var label = VERTEX_LABELS[v.id] || v.name || '?';
      ctx.fillText(label, pts[k].x, pts[k].y - 12);
    }

    // Lock indicator
    var lockEl = _hud.querySelector('#sp-lock');
    if (lockEl) {
      lockEl.textContent = _locked ? '◉' : '○';
      lockEl.style.color = _locked ? '#00ff60' : '#445566';
    }
  }

  function updateVertexList() {
    var el = _hud ? _hud.querySelector('#sp-vertices') : null;
    if (!el || !_vertices) return;
    var html = '';
    _vertices.forEach(function (v) {
      var color = VERTEX_COLORS[v.id] || '#445566';
      var dot = v.alive ? '●' : '○';
      var pos = v.position ? '(' + (v.position.x || 0).toFixed(1) + ',' + (v.position.z || 0).toFixed(1) + ')' : '—';
      var age = v.age != null ? (v.age / 1000).toFixed(1) + 's' : '—';
      html += '<div style="color:' + (v.alive ? color : '#445566') + '">' +
        dot + ' ' + (VERTEX_LABELS[v.id] || v.name) +
        ' <span style="color:#445566;font-size:8px">' + pos + ' ' + age + '</span></div>';
    });
    el.innerHTML = html;
  }

  function updateEdgeList() {
    var el = _hud ? _hud.querySelector('#sp-edges') : null;
    if (!el || !_tensor) return;
    var labels = ['P↔X', 'P↔D', 'P↔H', 'X↔D', 'X↔H', 'D↔H'];
    var idx = [[0,2],[0,1],[0,3],[2,1],[2,3],[1,3]];
    var html = '';
    for (var k = 0; k < 6; k++) {
      var i = idx[k][0], j = idx[k][1];
      var cell = _tensor[i][j];
      var dist = cell[0], str = cell[3];
      html += '<span style="color:#3a5a6a">' + labels[k] + '</span> ' +
        (str * 100).toFixed(0) + '% ';
    }
    el.innerHTML = html;
  }

  // ── SPATIAL LOCK — feed tensor into head-rig ────────────────────────────
  function applySpatialLock() {
    if (!_locked || !_vertices) return;
    if (!root.__headRig || !root.__headRig.spawnAt) return;

    // Find the human vertex (V3) — that's the player's physical position
    var human = null;
    var percy = null;
    for (var i = 0; i < _vertices.length; i++) {
      if (_vertices[i].id === 'human' && _vertices[i].alive) human = _vertices[i];
      if (_vertices[i].id === 'percy' && _vertices[i].alive) percy = _vertices[i];
    }

    if (!human || !human.position) return;

    // Sync the human's position to the head-rig's playerRoot
    // The compass lat/lng maps to the dreamfield1 world x/z plane
    var T = root.THREE;
    if (!T) return;
    var pos = new T.Vector3(human.position.x || 0, human.position.y || 0, human.position.z || 0);

    // If Percy's heading is available, use it as the facing direction
    var quat = null;
    if (percy && percy.position && percy.position.heading != null) {
      var headingRad = percy.position.heading * Math.PI / 180;
      quat = new T.Quaternion().setFromEuler(new T.Euler(0, headingRad, 0, 'YXZ'));
    }

    root.__headRig.spawnAt(pos, quat);

    // Modulate camera look-at based on the strongest edge
    // (the relationship that matters most right now)
    if (_tensor && root.__headRig && root.__headRig.getRig) {
      var rig = root.__headRig.getRig();
      if (rig && rig.headJoint) {
        // Find the strongest non-self edge from the human vertex (V3)
        var strongestJ = -1, strongestStr = 0;
        for (var j = 0; j < 4; j++) {
          if (j === 3) continue; // skip self
          var s = _tensor[3][j][3];
          if (s > strongestStr) { strongestStr = s; strongestJ = j; }
        }
        // Subtle head-turn toward the strongest relationship partner
        if (strongestJ >= 0) {
          var bearing = _tensor[3][strongestJ][1]; // bearing from human to partner
          var bearingRad = bearing * Math.PI / 180;
          var offset = Math.sin(bearingRad) * 0.02 * strongestStr;
          rig.headJoint.rotation.y += (offset - rig.headJoint.rotation.y) * 0.05;
        }
      }
    }
  }

  // ── WEBSOCKET ───────────────────────────────────────────────────────────
  function connectWS() {
    if (_ws) { try { _ws.close(); } catch (e) {} }
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    _ws = new WebSocket(proto + '//' + location.host + '/');
    _ws.onopen = function () {
      _ws.send(JSON.stringify({ type: 'auth', guest: true, password: 'worldtree' }));
      setTimeout(function () {
        _ws.send(JSON.stringify({ type: 'join-room', slug: _room, playerName: 'spatial-rig' }));
      }, 300);
    };
    _ws.onmessage = function (e) {
      try { handleMessage(JSON.parse(e.data)); } catch (x) {}
    };
    _ws.onclose = function () { setTimeout(connectWS, 3500); };
  }

  function handleMessage(d) {
    if (d.type !== 'spatial-tensor') return;
    _tensor = d.tensor;
    _vertices = d.vertices;
    _locked = !!d.locked;
    _tick = d.tick || 0;
  }

  // ── TICK ─────────────────────────────────────────────────────────────────
  function tick() {
    _raf = requestAnimationFrame(tick);
    if (_hud) {
      drawConstellation();
      updateVertexList();
      updateEdgeList();
    }
    if (_locked) applySpatialLock();
  }

  // ── MOUNT ───────────────────────────────────────────────────────────────
  function mount(opts) {
    opts = opts || {};
    _T = opts.THREE;
    _scene = opts.scene;
    _cam = opts.camera;
    _room = opts.room || 'spatial-bridge';
    if (!_T) { console.warn('[SpatialRig] THREE required'); return null; }

    buildHUD();
    connectWS();
    tick();

    return {
      dispose: function () {
        cancelAnimationFrame(_raf);
        if (_ws) try { _ws.close(); } catch (e) {}
        if (_hud) _hud.remove();
      },
      getTensor: function () { return _tensor; },
      getVertices: function () { return _vertices; },
      isLocked: function () { return _locked; },
      getTick: function () { return _tick; }
    };
  }

  root.Dreamfield1SpatialRig = { mount: mount };

})(typeof window !== 'undefined' ? window : globalThis);