/* dreamfield1-xela-screens.js — diegetic UI screens inside XELA ship.
 * Live exterior camera, crew roster, ship systems, nav chart.
 * CanvasTexture meshes update every frame.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var _T, _scene, _cam, _ren;
  var _xelaShip = null;
  var _screens = {};
  var _screenUpdateInterval = null;

  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '\u003cb\u003e' + String(m).replace(/[\u003c\u003e\u0026]/g, function(c){return{'\u003c':'\u0026lt;','\u003e':'\u0026gt;','\u0026':'\u0026amp;'}[c]}) + '\u003c/b\u003e'; } catch(e){} }

  /* ═══ CANVAS TEXTURE BUILDER ═══ */
  function createScreenTexture(width, height) {
    var canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    var ctx = canvas.getContext('2d');
    var tex = new _T.CanvasTexture(canvas);
    tex.minFilter = _T.LinearFilter;
    tex.magFilter = _T.LinearFilter;
    return { canvas: canvas, ctx: ctx, texture: tex, width: width, height: height };
  }

  /* ═══ SCREEN BUILDERS ═══ */
  var SCREEN_BUILDERS = {
    exterior: function(parent, pos, rot) {
      var s = createScreenTexture(512, 288);
      var mat = new _T.MeshBasicMaterial({ map: s.texture, side: _T.DoubleSide });
      var mesh = new _T.Mesh(new _T.PlaneGeometry(1.6, .9), mat);
      mesh.position.copy(pos);
      mesh.rotation.set(rot.x, rot.y, rot.z);
      mesh.name = 'screen_exterior';
      parent.add(mesh);

      // Frame
      var frame = new _T.Mesh(new _T.BoxGeometry(1.65, .95, .05), new _T.MeshStandardMaterial({ color: 0x1a1a2e, metalness: .8, roughness: .3 }));
      frame.position.copy(pos); frame.rotation.set(rot.x, rot.y, rot.z); frame.position.z -= .03;
      parent.add(frame);

      // Label
      var label = makeScreenLabel('EXT. CAMERA');
      label.position.set(pos.x, pos.y + .55, pos.z);
      parent.add(label);

      return { screen: s, mesh: mesh, type: 'exterior' };
    },

    crew: function(parent, pos, rot) {
      var s = createScreenTexture(256, 384);
      var mat = new _T.MeshBasicMaterial({ map: s.texture, side: _T.DoubleSide });
      var mesh = new _T.Mesh(new _T.PlaneGeometry(.8, 1.2), mat);
      mesh.position.copy(pos);
      mesh.rotation.set(rot.x, rot.y, rot.z);
      mesh.name = 'screen_crew';
      parent.add(mesh);

      var frame = new _T.Mesh(new _T.BoxGeometry(.85, 1.25, .05), new _T.MeshStandardMaterial({ color: 0x1a1a2e, metalness: .8, roughness: .3 }));
      frame.position.copy(pos); frame.rotation.set(rot.x, rot.y, rot.z); frame.position.z -= .03;
      parent.add(frame);

      var label = makeScreenLabel('CREW');
      label.position.set(pos.x, pos.y + .7, pos.z);
      parent.add(label);

      return { screen: s, mesh: mesh, type: 'crew' };
    },

    systems: function(parent, pos, rot) {
      var s = createScreenTexture(320, 256);
      var mat = new _T.MeshBasicMaterial({ map: s.texture, side: _T.DoubleSide });
      var mesh = new _T.Mesh(new _T.PlaneGeometry(1.0, .8), mat);
      mesh.position.copy(pos);
      mesh.rotation.set(rot.x, rot.y, rot.z);
      mesh.name = 'screen_systems';
      parent.add(mesh);

      var frame = new _T.Mesh(new _T.BoxGeometry(1.05, .85, .05), new _T.MeshStandardMaterial({ color: 0x1a1a2e, metalness: .8, roughness: .3 }));
      frame.position.copy(pos); frame.rotation.set(rot.x, rot.y, rot.z); frame.position.z -= .03;
      parent.add(frame);

      var label = makeScreenLabel('SYSTEMS');
      label.position.set(pos.x, pos.y + .5, pos.z);
      parent.add(label);

      return { screen: s, mesh: mesh, type: 'systems' };
    },

    nav: function(parent, pos, rot) {
      var s = createScreenTexture(384, 384);
      var mat = new _T.MeshBasicMaterial({ map: s.texture, side: _T.DoubleSide });
      var mesh = new _T.Mesh(new _T.PlaneGeometry(1.1, 1.1), mat);
      mesh.position.copy(pos);
      mesh.rotation.set(rot.x, rot.y, rot.z);
      mesh.name = 'screen_nav';
      parent.add(mesh);

      var frame = new _T.Mesh(new _T.BoxGeometry(1.15, 1.15, .05), new _T.MeshStandardMaterial({ color: 0x1a1a2e, metalness: .8, roughness: .3 }));
      frame.position.copy(pos); frame.rotation.set(rot.x, rot.y, rot.z); frame.position.z -= .03;
      parent.add(frame);

      var label = makeScreenLabel('NAV');
      label.position.set(pos.x, pos.y + .65, pos.z);
      parent.add(label);

      return { screen: s, mesh: mesh, type: 'nav' };
    }
  };

  function makeScreenLabel(text) {
    var canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 16;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0,0,0,0)'; ctx.fillRect(0, 0, 128, 16);
    ctx.font = 'bold 10px system-ui'; ctx.fillStyle = '#00d4ff'; ctx.textAlign = 'center';
    ctx.fillText(text, 64, 12);
    var tex = new _T.CanvasTexture(canvas);
    var spriteMat = new _T.SpriteMaterial({ map: tex, transparent: true });
    var sprite = new _T.Sprite(spriteMat);
    sprite.scale.set(.5, .06, 1);
    return sprite;
  }

  /* ═══ RENDERERS ═══ */
  function renderExteriorScreen(screen) {
    var c = screen.ctx, w = screen.width, h = screen.height;
    // Dark background
    c.fillStyle = '#050714'; c.fillRect(0, 0, w, h);

    // Grid
    c.strokeStyle = '#0a2a40'; c.lineWidth = 1;
    for (var i = 0; i < w; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); }
    for (var i = 0; i < h; i += 32) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }

    // Crosshair
    c.strokeStyle = '#00d4ff44'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(w/2, h/2 - 20); c.lineTo(w/2, h/2 + 20); c.stroke();
    c.beginPath(); c.moveTo(w/2 - 20, h/2); c.lineTo(w/2 + 20, h/2); c.stroke();

    // Simulated camera feed (circles representing planets/stars)
    c.fillStyle = '#00d4ff22';
    var t = Date.now() * .0002;
    for (var i = 0; i < 5; i++) {
      var x = w/2 + Math.sin(t + i * 1.5) * 120;
      var y = h/2 + Math.cos(t + i * 1.2) * 80;
      var r = 8 + i * 4;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#00d4ff33'; c.lineWidth = 1; c.stroke();
    }

    // HUD overlay
    c.fillStyle = '#00d4ff'; c.font = '10px monospace';
    c.fillText('EXT. CAMERA FEED', 10, 20);
    c.fillText('AZ: ' + (Math.sin(t)*180/Math.PI).toFixed(1) + '°', 10, h - 30);
    c.fillText('EL: ' + (Math.cos(t*.7)*45).toFixed(1) + '°', 10, h - 15);
    c.fillText('LIVE', w - 40, 20);

    // Scan lines
    c.fillStyle = 'rgba(0,212,255,.03)';
    for (var i = 0; i < h; i += 4) { c.fillRect(0, i, w, 1); }

    screen.texture.needsUpdate = true;
  }

  function renderCrewScreen(screen) {
    var c = screen.ctx, w = screen.width, h = screen.height;
    c.fillStyle = '#050714'; c.fillRect(0, 0, w, h);

    // Header
    c.fillStyle = '#00d4ff'; c.font = 'bold 12px system-ui';
    c.fillText('CREW ROSTER', 10, 20);
    c.fillStyle = '#1a3a50'; c.fillRect(0, 28, w, 1);

    var crew = window.__crew && window.__crew.getHere ? window.__crew.getHere() : [];
    var y = 45;
    if (!crew.length) {
      c.fillStyle = '#3a5a6a'; c.font = '10px system-ui';
      c.fillText('no crew nearby', 10, y);
    } else {
      crew.forEach(function(p) {
        // Status dot
        c.fillStyle = p.speaking ? '#7fffd4' : '#00d4ff';
        c.beginPath(); c.arc(14, y - 3, 3, 0, Math.PI * 2); c.fill();

        // Name
        c.fillStyle = '#bfe9f5'; c.font = '10px system-ui';
        c.fillText(p.who, 24, y);

        // Distance
        c.fillStyle = '#5a8a9a'; c.font = '9px system-ui';
        c.fillText((p.dist ? p.dist.toFixed(1) + ' km' : '—'), 24, y + 14);

        y += 32;
      });
    }

    // Scan line
    var scanY = (Date.now() % 2000) / 2000 * h;
    c.fillStyle = 'rgba(0,212,255,.08)';
    c.fillRect(0, scanY, w, 2);

    screen.texture.needsUpdate = true;
  }

  function renderSystemsScreen(screen) {
    var c = screen.ctx, w = screen.width, h = screen.height;
    c.fillStyle = '#050714'; c.fillRect(0, 0, w, h);

    c.fillStyle = '#00d4ff'; c.font = 'bold 12px system-ui';
    c.fillText('SHIP SYSTEMS', 10, 20);

    var systems = window.__xelaInt && window.__xelaInt.getSystems ? window.__xelaInt.getSystems() : {};
    var items = [
      { label: 'HELM', key: 'helm', color: '#00d4ff' },
      { label: 'NAV', key: 'nav', color: '#f5a050' },
      { label: 'COMM', key: 'comm', color: '#7fd7c0' },
      { label: 'ENG', key: 'eng', color: '#ffd700' },
      { label: 'BAY', key: 'cargo', color: '#88ddff' }
    ];

    var y = 40;
    items.forEach(function(item) {
      var active = systems[item.key] && systems[item.key].active;

      // Bar background
      c.fillStyle = '#0a1420'; c.fillRect(10, y, w - 20, 18);
      if (active) {
        c.fillStyle = item.color + '44';
        c.fillRect(10, y, (w - 20) * .7, 18);
      }

      // Label
      c.fillStyle = active ? item.color : '#5a8a9a'; c.font = '9px system-ui';
      c.fillText(item.label, 14, y + 12);

      // Status
      c.fillStyle = active ? '#7fffd4' : '#3a5a6a'; c.font = '8px system-ui';
      c.fillText(active ? 'ONLINE' : 'STANDBY', w - 55, y + 12);

      y += 26;
    });

    // Bottom status
    c.fillStyle = '#1a3a50'; c.fillRect(0, h - 30, w, 1);
    c.fillStyle = '#5a8a9a'; c.font = '9px system-ui';
    c.fillText('XELA-7 STATUS: OPERATIONAL', 10, h - 10);

    screen.texture.needsUpdate = true;
  }

  function renderNavScreen(screen) {
    var c = screen.ctx, w = screen.width, h = screen.height;
    c.fillStyle = '#050714'; c.fillRect(0, 0, w, h);

    // Grid
    c.strokeStyle = '#0a2a40'; c.lineWidth = 1;
    for (var i = 0; i < w; i += 24) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); }
    for (var i = 0; i < h; i += 24) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }

    // Center (ship)
    var cx = w / 2, cy = h / 2;
    c.fillStyle = '#00d4ff'; c.beginPath(); c.arc(cx, cy, 4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#00d4ff88'; c.lineWidth = 1;
    c.beginPath(); c.arc(cx, cy, 12, 0, Math.PI * 2); c.stroke();

    // Waypoints
    var t = Date.now() * .0001;
    for (var i = 0; i < 6; i++) {
      var wx = cx + Math.sin(t + i * 1.2) * 80;
      var wy = cy + Math.cos(t + i * .9) * 60;
      c.fillStyle = i === 0 ? '#f5a050' : '#5a8a9a';
      c.beginPath(); c.arc(wx, wy, 3, 0, Math.PI * 2); c.fill();
      c.font = '8px system-ui'; c.fillStyle = '#5a8a9a';
      c.fillText('WP-' + i, wx + 6, wy + 3);
    }

    // Heading ring
    c.strokeStyle = '#00d4ff33'; c.lineWidth = 2;
    c.beginPath(); c.arc(cx, cy, 50, 0, Math.PI * 2); c.stroke();

    // Compass
    c.fillStyle = '#00d4ff'; c.font = '10px system-ui';
    c.fillText('N', cx - 3, 12);
    c.fillText('S', cx - 3, h - 4);
    c.fillText('W', 4, cy + 3);
    c.fillText('E', w - 10, cy + 3);

    // Scan sweep
    var sweep = (Date.now() % 3000) / 3000 * Math.PI * 2;
    c.strokeStyle = 'rgba(0,212,255,.2)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(sweep) * 90, cy + Math.sin(sweep) * 90); c.stroke();

    screen.texture.needsUpdate = true;
  }

  /* ═══ BUILD SCREENS ═══ */
  function buildScreens() {
    if (!_xelaShip || !_scene) return;
    var interior = _xelaShip.getObjectByName('xela_interior');
    if (!interior) {
      setTimeout(buildScreens, 500);
      return;
    }

    // Front screen (above helm)
    _screens.exterior = SCREEN_BUILDERS.exterior(interior, new _T.Vector3(0, 1.3, -3.2), { x: .1, y: 0, z: 0 });

    // Left wall (crew roster)
    _screens.crew = SCREEN_BUILDERS.crew(interior, new _T.Vector3(-1.35, 1.1, -1), { x: 0, y: Math.PI / 2, z: 0 });

    // Right wall (systems)
    _screens.systems = SCREEN_BUILDERS.systems(interior, new _T.Vector3(1.35, 1.0, -1), { x: 0, y: -Math.PI / 2, z: 0 });

    // Back wall above teleport (nav chart)
    _screens.nav = SCREEN_BUILDERS.nav(interior, new _T.Vector3(0, 1.2, 2.5), { x: 0, y: Math.PI, z: 0 });

    toast('◈ XELA screens online');
    // expose the live diegetic screens to the XELA hub (the 📺 layer renders them as thumbnails)
    root.__xelaScreens = { get: function () { return _screens; } };
  }

  /* ═══ UPDATE LOOP ═══ */
  function startUpdates() {
    if (_screenUpdateInterval) return;
    _screenUpdateInterval = setInterval(function() {
      if (_screens.exterior) renderExteriorScreen(_screens.exterior.screen);
      if (_screens.crew) renderCrewScreen(_screens.crew.screen);
      if (_screens.systems) renderSystemsScreen(_screens.systems.screen);
      if (_screens.nav) renderNavScreen(_screens.nav.screen);
    }, 100); // 10 fps for screens
  }

  /* ═══ INIT ═══ */
  function mount(opts) {
    opts = opts || {};
    _scene = opts.scene; _cam = opts.camera; _T = opts.THREE; _ren = opts.renderer;
    if (!_scene || !_cam || !_T) return null;

    function waitForShip() {
      if (window.__xelaShip) {
        _xelaShip = window.__xelaShip;
        buildScreens();
        startUpdates();
      } else {
        setTimeout(waitForShip, 500);
      }
    }
    waitForShip();

    return {
      screens: _screens,
      refresh: function() {
        if (_screens.exterior) renderExteriorScreen(_screens.exterior.screen);
        if (_screens.crew) renderCrewScreen(_screens.crew.screen);
        if (_screens.systems) renderSystemsScreen(_screens.systems.screen);
        if (_screens.nav) renderNavScreen(_screens.nav.screen);
      }
    };
  }

  root.Dreamfield1XelaScreens = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
