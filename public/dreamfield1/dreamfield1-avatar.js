/* dreamfield1-avatar.js — Somnio8's miniship avatar system.  UX×10 upgrade.
 * Loads the BLEEVR helmet GLB (scene 1bd46c3f), places camera inside seat,
 * provides parented augmentation subnodes (antenna, wings, mask, hands for VR),
 * tuning UI panel with camera modes, orbit controls, mobile gestures, pilot sync.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var _T, _scene, _cam, _ren;
  var _avatar = null, _helm = null, _seat = null;
  var _augs = {};
  var _mode = 'first';          // 'first' | 'third' | 'orbit'
  var _orbit = { yaw: 0, pitch: 0.3, dist: 2.5 };
  var _mouseDown = false, _mx = 0, _my = 0;
  var _launching = false;
  var _ui = null;
  var _uiVisible = false;
  var _touchStart = null, _touchStartTime = 0;
  var _lastModeChange = 0;
  var _pilotSynced = false;

  /* ═══ SCENE CONFIG ═══ */
  var SCENE_ID = '1bd46c3f';
  var GLB_URL = '/scenes/' + SCENE_ID + '/scene.glb';

  /* ═══ UTILS ═══ */
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '\u003cb\u003e' + String(m).replace(/[\u003c\u003e\u0026]/g, function(c){return{'\u003c':'\u0026lt;','\u003e':'\u0026gt;','\u0026':'\u0026amp;'}[c]}) + '\u003c/b>'; } catch(e){} }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpVec3(out, a, b, t) { out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t; return out; }
  function slerpQuat(out, a, b, t) { out.copy(a).slerp(b, t); return out; }
  function shortAngle(d) { while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  function vibrate(n) { try { if (navigator.vibrate) navigator.vibrate(n || 15); } catch(e){} }
  function isMobile() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; }

  /* ═══ AUGMENTATION SUBNODE BUILDERS ═══ */
  var AUG_BUILDERS = {
    antenna: function (T, parent) {
      var g = new T.Group(); g.name = 'aug_antenna';
      var rod = new T.Mesh(new T.CylinderGeometry(.008, .012, .4, 4), new T.MeshStandardMaterial({ color: 0x999999, metalness: .9, roughness: .2 }));
      rod.position.y = .2; g.add(rod);
      var tip = new T.Mesh(new T.SphereGeometry(.025, 6, 6), new T.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: .7, blending: T.AdditiveBlending }));
      tip.position.y = .42; g.add(tip);
      var pulse = new T.PointLight(0x00d4ff, .5, 2, 2); pulse.position.y = .42; g.add(pulse);
      g.position.set(0, .15, -.08); parent.add(g);
      return { group: g, tip: tip, pulse: pulse };
    },
    wings: function (T, parent) {
      var g = new T.Group(); g.name = 'aug_wings';
      var s = new T.Shape(); s.moveTo(0, 0); s.lineTo(.45, -.12); s.lineTo(.3, -.38); s.lineTo(0, -.28);
      var geo = new T.ExtrudeGeometry(s, { depth: .015, bevelEnabled: false });
      var mat = new T.MeshStandardMaterial({ color: 0x1a1a2e, metalness: .6, roughness: .3, transparent: true, opacity: .85, side: T.DoubleSide });
      var wL = new T.Mesh(geo, mat); wL.position.set(.12, 0, -.05); wL.rotation.set(.08, .12, 0); g.add(wL);
      var wR = wL.clone(); wR.position.set(-.12, 0, -.05); wR.rotation.set(.08, -.12, 0); wR.scale.x = -1; g.add(wR);
      parent.add(g);
      return { group: g };
    },
    mask: function (T, parent) {
      var g = new T.Group(); g.name = 'aug_mask';
      var visorGeo = new T.SphereGeometry(.18, 12, 12, 0, Math.PI * 2, 0, Math.PI / 2.5);
      var visorMat = new T.MeshPhysicalMaterial({ color: 0x88ddff, transparent: true, opacity: .25, metalness: .95, roughness: .05, transmission: .7, thickness: .3, clearcoat: 1 });
      var visor = new T.Mesh(visorGeo, visorMat); visor.position.set(0, .05, .1); visor.rotation.x = -.1; g.add(visor);
      var ringGeo = new T.TorusGeometry(.22, .003, 8, 24);
      var ringMat = new T.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: .3, blending: T.AdditiveBlending });
      var ring = new T.Mesh(ringGeo, ringMat); ring.position.set(0, .05, .12); ring.rotation.x = Math.PI / 2; g.add(ring);
      parent.add(g);
      return { group: g, ring: ring };
    },
    hands: function (T, parent) {
      var g = new T.Group(); g.name = 'aug_hands';
      var handGeo = new T.SphereGeometry(.04, 6, 6);
      var handMat = new T.MeshStandardMaterial({ color: 0x00d4ff, metalness: .8, roughness: .2, transparent: true, opacity: .5 });
      var hL = new T.Mesh(handGeo, handMat); hL.position.set(.35, -.1, .15); g.add(hL);
      var hR = new T.Mesh(handGeo, handMat); hR.position.set(-.35, -.1, .15); g.add(hR);
      parent.add(g);
      return { group: g, left: hL, right: hR };
    },
    engines: function (T, parent) {
      var g = new T.Group(); g.name = 'aug_engines';
      var engGeo = new T.CylinderGeometry(.04, .06, .18, 8);
      var engMat = new T.MeshStandardMaterial({ color: 0x222222, metalness: .8, roughness: .4 });
      var eL = new T.Mesh(engGeo, engMat); eL.rotation.x = Math.PI / 2; eL.position.set(.15, 0, -.25); g.add(eL);
      var eR = eL.clone(); eR.position.set(-.15, 0, -.25); g.add(eR);
      var glowGeo = new T.TorusGeometry(.045, .008, 6, 12);
      var glowMat = new T.MeshBasicMaterial({ color: 0xff3366, transparent: true, opacity: .8, blending: T.AdditiveBlending });
      var gL = new T.Mesh(glowGeo, glowMat); gL.position.set(.15, 0, -.34); g.add(gL);
      var gR = gL.clone(); gR.position.set(-.15, 0, -.34); g.add(gR);
      var light = new T.PointLight(0xff3366, .6, 2, 2); light.position.set(0, 0, -.4); g.add(light);
      parent.add(g);
      return { group: g, glowL: gL, glowR: gR, light: light };
    }
  };

  /* ═══ LOAD GLB ═══ */
  function loadAvatar() {
    if (!_T) return;
    var loader = new _T.GLTFLoader();
    if (root.MeshoptDecoder) loader.setMeshoptDecoder(root.MeshoptDecoder);
    loader.load(GLB_URL, function (gltf) {
      _helm = gltf.scene;
      _helm.name = 'Somnio8-helm';
      var box = new _T.Box3().setFromObject(_helm);
      var sz = box.getSize(new _T.Vector3());
      var target = .35;
      var k = target / (Math.max(sz.x, sz.y, sz.z) || 1);
      _helm.scale.setScalar(k);
      var c = box.getCenter(new _T.Vector3()).multiplyScalar(k);
      _helm.position.sub(c);
      _avatar = new _T.Group();
      _avatar.name = 'Somnio8-avatar';
      _avatar.add(_helm);
      _seat = new _T.Group();
      _seat.name = 'seat';
      _seat.position.set(0, .08, .05);
      _avatar.add(_seat);
      Object.keys(AUG_BUILDERS).forEach(function (key) {
        try { _augs[key] = AUG_BUILDERS[key](_T, _avatar); } catch (e) { console.warn('aug failed:', key, e); }
      });
      // Head-rig bridge: mount avatar under bodyRig (the "what others see" node)
      if (root.__headRig && root.__headRig.getRig && root.__headRig.getRig()) {
        root.__headRig.getRig().bodyRig.add(_avatar);
      } else {
        _scene.add(_avatar);
      }
      toast('◈ avatar loaded — 1bd46c3f');
      onReady();
    }, undefined, function (err) {
      console.warn('avatar GLB failed, using procedural fallback:', err);
      buildFallbackAvatar();
      onReady();
    });
  }

  /* ═══ FALLBACK ═══ */
  function buildFallbackAvatar() {
    if (!_T) return;
    _avatar = new _T.Group(); _avatar.name = 'Somnio8-avatar-fallback';
    var hull = new _T.Mesh(new _T.SphereGeometry(.2, 12, 12), new _T.MeshStandardMaterial({ color: 0x1a1a2e, metalness: .7, roughness: .3 }));
    _avatar.add(hull);
    var visor = new _T.Mesh(new _T.SphereGeometry(.18, 10, 10, 0, Math.PI * 2, 0, Math.PI / 2.5), new _T.MeshPhysicalMaterial({ color: 0x88ddff, transparent: true, opacity: .35, metalness: .9, roughness: .05 }));
    visor.position.set(0, .02, .06); visor.rotation.x = -.05;
    _avatar.add(visor);
    _seat = new _T.Group(); _seat.name = 'seat'; _seat.position.set(0, .05, .04); _avatar.add(_seat);
    if (AUG_BUILDERS.antenna) try { _augs.antenna = AUG_BUILDERS.antenna(_T, _avatar); } catch(e){}
    if (AUG_BUILDERS.engines) try { _augs.engines = AUG_BUILDERS.engines(_T, _avatar); } catch(e){}
    // Head-rig bridge: mount fallback avatar under bodyRig too
    if (root.__headRig && root.__headRig.getRig && root.__headRig.getRig()) {
      root.__headRig.getRig().bodyRig.add(_avatar);
    } else {
      _scene.add(_avatar);
    }
  }

  /* ═══ LAUNCH SEQUENCE ═══ */
  function launchSequence() {
    if (_launching || !_avatar) return;
    _launching = true;
    toast('🚀 LAUNCH — entering dreamfield');
    var startPos = _cam.position.clone();
    var startQuat = _cam.quaternion.clone();
    var startTime = Date.now();
    var duration = 2500;
    _scene.attach(_cam);
    function animateLaunch() {
      var now = Date.now();
      var p = Math.min(1, (now - startTime) / duration);
      var ease = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      if (_avatar) _avatar.position.y = Math.sin(p * Math.PI * 2) * .05;
      if (p < 1) requestAnimationFrame(animateLaunch); else finishLaunch();
    }
    animateLaunch();
  }

  function finishLaunch() {
    if (!_seat || !_cam) return;
    // Head-rig bridge: if head-rig owns the camera, delegate to it
    if (root.__headRig && root.__headRig.setMode) {
      root.__headRig.setMode('first');
    } else {
      _seat.attach(_cam);
    }
    _cam.position.set(0, 0, 0);
    _cam.quaternion.set(0, 0, 0, 1);
    _mode = 'first';
    _launching = false;
    toast('◈ COCKPIT — tap ◈ to config · drag to look · tap build to create');
    if (_ui) { _ui.style.display = 'block'; _uiVisible = true; }
    updateCameraUI();
  }

  /* ═══ CAMERA MODES ═══ */
  var MODES = [
    { key: 'first', icon: '◈', label: 'cockpit', desc: 'inside helmet', color: '#00d4ff' },
    { key: 'third', icon: '⬡', label: 'chase', desc: 'trails ship', color: '#f5a050' },
    { key: 'orbit', icon: '⟲', label: 'orbit', desc: 'spin around', color: '#7fd7c0' }
  ];

  function setMode(m) {
    if (!_avatar || !_cam) return;
    var now = Date.now();
    if (now - _lastModeChange < 200) return; // debounce
    _lastModeChange = now;
    _mode = m;
    vibrate(20);

    // Head-rig bridge: delegate camera reparenting to head-rig when present
    if (root.__headRig && root.__headRig.setMode) {
      root.__headRig.setMode(m);
      // In first person, still zero the camera locally for the seat reference
      if (m === 'first') {
        if (_cam.parent !== _seat) _seat.attach(_cam);
        _cam.position.set(0, 0, 0);
        _cam.quaternion.set(0, 0, 0, 1);
      }
      _avatar.visible = true;
      window.__onionCamOverride = (m !== 'first');
      updateCameraUI();
      syncToPilot();
      toast('◈ ' + MODES.find(function(x){return x.key===m}).label + ' view');
      return;
    }

    // Legacy path (no head-rig)
    window.__onionCamOverride = (m !== 'first');

    if (m === 'first') {
      if (_cam.parent !== _seat) _seat.attach(_cam);
      _cam.position.set(0, 0, 0);
      _cam.quaternion.set(0, 0, 0, 1);
      _avatar.visible = true;
    } else if (m === 'third' || m === 'orbit') {
      _scene.attach(_cam);
      _avatar.visible = true;
    }

    updateCameraUI();
    syncToPilot();
    toast('◈ ' + MODES.find(function(x){return x.key===m}).label + ' view');
  }

  function toggleMode() {
    var idx = MODES.findIndex(function(x){return x.key===_mode});
    var next = MODES[(idx + 1) % MODES.length].key;
    setMode(next);
  }

  /* ═══ AUG PULSE (shared by head-rig and legacy paths) ═══ */
  function pulseAugs(dt) {
    if (_augs.antenna && _augs.antenna.tip) {
      var pulse = .5 + .5 * Math.sin(Date.now() * .004);
      _augs.antenna.tip.material.opacity = pulse * .7;
      if (_augs.antenna.pulse) _augs.antenna.pulse.intensity = pulse * .5;
    }
    if (_augs.engines) {
      var thrust = .3 + .2 * Math.sin(Date.now() * .003);
      if (_augs.engines.glowL) _augs.engines.glowL.material.opacity = thrust;
      if (_augs.engines.glowR) _augs.engines.glowR.material.opacity = thrust;
    }
  }

  /* ═══ TICK ═══ */
  var _smoothPos = null, _smoothQuat = null;
  var _lastDt = 0;

  function tick(dt) {
    if (!_avatar || !_cam) return;
    // Head-rig bridge: if head-rig is active, it drives the rig; we only pulse augs
    if (root.__headRig && root.__headRig.tick) {
      root.__headRig.tick(dt);
      pulseAugs(dt);
      return;
    }
    _lastDt = dt || 0.016;
    var t = Math.min(1, _lastDt * 6);
    pulseAugs(dt);

    if (_mode === 'first') {
      if (_cam.parent === _seat) {
        var worldPos = new _T.Vector3();
        _seat.getWorldPosition(worldPos);
        _avatar.position.lerp(worldPos, t);
        var worldQuat = new _T.Quaternion();
        _seat.getWorldQuaternion(worldQuat);
        _avatar.quaternion.slerp(worldQuat, t);
      }
      return;
    }

    if (_mode === 'third') {
      var targetPos = _cam.position.clone();
      lerpVec3(_smoothPos, _smoothPos, targetPos, t * 0.4);
      slerpQuat(_smoothQuat, _smoothQuat, _cam.quaternion, t * 0.35);
      _avatar.position.copy(_smoothPos);
      _avatar.quaternion.copy(_smoothQuat);
      var fwd = new _T.Vector3(0, 0, -1).applyQuaternion(_smoothQuat);
      var up = new _T.Vector3(0, 1, 0);
      var right = new _T.Vector3().crossVectors(up, fwd).normalize();
      var trueUp = new _T.Vector3().crossVectors(fwd, right).normalize();
      var chaseOff = new _T.Vector3().addScaledVector(fwd, -1.8).addScaledVector(trueUp, .5);
      var chasePos = _smoothPos.clone().add(chaseOff);
      var lookAt = _smoothPos.clone().add(fwd.clone().multiplyScalar(3));
      lerpVec3(_cam.position, _cam.position, chasePos, t * 0.8);
      _cam.lookAt(lookAt);
      return;
    }

    if (_mode === 'orbit') {
      lerpVec3(_smoothPos, _smoothPos, _cam.position, t * 0.05);
      slerpQuat(_smoothQuat, _smoothQuat, _cam.quaternion, t * 0.1);
      _avatar.position.copy(_smoothPos);
      _avatar.quaternion.copy(_smoothQuat);
      var cy = Math.cos(_orbit.pitch), sy = Math.sin(_orbit.pitch);
      var cx = Math.cos(_orbit.yaw), sx = Math.sin(_orbit.yaw);
      var ox = sx * cy * _orbit.dist;
      var oy = sy * _orbit.dist;
      var oz = cx * cy * _orbit.dist;
      var orbitPos = _smoothPos.clone().add(new _T.Vector3(ox, oy, oz));
      lerpVec3(_cam.position, _cam.position, orbitPos, t * 2);
      _cam.lookAt(_smoothPos);
    }
  }

  /* ═══ UI — UPGRADED ×10 ═══ */
  function buildUIHTML() {
    var html = '';
    // header with collapse
    html += '<div id="av-header" style="display:flex;align-items:center;gap:8px;margin-bottom:10px;cursor:pointer">';
    html += '<span style="font-size:9px;letter-spacing:.6px;color:#f5792a;text-transform:uppercase;font-weight:700">◈ avatar</span>';
    html += '<span style="flex:1"></span>';
    html += '<span id="av-collapse" style="font-size:11px;color:#5a8a9a;cursor:pointer">−</span>';
    html += '</div>';

    // camera modes (tap-friendly)
    html += '<div style="font-size:9px;color:#5a8a9a;margin-bottom:6px;text-transform:uppercase;letter-spacing:.4px">camera</div>';
    html += '<div style="display:flex;gap:4px;margin-bottom:10px">';
    MODES.forEach(function(m) {
      html += '<button data-cam="' + m.key + '" style="flex:1;padding:6px 2px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:8px;color:#7fd7c0;font:9px system-ui;cursor:pointer;text-align:center" title="' + m.desc + '"><div style="font-size:16px;margin-bottom:1px">' + m.icon + '</div>' + m.label + '</button>';
    });
    html += '</div>';

    // orbit controls (hidden unless orbit mode)
    html += '<div id="av-orbit" style="display:none;margin-bottom:10px;padding:6px;background:rgba(0,212,255,.04);border:1px solid #00d4ff22;border-radius:8px">';
    html += '<div style="font-size:9px;color:#5a8a9a;margin-bottom:4px">orbit distance</div>';
    html += '<input type="range" id="av-orbit-zoom" min="1" max="6" step="0.1" value="2.5" style="width:100%;accent-color:#00d4ff">';
    html += '<div style="display:flex;justify-content:space-between;margin-top:4px;font-size:9px;color:#4a6a7a"><span>close</span><span>far</span></div>';
    html += '</div>';

    // augmentations (tap-friendly toggle buttons, not just checkboxes)
    html += '<div style="font-size:9px;color:#5a8a9a;margin-bottom:6px;text-transform:uppercase;letter-spacing:.4px">augmentations</div>';
    var augs = [
      { key: 'antenna', label: 'antenna', checked: true },
      { key: 'wings', label: 'wings', checked: false },
      { key: 'mask', label: 'mask', checked: true },
      { key: 'hands', label: 'hands', checked: false },
      { key: 'engines', label: 'engines', checked: true }
    ];
    html += '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:4px;margin-bottom:8px">';
    augs.forEach(function(a) {
      html += '<button data-aug="' + a.key + '" data-on="' + (a.checked ? '1' : '0') + '" style="padding:5px;background:rgba(0,212,255,.06);border:1px solid #00d4ff22;border-radius:6px;color:#7fd7c0;font:9px system-ui;cursor:pointer;text-align:left;display:flex;align-items:center;gap:4px">';
      html += '<span class="aug-dot" style="width:6px;height:6px;border-radius:50%;background:' + (a.checked ? '#00d4ff' : '#2b4050') + ';transition:background .2s"></span>';
      html += a.label + '</button>';
    });
    html += '</div>';

    // quick actions
    html += '<div style="display:flex;gap:4px;margin-bottom:8px">';
    html += '<button id="av-snap" style="flex:1;padding:5px;background:rgba(0,255,136,.08);border:1px solid #00ff8822;border-radius:6px;color:#7fffd4;font:9px system-ui;cursor:pointer">📸</button>';
    html += '<button id="av-launch" style="flex:1;padding:5px;background:rgba(0,212,255,.12);border:1px solid #00d4ff44;border-radius:6px;color:#00d4ff;font:9px system-ui;cursor:pointer">🚀</button>';
    html += '<button id="av-build" style="flex:1;padding:5px;background:rgba(245,121,42,.1);border:1px solid #f5792a33;border-radius:6px;color:#f5a050;font:9px system-ui;cursor:pointer">⚒</button>';
    html += '</div>';

    // hint
    html += '<div id="av-hint" style="font-size:9px;color:#4a6a7a;text-align:center;line-height:1.4">tap ◈ to toggle panel<br>swipe to orbit · tap mode to switch</div>';

    return html;
  }

  function mountUI() {
    if (_ui) return;
    var ui = document.createElement('div');
    ui.id = 'df1-avatar-ui'; ui.className = 'hudl-panel';
    ui.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:12;background:rgba(6,10,18,.92);border:1px solid #23405588;border-radius:14px;padding:10px 12px;font:11px system-ui;color:#bfe9f5;backdrop-filter:blur(10px);pointer-events:auto;min-width:160px;max-width:200px;display:none;transition:opacity .2s';
    ui.innerHTML = buildUIHTML();
    document.body.appendChild(ui);
    _ui = ui;
    wireUI();
  }

  function wireUI() {
    if (!_ui) return;

    // collapse
    var header = document.getElementById('av-header');
    if (header) {
      header.addEventListener('click', function(e) {
        if (e.target.id === 'av-collapse') {
          _uiVisible = !_uiVisible;
          var content = _ui.querySelectorAll(':scope > *:not(#av-header)');
          content.forEach(function(el) { el.style.display = _uiVisible ? '' : 'none'; });
          document.getElementById('av-collapse').textContent = _uiVisible ? '−' : '+';
        }
      });
    }

    // camera mode buttons
    _ui.querySelectorAll('button[data-cam]').forEach(function(b) {
      b.addEventListener('click', function() {
        setMode(this.dataset.cam);
      });
    });

    // orbit zoom
    var orbitSlider = document.getElementById('av-orbit-zoom');
    if (orbitSlider) {
      orbitSlider.addEventListener('input', function() {
        _orbit.dist = +this.value;
      });
    }

    // augmentation toggle buttons
    _ui.querySelectorAll('button[data-aug]').forEach(function(b) {
      b.addEventListener('click', function() {
        var key = this.dataset.aug;
        var on = this.dataset.on !== '1';
        this.dataset.on = on ? '1' : '0';
        var dot = this.querySelector('.aug-dot');
        if (dot) dot.style.background = on ? '#00d4ff' : '#2b4050';
        if (_augs[key] && _augs[key].group) _augs[key].group.visible = on;
        vibrate(on ? 10 : 5);
      });
    });

    // snap
    var snapBtn = document.getElementById('av-snap');
    if (snapBtn) snapBtn.addEventListener('click', takeSnapshot);

    // launch
    var launchBtn = document.getElementById('av-launch');
    if (launchBtn) launchBtn.addEventListener('click', launchSequence);

    // build
    var buildBtn = document.getElementById('av-build');
    if (buildBtn) buildBtn.addEventListener('click', function() {
      if (window.__build && window.__build.openForge) window.__build.openForge();
      else if (window.Dreamfield1Build) {
        window.__build = Dreamfield1Build.mount({ scene: _scene, camera: _cam, THREE: _T });
        if (window.__build) window.__build.openForge();
      }
    });
  }

  function updateCameraUI() {
    if (!_ui) return;
    // highlight active mode
    _ui.querySelectorAll('button[data-cam]').forEach(function(b) {
      var active = b.dataset.cam === _mode;
      b.style.background = active ? 'rgba(0,212,255,.25)' : 'rgba(0,212,255,.08)';
      b.style.borderColor = active ? '#00d4ff88' : '#00d4ff22';
    });
    // show/hide orbit controls
    var orbitDiv = document.getElementById('av-orbit');
    if (orbitDiv) orbitDiv.style.display = _mode === 'orbit' ? 'block' : 'none';
    // update hint
    var hint = document.getElementById('av-hint');
    if (hint) {
      if (_mode === 'orbit') hint.innerHTML = 'drag to rotate orbit<br>pinch/scroll to zoom';
      else if (_mode === 'third') hint.innerHTML = 'camera trails your ship<br>tap ◈ to switch';
      else hint.innerHTML = 'tap ◈ to toggle panel<br>drag to look · WASD to fly';
    }
  }

  /* ═══ SNAPSHOT ═══ */
  function takeSnapshot() {
    if (!_ren || !_scene || !_cam) return;
    _ren.render(_scene, _cam);
    var dataURL = _ren.domElement.toDataURL('image/png');
    var a = document.createElement('a');
    a.href = dataURL; a.download = 'dreamfield-' + Date.now() + '.png';
    a.click();
    toast('📸 saved');
    vibrate(30);
  }

  /* ═══ PILOT SYNC ═══ */
  function syncToPilot() {
    if (window.__pilot && window.__pilot.setMode) {
      var pilotMode = _mode === 'first' ? 'cockpit' : _mode === 'third' ? 'chase' : 'orbit';
      window.__pilot.setMode(pilotMode);
      _pilotSynced = true;
    }
  }

  function syncFromPilot() {
    if (!window.__pilot) return;
    var state = window.__pilot.getState ? window.__pilot.getState() : null;
    if (state && state.mode) {
      var map = { 'cockpit': 'first', 'chase': 'third', 'orbit': 'orbit', 'free': 'first' };
      var newMode = map[state.mode] || 'first';
      if (newMode !== _mode) setMode(newMode);
    }
  }

  /* ═══ TOUCH / MOBILE GESTURES ═══ */
  function setupGestures() {
    if (!isMobile()) return;
    var canvas = _ren && _ren.domElement;
    if (!canvas) return;

    // tap on avatar to cycle mode (when not dragging)
    canvas.addEventListener('touchstart', function(e) {
      if (e.touches.length === 1) {
        _touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        _touchStartTime = Date.now();
      }
    }, { passive: true });

    canvas.addEventListener('touchend', function(e) {
      if (!_touchStart) return;
      var dx = e.changedTouches[0].clientX - _touchStart.x;
      var dy = e.changedTouches[0].clientY - _touchStart.y;
      var dt = Date.now() - _touchStartTime;
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 300) {
        // tap — could be on avatar or empty space
        // check if tap is on avatar in screen space
        if (_mode === 'orbit') {
          // tap to recenter orbit on point
          _orbit.yaw += dx * 0.001;
        }
      }
      _touchStart = null;
    }, { passive: true });
  }

  /* ═══ PEER RENDERER ═══ */
  function createPeerAvatar(THREE, name) {
    if (root.Dreamfield1Ship && root.Dreamfield1Ship.createPeerShip) {
      return root.Dreamfield1Ship.createPeerShip(THREE, name, { accent: 0x00d4ff });
    }
    var g = new THREE.Group();
    var hull = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 10), new THREE.MeshStandardMaterial({ color: 0x1a1a2e, metalness: .7 }));
    g.add(hull);
    var visor = new THREE.Mesh(new THREE.SphereGeometry(.18, 8, 8, 0, Math.PI * 2, 0, Math.PI / 2.5), new THREE.MeshPhysicalMaterial({ color: 0x88ddff, transparent: true, opacity: .3 }));
    visor.position.set(0, .02, .06); g.add(visor);
    return g;
  }

  /* ═══ INIT ═══ */
  var _opts = {};
  function onReady() {
    mountUI();
    setupGestures();
    if (_opts.onReady) _opts.onReady({ avatar: _avatar, seat: _seat, augmentations: _augs, launch: launchSequence, setMode: setMode, toggleMode: toggleMode });
  }

  function mount(opts) {
    _opts = opts || {};
    _scene = opts.scene; _cam = opts.camera; _T = opts.THREE; _ren = opts.renderer;
    if (!_scene || !_cam || !_T) return null;
    _smoothPos = new _T.Vector3(); _smoothQuat = new _T.Quaternion();

    // keyboard
    addEventListener('keydown', function (e) {
      if (e.key.toLowerCase() === 'v' && !e.repeat) toggleMode();
      if (_mode === 'orbit') {
        if (e.key === 'q' || e.key === 'Q') { _orbit.dist = Math.max(1.2, _orbit.dist - 0.2); updateCameraUI(); }
        if (e.key === 'e' || e.key === 'E') { _orbit.dist = Math.min(6, _orbit.dist + 0.2); updateCameraUI(); }
      }
    });

    // orbit mouse
    addEventListener('mousedown', function (e) { if (e.button === 2 && _mode === 'orbit') { _mouseDown = true; _mx = e.clientX; _my = e.clientY; e.preventDefault(); } });
    addEventListener('mousemove', function (e) {
      if (!_mouseDown || _mode !== 'orbit') return;
      var dx = (e.clientX - _mx) * 0.005, dy = (e.clientY - _my) * 0.005;
      _orbit.yaw -= dx; _orbit.pitch = Math.max(-.3, Math.min(.8, _orbit.pitch + dy));
      _mx = e.clientX; _my = e.clientY;
    });
    addEventListener('mouseup', function () { _mouseDown = false; });
    addEventListener('contextmenu', function (e) { if (_mode === 'orbit') e.preventDefault(); });

    loadAvatar();

    // sync with pilot periodically
    setInterval(function() {
      if (window.__pilot && !_pilotSynced) syncFromPilot();
    }, 500);

    return {
      tick: tick,
      launch: launchSequence,
      setMode: setMode,
      toggleMode: toggleMode,
      getMode: function () { return _mode; },
      getAvatar: function () { return _avatar; },
      getSeat: function () { return _seat; },
      getAugmentations: function () { return _augs; },
      uiShow: function() { if (_ui) { _ui.style.display = 'block'; _uiVisible = true; } },
      uiHide: function() { if (_ui) { _ui.style.display = 'none'; _uiVisible = false; } }
    };
  }

  root.Dreamfield1Avatar = {
    mount: mount,
    createPeerAvatar: createPeerAvatar,
    builders: AUG_BUILDERS
  };
})(typeof window !== 'undefined' ? window : globalThis);
