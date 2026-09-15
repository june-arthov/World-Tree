/* xela-ship.js — the XELA ship's station wiring (⟨ 🧭 STATION ⟩).
 * Discovers the loaded ship's named parts and exposes semantic function lanes:
 * lights (emotions/sensors), screens (webcams/shared), eyes (cameras), collision,
 * boosters (thrust/warp), polywog (ship computer), portal (spawns), seats (crew).
 *
 *   XelaShip.mount({ root, THREE })  →  window.__xela
 *   __xela.lights.mood('alert', 0xff2200, 2.0)
 *   __xela.boosters.thrust(0.8)
 *   __xela.screens.bind('LARG_MAIN_SCREEN', textureOrVideo)
 *   __xela.collision.toggle(true)
 *   __xela.eyes.bind('left_inner_eye_ball', camera)
 *   __xela.update()   // call per frame
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    root.XelaShip = { mount: function () { return null; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.XelaShip;
    return;
  }
  var T = root.THREE;
  var _root = null, _parts = {}, _mood = null, _thrust = 0, _plasma = null, _last = 0;

  function find(o, re, out) { out = out || []; if (re.test(o.name || '')) out.push(o); (o.children || []).forEach(function (c) { find(c, re, out); }); return out; }
  function first(o, re) { var a = find(o, re); return a[0] || null; }

  function discover(rootObj) {
    _parts = {
      lights: find(rootObj, /light|strip|disk|eye_ball|turtle/i),
      screens: find(rootObj, /screen|SCREEN|podium_screen|LARG_MAIN_SCREEN|booth_.*screen|RIGHT_gate_SCREEN/i),
      eyes: find(rootObj, /eye/i),
      collision: first(rootObj, /^COLLISION$/),
      boosters: find(rootObj, /under_boosters/i),
      control: find(rootObj, /ship_control_ball|podium/i),
      polywog: first(rootObj, /polywog_ships_computer_dreamball/i),
      portal: first(rootObj, /RIGHT_gate_SCREEN_plate_sm|portal/i),
      seats: find(rootObj, /seats|booths_display_fishtanks/i),
      glass: find(rootObj, /front_glass|GLASS/i)
    };
    return _parts;
  }

  function eachMat(obj, fn) {
    if (!obj) return;
    if (obj.material) { var ms = Array.isArray(obj.material) ? obj.material : [obj.material]; ms.forEach(fn); }
    if (obj.traverse) obj.traverse(function (o) { if (o !== obj && o.material) { var ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(fn); } });
  }
  function setEmissive(obj, color, intensity) {
    eachMat(obj, function (m) {
      if (m.emissive) m.emissive.set(color);
      if ('emissiveIntensity' in m) m.emissiveIntensity = intensity;
      m.needsUpdate = true;
    });
  }

  function lightsMood(name, color, intensity) {
    _mood = { name: name, color: color, intensity: intensity || 1, t: 0 };
    _parts.lights.forEach(function (o) { setEmissive(o, color, intensity || 1); });
    return _mood;
  }

  function spawnPlasma() {
    if (!T || _plasma || !_root) return;
    var geo = new T.BufferGeometry(), n = 240, arr = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) { arr[i * 3] = (Math.random() - 0.5) * 1.6; arr[i * 3 + 1] = -1.9 + Math.random() * 0.4; arr[i * 3 + 2] = 1.5 + Math.random() * 1.2; }
    geo.setAttribute('position', new T.BufferAttribute(arr, 3));
    _plasma = new T.Points(geo, new T.PointsMaterial({ color: 0x00aaff, size: 0.045, transparent: true, opacity: 0.0, depthWrite: false, blending: T.AdditiveBlending }));
    _plasma.frustumCulled = false;
    _root.add(_plasma);
  }
  function boostersThrust(level) {
    _thrust = Math.max(0, Math.min(1, +level || 0));
    var col = _thrust > 0.5 ? 0xff6b00 : 0x00aaff;
    _parts.boosters.forEach(function (o) { setEmissive(o, col, 0.4 + _thrust * 2.4); });
    if (_thrust > 0.05) spawnPlasma();
    return _thrust;
  }

  function screensBind(name, source) {
    var target = first(_root, new RegExp(name, 'i'));
    if (!target || !target.isMesh || !target.material) return false;
    if (source === 'webcam') return attachWebcam(target);
    if (source && source.isTexture) { target.material.map = source; target.material.needsUpdate = true; return true; }
    return false;
  }
  function attachWebcam(mesh) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
    var video = document.createElement('video'); video.autoplay = true; video.muted = true; video.playsInline = true;
    navigator.mediaDevices.getUserMedia({ video: true }).then(function (stream) {
      video.srcObject = stream;
      var tex = new T.VideoTexture(video);
      mesh.material.map = tex; mesh.material.needsUpdate = true;
    }).catch(function () {});
    return true;
  }

  function collisionToggle(on) { if (_parts.collision) _parts.collision.visible = !!on; }

  function eyesBind(name, camera) {
    var eye = first(_root, new RegExp(name, 'i'));
    if (!eye || !camera) return false;
    eye.add(camera);
    camera.position.set(0, 0, 0.06);
    return true;
  }

  // ── Interaction: click ship parts to trigger station functions ──
  var _dom = null, _camera = null, _raycaster = null, _mouse = null;
  function bindInteractions(domElement, camera){
    if(!T || !domElement || !camera) return false;
    _dom = domElement; _camera = camera;
    _raycaster = new T.Raycaster(); _mouse = new T.Vector2();
    _dom.addEventListener('pointerdown', onPointerDown);
    return true;
  }
  function onPointerDown(e){
    if(!_root || !_camera || !_raycaster) return;
    var rect = _dom.getBoundingClientRect();
    _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_mouse, _camera);
    var hits = _raycaster.intersectObjects(_root.children, true);
    for(var i=0;i<hits.length;i++){
      var name = xelaName(hits[i].object);
      if(name){ interact(name, hits[i].object, e); return; }
    }
  }
  function xelaName(obj){
    while(obj){
      var n = obj.name || '';
      if(/ship_control_ball|under_boosters|left_inner_eye_ball|cenjtral_disk|top_grid_turtle_light|polywog|LARG_MAIN_SCREEN|podium_screen|booth_.*screen|RIGHT_gate_SCREEN|front_glass|seats|booths_display_fishtanks/i.test(n)) return n;
      obj = obj.parent;
    }
    return null;
  }
  var _moodCycle = ['calm','alert','warp','dream'];
  var _moodIdx = 0;
  var _moodColors = { calm:0x00ffff, alert:0xff2200, warp:0xb400ff, dream:0xff2d78 };
  function flash(text){ try{ if(root.HUDL && HUDL.toast) HUDL.toast(text, '#00ffff'); else if(root.toast) root.toast(text); }catch(e){} }
  function interact(name, mesh, e){
    if(/ship_control_ball/i.test(name)){
      _moodIdx = (_moodIdx + 1) % _moodCycle.length;
      var m = _moodCycle[_moodIdx];
      lightsMood(m, _moodColors[m], 1.6);
      flash('◈ ' + m.toUpperCase());
    } else if(/under_boosters/i.test(name)){
      boostersThrust(_thrust > 0.1 ? 0 : 0.7);
      flash('◈ THRUST ' + (_thrust > 0.1 ? 'ON' : 'OFF'));
    } else if(/left_inner_eye_ball|cenjtral_disk|top_grid_turtle_light/i.test(name)){
      lightsMood('pulse', 0xffffff, 2.4);
      flash('◈ LIGHT PULSE');
    } else if(/LARG_MAIN_SCREEN|podium_screen|booth_.*screen|RIGHT_gate_SCREEN/i.test(name)){
      screensBind(name, 'webcam');
      flash('◈ SCREEN → WEBCAM');
    }
  }

  function update() {
    var now = performance.now();
    var dt = _last ? Math.min(0.05, (now - _last) / 1000) : 0.016;
    _last = now;
    if (_mood) {
      _mood.t += dt;
      var wave = 0.5 + 0.5 * Math.sin(_mood.t * 2.4);
      var inten = _mood.intensity * (0.65 + 0.35 * wave);
      _parts.lights.forEach(function (o) { eachMat(o, function (m) { if ('emissiveIntensity' in m) m.emissiveIntensity = inten; }); });
    }
    if (_plasma) {
      var arr = _plasma.geometry.attributes.position.array;
      for (var i = 0; i < arr.length; i += 3) { arr[i + 2] += dt * (0.4 + _thrust * 2.2); if (arr[i + 2] > 7) arr[i + 2] = 1.5; }
      _plasma.geometry.attributes.position.needsUpdate = true;
      _plasma.material.opacity = Math.min(0.85, _thrust * 0.9);
    }
  }

  function mount(opts) {
    opts = opts || {};
    _root = opts.root || (root.__forge && root.__forge.editRoot);
    if (!_root) { console.warn('[XelaShip] no root'); return null; }
    T = opts.THREE || root.THREE;
    discover(_root);
    root.__xela = api;
    console.log('[XelaShip] mounted — ' + Object.keys(_parts).map(function (k) { var v = _parts[k]; return k + ':' + (v ? (v.length || 1) : 0); }).join(' · '));
    return api;
  }

  var api = {
    mount: mount,
    parts: function () { return _parts; },
    lights: { mood: lightsMood },
    boosters: { thrust: boostersThrust },
    screens: { bind: screensBind, webcam: function (name) { return screensBind(name, 'webcam'); } },
    collision: { toggle: collisionToggle },
    eyes: { bind: eyesBind },
    interactions: { bind: bindInteractions },
    update: update
  };
  root.XelaShip = api;
})(typeof window !== 'undefined' ? window : this);
