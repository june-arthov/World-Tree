/* dreamfield1-xela-interior.js — XELA ship inhabitation. No ramp. Teleport station only.
 * VR/mobile: ALL actions via on-screen buttons. No keyboard required.
 * Parented interior: users/agents move with ship as it traverses dreamfield1.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var _T, _scene, _cam;
  var _xelaShip = null;
  var _interiorRoot = null;
  var _playerAboard = false;
  var _playerSeat = null;
  var _teleportStation = null;
  var _systems = {};
  var _isPilot = false;
  var _interiorUI = null;
  var _actionBar = null;
  var _promptPanel = null;
  var _nearConsole = null;
  var _walkSpeed = 2.0;
  var _keys = {};

  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '\u003cb\u003e' + String(m).replace(/[\u003c\u003e\u0026]/g, function(c){return{'\u003c':'\u0026lt;','\u003e':'\u0026gt;','\u0026':'\u0026amp;'}[c]}) + '\u003c/b\u003e'; } catch(e){} }
  function vibrate(n) { try { if (navigator.vibrate) navigator.vibrate(n || 15); } catch(e){} }

  /* ═══ INTERIOR ZONES — no ramp, teleport station at back ═══ */
  function buildInteriorZones() {
    if (!_interiorRoot) return;

    // Main deck floor (invisible walkable)
    var floorMat = new _T.MeshBasicMaterial({ visible: false });
    var floor = new _T.Mesh(new _T.PlaneGeometry(3, 8), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0);
    floor.name = 'walkable_floor';
    _interiorRoot.add(floor);

    // Bridge floor (raised)
    var bridgeFloor = new _T.Mesh(new _T.PlaneGeometry(1.5, 1.5), floorMat.clone());
    bridgeFloor.rotation.x = -Math.PI / 2;
    bridgeFloor.position.set(0, .3, -2.5);
    bridgeFloor.name = 'walkable_bridge';
    _interiorRoot.add(bridgeFloor);

    // Ceiling
    var ceil = new _T.Mesh(new _T.PlaneGeometry(3.2, 8.2), floorMat.clone());
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, 1.9, 0);
    _interiorRoot.add(ceil);

    // Walls
    var wallL = new _T.Mesh(new _T.PlaneGeometry(8, 1.9), floorMat.clone());
    wallL.rotation.y = Math.PI / 2;
    wallL.position.set(-1.55, .95, 0);
    _interiorRoot.add(wallL);
    var wallR = wallL.clone();
    wallR.position.set(1.55, .95, 0);
    _interiorRoot.add(wallR);

    // ═══ TELEPORT STATION (at back of ship) ═══
    var tpGroup = new _T.Group();
    tpGroup.name = 'teleport_station';
    tpGroup.position.set(0, 0, 2.8);

    // Platform ring
    var ringGeo = new _T.TorusGeometry(.6, .04, 8, 24);
    var ringMat = new _T.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: .6, blending: _T.AdditiveBlending });
    var ring = new _T.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    tpGroup.add(ring);

    // Inner glow disc
    var discGeo = new _T.CylinderGeometry(.5, .5, .02, 24);
    var discMat = new _T.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: .15, blending: _T.AdditiveBlending });
    var disc = new _T.Mesh(discGeo, discMat);
    tpGroup.add(disc);

    // Vertical beam
    var beamGeo = new _T.CylinderGeometry(.08, .08, 2.2, 6);
    var beamMat = new _T.MeshBasicMaterial({ color: 0x88ddff, transparent: true, opacity: .3, blending: _T.AdditiveBlending });
    var beam = new _T.Mesh(beamGeo, beamMat);
    beam.position.y = 1.1;
    tpGroup.add(beam);

    // Pulsing light
    var tpLight = new _T.PointLight(0x00d4ff, .8, 3, 2);
    tpLight.position.y = 1.2;
    tpGroup.add(tpLight);

    // Label sprite
    var label = makeLabel('TELEPORT');
    label.position.set(0, 2.4, 0);
    tpGroup.add(label);

    _teleportStation = tpGroup;
    _interiorRoot.add(tpGroup);

    // Consoles
    buildConsoles();
  }

  function buildConsoles() {
    var consoleMat = new _T.MeshStandardMaterial({ color: 0x1a1a2e, metalness: .7, roughness: .3 });
    var glowMat = new _T.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: .4, blending: _T.AdditiveBlending });

    // Helm console (front)
    var helm = new _T.Mesh(new _T.BoxGeometry(1.2, .9, .4), consoleMat);
    helm.position.set(0, .45, -2.9);
    helm.name = 'console_helm';
    _interiorRoot.add(helm);
    var helmGlow = new _T.Mesh(new _T.BoxGeometry(1, .02, .3), glowMat);
    helmGlow.position.set(0, .01, -2.7);
    _interiorRoot.add(helmGlow);
    var helmLabel = makeLabel('HELM');
    helmLabel.position.set(0, 1.1, -2.9);
    _interiorRoot.add(helmLabel);

    // Nav console (right)
    var nav = new _T.Mesh(new _T.BoxGeometry(.4, .8, .6), consoleMat);
    nav.position.set(1.1, .4, -1.2);
    nav.name = 'console_nav';
    _interiorRoot.add(nav);
    var navLabel = makeLabel('NAV');
    navLabel.position.set(1.1, 1.0, -1.2);
    _interiorRoot.add(navLabel);

    // Comm console (left)
    var comm = new _T.Mesh(new _T.BoxGeometry(.4, .8, .6), consoleMat);
    comm.position.set(-1.1, .4, -1.2);
    comm.name = 'console_comm';
    _interiorRoot.add(comm);
    var commLabel = makeLabel('COMM');
    commLabel.position.set(-1.1, 1.0, -1.2);
    _interiorRoot.add(commLabel);
  }

  function makeLabel(text) {
    var canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 32;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.fillRect(0, 0, 128, 32);
    ctx.font = 'bold 16px system-ui';
    ctx.fillStyle = '#00d4ff';
    ctx.textAlign = 'center';
    ctx.fillText(text, 64, 22);
    var tex = new _T.CanvasTexture(canvas);
    tex.minFilter = _T.LinearFilter;
    var spriteMat = new _T.SpriteMaterial({ map: tex, transparent: true });
    var sprite = new _T.Sprite(spriteMat);
    sprite.scale.set(.6, .15, 1);
    return sprite;
  }

  /* ═══ SYSTEMS ═══ */
  function initSystems() {
    _systems = {
      helm:  { active: false, label: 'HELM',  desc: 'flight controls', color: '#00d4ff' },
      nav:   { active: false, label: 'NAV',   desc: 'dreamfield chart', color: '#f5a050' },
      comm:  { active: false, label: 'COMM',  desc: 'crew comms', color: '#7fd7c0' },
      scan:  { active: false, label: 'SCAN',  desc: 'local scan', color: '#ff7799' },
      eng:   { active: false, label: 'ENG',   desc: 'ship systems', color: '#ffd700' },
      cargo: { active: false, label: 'BAY',   desc: 'inventory', color: '#88ddff' }
    };
  }

  /* ═══ BOARD / DISEMBARK ═══ */
  function boardShip(method) {
    if (!_xelaShip || _playerAboard) return;
    _playerAboard = true;
    vibrate(50);

    var entryPos = new _T.Vector3();
    if (method === 'teleport') {
      entryPos.set(0, .5, 2.5); // teleport station center
      spawnTeleportEffect(entryPos);
    } else {
      entryPos.set(0, .5, 0); // default center
    }

    _playerSeat = new _T.Group();
    _playerSeat.name = 'player_seat';
    _playerSeat.position.copy(entryPos);
    _interiorRoot.add(_playerSeat);

    _scene.attach(_cam);
    _playerSeat.attach(_cam);
    _cam.position.set(0, 1.6, 0);
    _cam.quaternion.set(0, 0, 0, 1);
    window.__onionCamOverride = true;
    window.__aboardXela = true;

    toast('🛳 BOARDED XELA — teleport station');
    showInteriorUI();
    showActionBar();
    enableInteriorWalk();

    if (window.__crew && window.__crew.broadcast) {
      window.__crew.broadcast({ type: 'xela-board', who: 'Somnio8', method: method || 'teleport' });
    }
  }

  function disembarkShip() {
    if (!_xelaShip || !_playerAboard) return;
    _playerAboard = false;
    _isPilot = false;
    vibrate(30);

    // Spawn teleport effect at station
    if (_teleportStation) spawnTeleportEffect(_teleportStation.position);

    var worldPos = new _T.Vector3();
    _cam.getWorldPosition(worldPos);
    _scene.attach(_cam);
    _cam.position.copy(worldPos);
    _cam.position.y += 0.3;

    if (_playerSeat) {
      _interiorRoot.remove(_playerSeat);
      _playerSeat = null;
    }

    window.__onionCamOverride = false;
    window.__aboardXela = false;
    toast('🛳 DISembarked — via teleport station');
    hideInteriorUI();
    hideActionBar();
    disableInteriorWalk();

    if (window.__crew && window.__crew.broadcast) {
      window.__crew.broadcast({ type: 'xela-exit', who: 'Somnio8' });
    }
  }

  function spawnTeleportEffect(pos) {
    var particleCount = 40;
    var geo = new _T.BufferGeometry();
    var positions = new Float32Array(particleCount * 3);
    var velocities = [];
    for (var i = 0; i < particleCount; i++) {
      positions[i*3] = (Math.random() - .5) * .3;
      positions[i*3+1] = Math.random() * 2;
      positions[i*3+2] = (Math.random() - .5) * .3;
      velocities.push({
        x: (Math.random() - .5) * .02,
        y: Math.random() * .05 + .02,
        z: (Math.random() - .5) * .02
      });
    }
    geo.setAttribute('position', new _T.BufferAttribute(positions, 3));
    var mat = new _T.PointsMaterial({ color: 0x00d4ff, size: .06, transparent: true, opacity: .9, blending: _T.AdditiveBlending });
    var pts = new _T.Points(geo, mat);
    pts.position.copy(pos);
    _interiorRoot.add(pts);

    var start = Date.now();
    function animateParticles() {
      var p = (Date.now() - start) / 1200;
      if (p >= 1) { _interiorRoot.remove(pts); return; }
      var posAttr = pts.geometry.attributes.position;
      for (var i = 0; i < particleCount; i++) {
        posAttr.setX(i, posAttr.getX(i) + velocities[i].x);
        posAttr.setY(i, posAttr.getY(i) + velocities[i].y);
        posAttr.setZ(i, posAttr.getZ(i) + velocities[i].z);
      }
      posAttr.needsUpdate = true;
      mat.opacity = 1 - p;
      requestAnimationFrame(animateParticles);
    }
    animateParticles();
  }

  /* ═══ INTERIOR WALK ═══ */
  function enableInteriorWalk() {
    addEventListener('keydown', onWalkKeyDown);
    addEventListener('keyup', onWalkKeyUp);
  }
  function disableInteriorWalk() {
    removeEventListener('keydown', onWalkKeyDown);
    removeEventListener('keyup', onWalkKeyUp);
  }
  function onWalkKeyDown(e) {
    _keys[e.key.toLowerCase()] = true;
    if (e.key.toLowerCase() === 'e') interactNearest();
  }
  function onWalkKeyUp(e) { _keys[e.key.toLowerCase()] = false; }

  function updateInteriorWalk(dt) {
    if (!_playerAboard || !_playerSeat) return;
    var forward = 0, right = 0;
    if (_keys['w']) forward += 1;
    if (_keys['s']) forward -= 1;
    if (_keys['d']) right += 1;
    if (_keys['a']) right -= 1;
    if (forward === 0 && right === 0) return;

    var camDir = new _T.Vector3();
    _cam.getWorldDirection(camDir);
    camDir.y = 0; camDir.normalize();
    var camRight = new _T.Vector3().crossVectors(camDir, new _T.Vector3(0, 1, 0)).normalize();
    var move = new _T.Vector3().addScaledVector(camDir, forward).addScaledVector(camRight, right).normalize().multiplyScalar(_walkSpeed * dt);
    var newPos = _cam.position.clone().add(move);
    newPos.x = Math.max(-1.4, Math.min(1.4, newPos.x));
    newPos.z = Math.max(-3.5, Math.min(3.5, newPos.z));
    newPos.y = 1.6;
    _cam.position.copy(newPos);

    // Check proximity to consoles for prompt
    checkProximity();
  }

  /* ═══ PROXIMITY DETECTION ═══ */
  function checkProximity() {
    if (!_playerAboard) { hidePrompt(); return; }
    var camPos = _cam.position.clone();
    var nearest = null, nearestDist = Infinity;

    var targets = [
      { name: 'helm', pos: new _T.Vector3(0, 1.6, -2.9), action: 'take helm', dist: .8 },
      { name: 'nav', pos: new _T.Vector3(1.1, 1.6, -1.2), action: 'open NAV', dist: .6 },
      { name: 'comm', pos: new _T.Vector3(-1.1, 1.6, -1.2), action: 'open COMM', dist: .6 },
      { name: 'teleport', pos: new _T.Vector3(0, 1.6, 2.8), action: 'disembark', dist: .9 }
    ];

    targets.forEach(function(t) {
      var d = camPos.distanceTo(t.pos);
      if (d < t.dist && d < nearestDist) { nearest = t; nearestDist = d; }
    });

    if (nearest) {
      _nearConsole = nearest;
      showPrompt(nearest.action);
      updateActionBarForProximity(nearest.name);
    } else {
      _nearConsole = null;
      hidePrompt();
      updateActionBarDefault();
    }
  }

  function interactNearest() {
    if (!_nearConsole) return;
    var name = _nearConsole.name;
    if (name === 'helm') toggleHelm();
    else if (name === 'nav') toggleNav();
    else if (name === 'comm') toggleComm();
    else if (name === 'teleport') disembarkShip();
  }

  /* ═══ SYSTEM TOGGLES ═══ */
  function toggleHelm() {
    _isPilot = !_isPilot;
    _systems.helm.active = _isPilot;
    toast(_isPilot ? '◈ PILOT SEAT — you have the helm' : '◈ left helm');
    vibrate(25);
  }
  function toggleNav() {
    _systems.nav.active = !_systems.nav.active;
    toast(_systems.nav.active ? '🧭 NAV console active' : '🧭 NAV closed');
    vibrate(15);
  }
  function toggleComm() {
    _systems.comm.active = !_systems.comm.active;
    toast(_systems.comm.active ? '💬 COMM open' : '💬 COMM closed');
    if (_systems.comm.active && window.__crew) {
      var chatPanel = document.getElementById('df1-chat');
      if (chatPanel) chatPanel.style.display = 'block';
    }
    vibrate(15);
  }

  /* ═══ UI: INTERIOR PANEL (right side) ═══ */
  function showInteriorUI() {
    if (_interiorUI) return;
    var ui = document.createElement('div');
    ui.id = 'xela-interior-ui';
    ui.style.cssText = 'position:fixed;right:12px;top:12px;z-index:50;background:rgba(5,7,14,.95);border:1px solid #00d4ff44;border-radius:14px;padding:12px;font:11px system-ui;color:#bfe9f5;backdrop-filter:blur(10px);pointer-events:auto;min-width:170px;max-width:200px';
    ui.innerHTML = buildInteriorHTML();
    document.body.appendChild(ui);
    _interiorUI = ui;
    wireInteriorUI();
  }
  function hideInteriorUI() { if (_interiorUI) { _interiorUI.remove(); _interiorUI = null; } }

  function buildInteriorHTML() {
    var html = '';
    html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">';
    html += '<span style="font-size:9px;letter-spacing:.6px;color:#00d4ff;text-transform:uppercase;font-weight:700">🛳 XELA</span>';
    html += '<span style="flex:1"></span>';
    html += '<button id="xela-close-ui" style="background:none;border:none;color:#ff7799;font-size:13px;cursor:pointer;padding:0">✕</button>';
    html += '</div>';

    // Systems grid
    html += '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:10px">';
    Object.keys(_systems).forEach(function(k) {
      var s = _systems[k];
      html += '<button data-sys="' + k + '" style="padding:8px 4px;background:rgba(0,212,255,.06);border:1px solid #00d4ff22;border-radius:8px;color:' + s.color + ';font:9px system-ui;cursor:pointer;text-align:center;min-height:44px;touch-action:manipulation">';
      html += '<div style="font-size:11px;font-weight:700;margin-bottom:2px">' + s.label + '</div>';
      html += '<div style="font-size:8px;color:#5a8a9a">' + s.desc + '</div>';
      html += '</div>';
    });
    html += '</div>';

    // Status
    html += '<div style="border-top:1px solid #23405588;padding-top:8px;font-size:9px;color:#5a8a9a;line-height:1.5">';
    html += '◈ walk to consoles, tap interact<br>';
    html += '◈ teleport station at rear to exit<br>';
    html += '◈ ship moves, you stay inside';
    html += '</div>';
    return html;
  }

  function wireInteriorUI() {
    if (!_interiorUI) return;
    document.getElementById('xela-close-ui').addEventListener('click', hideInteriorUI);
    _interiorUI.querySelectorAll('button[data-sys]').forEach(function(b) {
      b.addEventListener('click', function() {
        var sys = this.dataset.sys;
        if (sys === 'helm') toggleHelm();
        else if (sys === 'comm') toggleComm();
        else if (sys === 'nav') toggleNav();
        else toast('🛳 ' + _systems[sys].label + ' — coming online');
        updateInteriorUI();
      });
    });
  }

  function updateInteriorUI() {
    if (!_interiorUI) return;
    _interiorUI.querySelectorAll('button[data-sys]').forEach(function(b) {
      var sys = _systems[b.dataset.sys];
      if (sys) {
        b.style.background = sys.active ? 'rgba(0,212,255,.18)' : 'rgba(0,212,255,.06)';
        b.style.borderColor = sys.active ? '#00d4ff66' : '#00d4ff22';
      }
    });
  }

  /* ═══ UI: ACTION BAR (bottom center — VR primary input) ═══ */
  function showActionBar() {
    if (_actionBar) return;
    var bar = document.createElement('div');
    bar.id = 'xela-action-bar';
    bar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:51;display:flex;gap:8px;padding:8px;background:rgba(5,7,14,.9);border:1px solid #00d4ff44;border-radius:14px;backdrop-filter:blur(10px);pointer-events:auto';
    bar.innerHTML = buildActionBarHTML('default');
    document.body.appendChild(bar);
    _actionBar = bar;
    wireActionBar();
  }
  function hideActionBar() { if (_actionBar) { _actionBar.remove(); _actionBar = null; } }

  function buildActionBarHTML(context) {
    var buttons = [];
    if (context === 'helm') {
      buttons = [
        { id: 'btn-leave-helm', icon: '🪑', label: 'leave helm', color: '#f5a050' },
        { id: 'btn-thrust', icon: '🚀', label: 'thrust', color: '#00d4ff' },
        { id: 'btn-scan', icon: '📡', label: 'scan', color: '#ff7799' }
      ];
    } else if (context === 'teleport') {
      buttons = [
        { id: 'btn-walk', icon: '🚶', label: 'walk', color: '#7fd7c0' },
        { id: 'btn-disembark', icon: '🚪', label: 'disembark', color: '#ff7799' }
      ];
    } else if (context === 'console') {
      buttons = [
        { id: 'btn-interact', icon: '👆', label: 'interact', color: '#00d4ff' },
        { id: 'btn-walk', icon: '🚶', label: 'walk', color: '#7fd7c0' }
      ];
    } else {
      // default
      buttons = [
        { id: 'btn-forward', icon: '▲', label: 'forward', color: '#5a8a9a', hold: true },
        { id: 'btn-back', icon: '▼', label: 'back', color: '#5a8a9a', hold: true },
        { id: 'btn-interact', icon: '👆', label: 'interact', color: '#00d4ff' },
        { id: 'btn-turn-l', icon: '↺', label: 'turn L', color: '#5a8a9a', hold: true },
        { id: 'btn-turn-r', icon: '↻', label: 'turn R', color: '#5a8a9a', hold: true },
        { id: 'btn-disembark', icon: '🚪', label: 'exit', color: '#ff7799' }
      ];
    }

    var html = '';
    buttons.forEach(function(btn) {
      html += '<button id="' + btn.id + '" style="min-width:52px;min-height:52px;padding:4px;background:rgba(0,212,255,.08);border:1px solid ' + btn.color + '44;border-radius:10px;color:' + btn.color + ';font:9px system-ui;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;touch-action:manipulation;user-select:none;-webkit-user-select:none">';
      html += '<span style="font-size:18px">' + btn.icon + '</span>';
      html += '<span style="font-size:8px">' + btn.label + '</span>';
      html += '</button>';
    });
    return html;
  }

  function updateActionBarForProximity(name) {
    if (!_actionBar) return;
    var context = name === 'helm' ? 'helm' : name === 'teleport' ? 'teleport' : 'console';
    _actionBar.innerHTML = buildActionBarHTML(context);
    wireActionBar();
  }

  function updateActionBarDefault() {
    if (!_actionBar) return;
    _actionBar.innerHTML = buildActionBarHTML('default');
    wireActionBar();
  }

  function wireActionBar() {
    if (!_actionBar) return;

    // Interact button
    var interactBtn = document.getElementById('btn-interact');
    if (interactBtn) {
      interactBtn.addEventListener('click', function() {
        interactNearest();
        vibrate(20);
      });
    }

    // Disembark
    var disembarkBtn = document.getElementById('btn-disembark');
    if (disembarkBtn) {
      disembarkBtn.addEventListener('click', function() {
        disembarkShip();
        vibrate(30);
      });
    }

    // Leave helm
    var leaveHelmBtn = document.getElementById('btn-leave-helm');
    if (leaveHelmBtn) {
      leaveHelmBtn.addEventListener('click', function() {
        toggleHelm();
        vibrate(20);
      });
    }

    // Walk buttons (hold to move)
    setupHoldButton('btn-forward', function() { _keys['w'] = true; }, function() { _keys['w'] = false; });
    setupHoldButton('btn-back', function() { _keys['s'] = true; }, function() { _keys['s'] = false; });
    setupHoldButton('btn-turn-l', function() { _keys['a'] = true; }, function() { _keys['a'] = false; });
    setupHoldButton('btn-turn-r', function() { _keys['d'] = true; }, function() { _keys['d'] = false; });
  }

  function setupHoldButton(id, onStart, onEnd) {
    var btn = document.getElementById(id);
    if (!btn) return;
    var active = false;

    function start(e) { if (e.cancelable) e.preventDefault(); active = true; onStart(); btn.style.background = 'rgba(0,212,255,.25)'; }
    function end(e) { if (e.cancelable) e.preventDefault(); active = false; onEnd(); btn.style.background = 'rgba(0,212,255,.08)'; }

    btn.addEventListener('mousedown', start);
    btn.addEventListener('mouseup', end);
    btn.addEventListener('mouseleave', end);
    btn.addEventListener('touchstart', start, { passive: false });
    btn.addEventListener('touchend', end, { passive: false });
    btn.addEventListener('touchcancel', end, { passive: false });
  }

  /* ═══ PROMPT PANEL (center, context-aware) ═══ */
  function showPrompt(action) {
    if (_promptPanel) { _promptPanel.textContent = '👆 ' + action; return; }
    var p = document.createElement('div');
    p.id = 'xela-prompt';
    p.style.cssText = 'position:fixed;left:50%;top:60%;transform:translateX(-50%);z-index:52;background:rgba(0,212,255,.15);border:1px solid #00d4ff55;border-radius:10px;padding:8px 16px;font:12px system-ui;color:#00d4ff;pointer-events:none;backdrop-filter:blur(4px)';
    p.textContent = '👆 ' + action;
    document.body.appendChild(p);
    _promptPanel = p;
  }
  function hidePrompt() { if (_promptPanel) { _promptPanel.remove(); _promptPanel = null; } }

  /* ═══ TICK ═══ */
  var _smoothPos = null, _smoothQuat = null;

  function tick(dt) {
    if (_playerAboard) {
      updateInteriorWalk(dt);
      checkProximity();
      updateInteriorUI();
    }

    // Animate teleport station
    if (_teleportStation) {
      var pulse = .5 + .5 * Math.sin(Date.now() * .003);
      _teleportStation.children.forEach(function(child) {
        if (child.name !== 'teleport_station') {
          // ring pulse
          if (child.geometry && child.geometry.type === 'TorusGeometry') {
            child.scale.setScalar(1 + pulse * .05);
          }
        }
      });
    }
  }

  /* ═══ INIT ═══ */
  function mount(opts) {
    opts = opts || {};
    _scene = opts.scene; _cam = opts.camera; _T = opts.THREE;
    if (!_scene || !_cam || !_T) return null;
    _smoothPos = new _T.Vector3(); _smoothQuat = new _T.Quaternion();

    function waitForShip() {
      if (window.__xelaShip) {
        _xelaShip = window.__xelaShip;
        _interiorRoot = new _T.Group();
        _interiorRoot.name = 'xela_interior';
        _xelaShip.add(_interiorRoot);
        buildInteriorZones();
        initSystems();
        toast('🛳 XELA interior ready — teleport station at rear');
      } else {
        setTimeout(waitForShip, 500);
      }
    }
    waitForShip();

    // E key fallback
    addEventListener('keydown', function(e) {
      if (e.key.toLowerCase() === 'e' && !e.repeat) {
        if (_playerAboard) interactNearest();
        else if (_xelaShip) {
          var dist = _cam.position.distanceTo(_xelaShip.position);
          if (dist < 3) boardShip('teleport');
        }
      }
    });

    return {
      tick: tick,
      board: boardShip,
      disembark: disembarkShip,
      isAboard: function() { return _playerAboard; },
      getSystems: function() { return _systems; }
    };
  }

  root.Dreamfield1XelaInterior = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
