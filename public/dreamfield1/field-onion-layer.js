/* field-onion-layer.js — onion-planet cockpit systems ported for Dreamfield + /field/
 * Mount with: FieldOnionLayer.mount({ scene, camera, renderer, R, getPlayer, getSunDir, onCamOverride })
 */
(function (root) {
  'use strict';
  var T = root.THREE;
  if (!T) { console.warn('[FieldOnionLayer] THREE not found'); return; }

  var _cfg = null;
  var _scene, _camera, _renderer, _R, _getPlayer, _getSunDir, _onCamOverride;
  var _shellGroup, _shells = [], _marker, _markerGlow;
  var _satGroups = [], _routeLine = null;
  var _bursts = [];
  var _audioCtx = null, _crAudio = null, _crAnalyser = null, _crConnected = false;
  var _crPlaying = false, _crActive = 0, _crFake = 0;
  var _camMode = 0, _autoSpin = false;   // camera panel: orbit/auto-spin OFF by default — stillness wins, spin is opt-in
  var _camDist = 180, _camYaw = 0.6, _camPitch = 0.35, _lastYaw = 0.6, _camSpeed = 0;
  var _tgtDist = 180, _tgtYaw = 0.6, _tgtPitch = 0.35;
  var _markerAngle = 0;
  var _satT = 0, _fpsT = 0, _fpsN = 0;
  var _lop = {}, _lvis = {}, _master = 1;
  var _prefix = 'df-onion';
  var _useFieldShells = false, _fieldShells = null;

  var BASE_R = 12; // onion-planet reference radius

  // Shell / atmospheric layers (reference radii at BASE_R)
  var LAYER_DEFS = [
    { name:'D LAYER',     br:1.8,  color:0xff2200, note:'C3', freq:130.81,  schu:7.83,  deep:false },
    { name:'E LAYER',     br:3.5,  color:0xff7700, note:'G3', freq:196.00,  schu:14.1,  deep:false },
    { name:'F1 LAYER',    br:6.0,  color:0xffe600, note:'C4', freq:261.63,  schu:20.3,  deep:false },
    { name:'F2 LAYER',    br:9.5,  color:0x39ff14, note:'G4', freq:392.00,  schu:26.4,  deep:false },
    { name:'PLASMASPHERE',br:14.5, color:0x00ffff, note:'C5', freq:523.25,  schu:32.5,  deep:false },
    { name:'MAGNETOSPHERE',br:21.0,color:0xb400ff, note:'G5', freq:783.99,  schu:45.0,  deep:false },
    { name:'VAN ALLEN',   br:30.0, color:0x8844ff, note:'C6', freq:1046.5,  schu:52,    deep:true },
    { name:'MAGNETOPAUSE',br:42.0, color:0x4488ff, note:'G6', freq:1568.0,  schu:60,    deep:true },
    { name:'SOLAR WIND',  br:58.0, color:0x00aaff, note:'C7', freq:2093.0,  schu:70,    deep:true },
    { name:'CISLUNAR',    br:80.0, color:0xaaffff, note:'G7', freq:3136.0,  schu:84,    deep:true },
    { name:'LUNAR ORBIT', br:104.0,color:0xffffff, note:'C8', freq:4186.0,  schu:100,   deep:true }
  ];
  var LAYERS = [];
  var _current = 2;

  // Satellite groups
  var SAT_GROUPS = [
    { id:'STATIONS',     label:'Stations', col:0xffd700, sz:0.55, max:20,  on:true },
    { id:'STARLINK',     label:'Starlink', col:0xaa44ff, sz:0.24, max:160, on:true },
    { id:'GPS-OPS',      label:'GPS',      col:0x00e5ff, sz:0.5,  max:32,  on:true },
    { id:'WEATHER',      label:'Weather',  col:0x4488ff, sz:0.42, max:50,  on:false },
    { id:'IRIDIUM-NEXT', label:'Iridium',  col:0xff8800, sz:0.36, max:66,  on:false }
  ];
  var HAS_SAT = (typeof root.satellite !== 'undefined');
  var SAT_BASE = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=';

  var STATIONS = [
    { label:'TRK-1 · COMA RADIO',        freq:'91.2',  audio:'https://cdn1.suno.ai/77fab3d2-d62b-4674-9c7b-7bcf7f76a772.mp3' },
    { label:'TRK-2 · NORTH STAR COMPASS',freq:'104.7', audio:'https://cdn1.suno.ai/878b521d-24cd-4aea-88fe-4b8e29eb5306.mp3' },
    { label:'CH · @VIRTUEINNOV8',        freq:'118.3', audio:null, url:'https://suno.com/@virtueinnov8' }
  ];
  var CAM_MODES = ['FREE','ORBIT','TOP-DOWN','CHASE','CINEMATIC'];
  var BLENDS = [['NORMAL',T.NormalBlending],['SCREEN',T.AdditiveBlending],['MULTIPLY',T.MultiplyBlending],['SUBTRACT',T.SubtractiveBlending]];

  function $id(id){ return document.getElementById(id); }
  function hex(c){ return '#' + new T.Color(c).getHexString(); }
  // AudioContext may only start after a user gesture (Chrome autoplay policy) — creating it at mount
  // logs a warning and lands suspended. Defer creation until the first gesture; playNote no-ops until then.
  var _audioUnlocked = false;
  function ensureAudio(){ if(!_audioUnlocked) return; if(!_audioCtx){ try{ _audioCtx = new (root.AudioContext || root.webkitAudioContext)(); }catch(e){} } if(_audioCtx && _audioCtx.state === 'suspended'){ try{ _audioCtx.resume(); }catch(e){} } }
  (function(){ function unlock(){ _audioUnlocked = true; ensureAudio(); } ['pointerdown','keydown','touchstart'].forEach(function(ev){ try{ root.addEventListener(ev, unlock, { once:true, passive:true }); }catch(e){} }); })();
  function toast(msg,color){ try{ if(root.HUDL && HUDL.toast){ HUDL.toast(msg,color); } }catch(e){} }

  // ── UI helpers ──
  function makePanel(id, title, tech){
    var p = document.createElement('div');
    p.id = id; p.className = 'hudl-panel' + (tech ? ' onion-tech' : '');
    if(tech) p.dataset.hudlTech = '1';
    p.style.cssText = 'position:fixed;z-index:42;background:rgba(12,6,30,.34);backdrop-filter:blur(17px) saturate(1.6);-webkit-backdrop-filter:blur(17px) saturate(1.6);border:1px solid rgba(120,230,255,.32);border-radius:12px;box-shadow:0 6px 34px rgba(0,0,0,.42),0 0 20px rgba(0,255,255,.06),inset 0 1px 0 rgba(255,255,255,.09);padding:10px 12px;color:#f0f0ff;font-size:11px;min-width:120px;pointer-events:auto';
    if(title){
      var h = document.createElement('div'); h.textContent = title;
      h.style.cssText = 'font-family:Orbitron,sans-serif;font-size:.55rem;letter-spacing:.2em;color:#00ffff;text-transform:uppercase;text-shadow:0 0 6px rgba(0,255,255,.4);margin-bottom:7px;cursor:move';
      p.appendChild(h);
    }
    document.body.appendChild(p);
    return p;
  }

  function flash(text,color){
    var el = $id('df-onion-flash');
    if(!el){ el = document.createElement('div'); el.id='df-onion-flash'; el.style.cssText='position:fixed;top:30%;left:50%;transform:translate(-50%,-50%) scale(.9);z-index:90;font-size:1.4rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;text-shadow:0 0 16px currentColor;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;text-align:center;font-family:Orbitron,sans-serif'; document.body.appendChild(el); }
    el.textContent = text; el.style.color = hex(color); el.classList.add('show');
    clearTimeout(flash._t); flash._t = setTimeout(function(){ el.classList.remove('show'); }, 1400);
  }

  // ── Shells ──
  var _shellBaseOp = 1, _shellGrad = 0.4, _shellBlend = T.NormalBlending;
  function buildShells(){
    LAYERS = LAYER_DEFS.map(function(L){
      var r = _R + (L.br / BASE_R) * _R;
      var fillMat = new T.MeshBasicMaterial({ color:L.color, transparent:true, opacity:_current===LAYERS.length?0.07:0.016, side:T.BackSide, depthWrite:false, blending:_shellBlend });
      var wireMat = new T.MeshBasicMaterial({ color:L.color, transparent:true, opacity:_current===LAYERS.length?0.07:0.018, wireframe:true, depthWrite:false, blending:_shellBlend });
      var fill = new T.Mesh(new T.SphereGeometry(r, 36, 24), fillMat);
      var wire = new T.Mesh(new T.SphereGeometry(r, 22, 14), wireMat);
      fill.frustumCulled = wire.frustumCulled = false;
      _shellGroup.add(fill); _shellGroup.add(wire);
      return { name:L.name, r:r, color:L.color, note:L.note, freq:L.freq, schu:L.schu, deep:L.deep, fillMat:fillMat, wireMat:wireMat };
    });
  }
  function initLayersFromFieldShells(){
    var list = _fieldShells && _fieldShells.list ? _fieldShells.list() : [];
    LAYERS = list.map(function(s, i){
      var def = LAYER_DEFS[i] || {};
      return { name:s.name, r:s.radiusU, color:def.color || 0xffffff, note:s.note, freq:def.freq || 260, schu:def.schu || 7.83, deep:def.deep || false, fillMat:null, wireMat:null };
    });
  }
  function refreshShells(){
    if(_useFieldShells){
      if(!_fieldShells) return;
      var eff = _lvis.shells ? _lop.shells * _master : 0;
      _fieldShells.setVisible(eff > 0.02);
      _fieldShells.setOpacity(Math.max(0, Math.min(1, eff * _shellBaseOp)));
      return;
    }
    if(!LAYERS.length) return;
    var n1 = Math.max(1, LAYERS.length - 1);
    LAYERS.forEach(function(s,i){
      var nrm = i / n1;
      var g = _shellGrad >= 0 ? 1 - _shellGrad * nrm : 1 + _shellGrad * (1 - nrm); g = Math.max(0.04, g);
      var active = (i === _current);
      var fo = (active ? 0.16 : 0.055) * _shellBaseOp * g;
      var wo = (active ? 0.14 : 0.06) * _shellBaseOp * g;
      s.fillMat.opacity = fo; s.wireMat.opacity = wo; s._wo = wo;
      if(s.fillMat.blending !== _shellBlend){ s.fillMat.blending = _shellBlend; s.wireMat.blending = _shellBlend; s.fillMat.needsUpdate = true; s.wireMat.needsUpdate = true; }
    });
  }

  // ── Marker ──
  function buildMarker(){
    var c = LAYERS[_current] ? LAYERS[_current].color : 0xffe600;
    _marker = new T.Mesh(new T.OctahedronGeometry(_R * 0.055, 0), new T.MeshBasicMaterial({ color:c }));
    _markerGlow = new T.Mesh(new T.SphereGeometry(_R * 0.11, 16, 16), new T.MeshBasicMaterial({ color:c, transparent:true, opacity:0.25, depthWrite:false }));
    _marker.add(_markerGlow); _shellGroup.add(_marker);
    goTo(_current, true);
  }
  function easePinch(t){ t = Math.max(0, Math.min(1, t)); return t*t*t*(t*(t*6-15)+10); }
  var _jump = { from:0, to:0, t:1, dur:0.5 };
  function goTo(idx, instant){
    idx = Math.max(0, Math.min(LAYERS.length - 1, idx)); _current = idx;
    var L = LAYERS[idx];
    refreshShells();
    if(_marker){ _marker.material.color.set(L.color); _markerGlow.material.color.set(L.color); }
    var fromR = _marker ? _marker.position.length() : L.r;
    _jump.from = fromR; _jump.to = L.r; _jump.t = instant ? 1 : 0;
    playNote(L.freq); spawnBurst(shellPos(L.r), L.color, 22);
    updateHUD(); flash('◈ ' + L.name + ' — ' + L.note, L.color);
  }
  function shellPos(r){ return new T.Vector3(r * Math.cos(_markerAngle), 0, r * Math.sin(_markerAngle)); }
  function spawnBurst(pos,color,n){
    var g = new T.BufferGeometry();
    var p = new Float32Array(n * 3), v = [];
    for(var i=0;i<n;i++){
      p[i*3]=pos.x; p[i*3+1]=pos.y; p[i*3+2]=pos.z;
      v.push(new T.Vector3(T.MathUtils.randFloatSpread(1), T.MathUtils.randFloatSpread(1), T.MathUtils.randFloatSpread(1)).normalize().multiplyScalar(_R * (0.015 + Math.random() * 0.03)));
    }
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    var pts = new T.Points(g, new T.PointsMaterial({ color:color, size:_R*0.006, transparent:true, opacity:1, depthWrite:false, blending:T.AdditiveBlending }));
    _shellGroup.add(pts); _bursts.push({ pts:pts, v:v, life:1 });
  }
  function playNote(freq){
    ensureAudio(); if(!_audioCtx) return;
    [[freq,0.12,2.2],[freq*2,0.07,1.6]].forEach(function(a){
      var o = _audioCtx.createOscillator(), ga = _audioCtx.createGain();
      o.connect(ga); ga.connect(_audioCtx.destination); o.type = 'sine'; o.frequency.value = a[0];
      ga.gain.setValueAtTime(0, _audioCtx.currentTime); ga.gain.linearRampToValueAtTime(a[1], _audioCtx.currentTime + 0.08);
      ga.gain.exponentialRampToValueAtTime(0.001, _audioCtx.currentTime + a[2]); o.start(); o.stop(_audioCtx.currentTime + a[2]);
    });
  }

  // ── HUD panels ──
  var _hudEls = {};
  function buildHUD(){
    var p = makePanel('df-onion-shell', '◈ Current Shell', true);
    p.style.top = '120px'; p.style.left = '16px'; p.style.width = '180px';
    p.innerHTML += '<div id="df-zone" style="font-size:1.1rem;font-weight:700;letter-spacing:.06em;text-shadow:0 0 8px currentColor">F1 LAYER</div>'
                 + '<div id="df-note" style="font-size:.7rem;color:#ffe600;margin-top:3px">C4 · 262 Hz</div>'
                 + '<div id="df-idx" style="font-size:.48rem;color:#6666aa;margin-top:7px;letter-spacing:.2em">SHELL 03 / 11</div>';
    _hudEls = { zone:$id('df-zone'), note:$id('df-note'), idx:$id('df-idx') };
  }
  function updateHUD(){
    var L = LAYERS[_current]; if(!L) return;
    _hudEls.zone.textContent = L.name; _hudEls.zone.style.color = hex(L.color);
    _hudEls.note.textContent = L.note + ' · ' + Math.round(L.freq) + ' Hz';
    _hudEls.idx.textContent = 'SHELL ' + String(_current+1).padStart(2,'0') + ' / ' + LAYERS.length;
  }

  // ── Radar ──
  function buildRadar(){
    var p = makePanel('df-onion-radar', '◎ Shell Radar', true);
    p.style.top = '230px'; p.style.left = '16px';
    var c = document.createElement('canvas'); c.id = 'df-radar-c'; c.width = 120; c.height = 120; c.style.display = 'block'; c.style.borderRadius = '50%';
    p.appendChild(c);
  }
  function drawRadar(){
    var c = $id('df-radar-c'); if(!c) return;
    var ctx = c.getContext('2d'), W = c.width, H = c.height, cx = W/2, cy = H/2;
    ctx.clearRect(0, 0, W, H);
    var maxR = LAYERS[LAYERS.length-1].r, scl = (W/2 - 6) / maxR;
    ctx.strokeStyle = 'rgba(0,255,255,0.12)'; ctx.beginPath(); ctx.arc(cx, cy, W/2 - 3, 0, Math.PI*2); ctx.stroke();
    LAYERS.forEach(function(L,i){ ctx.beginPath(); ctx.arc(cx, cy, L.r * scl, 0, Math.PI*2); ctx.strokeStyle = hex(L.color) + (i===_current ? '' : '44'); ctx.lineWidth = i===_current ? 1.6 : 0.6; ctx.stroke(); });
    ctx.fillStyle = '#2a6cff'; ctx.beginPath(); ctx.arc(cx, cy, _R * scl, 0, Math.PI*2); ctx.fill();
    var mp = _marker ? _marker.position : new T.Vector3();
    var br = Math.hypot(mp.x, mp.z) * scl, ba = Math.atan2(mp.z, mp.x);
    var bx = cx + Math.cos(ba) * br, by = cy + Math.sin(ba) * br;
    var col = LAYERS[_current].color;
    ctx.fillStyle = hex(col); ctx.shadowBlur = 8; ctx.shadowColor = hex(col); ctx.beginPath(); ctx.arc(bx, by, 3, 0, Math.PI*2); ctx.fill(); ctx.shadowBlur = 0;
  }

  // ── Telemetry ──
  var _wEls = {};
  function buildTelemetry(){
    var p = makePanel('df-onion-tele', '◉ Live Telemetry', true);
    p.style.bottom = '16px'; p.style.right = '16px'; p.style.width = '196px';
    var bars = [
      {id:'alt', label:'ALTITUDE', color:'#00ffff'},
      {id:'schu',label:'SCHUMANN', color:'#b400ff'},
      {id:'freq',label:'RESONANCE',color:'#ffe600'},
      {id:'spd', label:'CAM VELOCITY',color:'#39ff14'},
      {id:'dist',label:'RANGE',    color:'#ff9900'},
      {id:'shell',label:'SHELL',    color:'#ff44aa'}
    ];
    bars.forEach(function(b){
      var row = document.createElement('div'); row.style.marginBottom = '5px';
      row.innerHTML = '<div style="display:flex;justify-content:space-between;margin-bottom:2px;color:#88ccaa;font-size:.5rem;letter-spacing:.08em"><span>'+b.label+'</span><span id="df-wv-'+b.id+'">—</span></div>'
                    + '<div style="background:rgba(255,255,255,.06);border-radius:2px;height:5px;overflow:hidden"><div id="df-wf-'+b.id+'" style="height:100%;width:0%;border-radius:2px;background:'+b.color+';box-shadow:0 0 4px '+b.color+'"></div></div>';
      p.appendChild(row);
      _wEls[b.id] = { fill:$id('df-wf-'+b.id), val:$id('df-wv-'+b.id) };
    });
  }
  function setW(id, pct, txt){
    var e = _wEls[id]; if(!e) return;
    e.fill.style.width = Math.max(0, Math.min(100, pct)) + '%'; e.val.textContent = txt;
  }
  function updateTelemetry(dt){
    if(!_lvis.tele || _master < 0.05) return;
    var L = LAYERS[_current];
    var dist = _camera ? _camera.position.length() : _R * 2;
    setW('alt', (_current / (LAYERS.length-1)) * 100, L.name.split(' ')[0]);
    setW('schu', L.schu, L.schu.toFixed(1) + ' Hz');
    setW('freq', (L.freq / 4186) * 100, Math.round(L.freq) + ' Hz');
    setW('spd', Math.min(100, _camSpeed * 4000), (_camSpeed * 1000).toFixed(1));
    setW('dist', ((dist - _R) / (_R * 8)) * 100, dist.toFixed(0) + 'u');
    setW('shell', ((_current + 1) / LAYERS.length) * 100, (_current + 1) + '/' + LAYERS.length);
  }

  // ── Camera modes ──
  function buildCameraPanel(){
    var p = makePanel('df-onion-cam', '◇ Camera', true);
    p.style.bottom = '230px'; p.style.right = '16px'; p.style.width = '170px';
    var grid = document.createElement('div'); grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:8px';
    CAM_MODES.forEach(function(m,i){
      var b = document.createElement('button'); b.textContent = m; b.id = 'df-cm-' + i;
      b.style.cssText = 'background:rgba(0,255,255,.06);border:1px solid rgba(0,255,255,.28);color:#00ffff;border-radius:5px;font-family:inherit;cursor:pointer;font-size:.5rem;padding:6px 4px;letter-spacing:.1em';
      b.onclick = function(){ setCamMode(i); };
      grid.appendChild(b);
    });
    p.appendChild(grid);
    var tog = document.createElement('div'); tog.style.cssText = 'display:flex;align-items:center;gap:7px;font-size:.5rem;color:#6666aa;letter-spacing:.1em;cursor:pointer;margin-top:4px';
    tog.innerHTML = '<span id="df-spin-sw" class="df-sw" style="width:26px;height:14px;border-radius:8px;background:rgba(255,255,255,.1);position:relative;transition:background .2s"><span style="content:\'\';position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#556;transition:.2s" id="df-spin-knob"></span></span><span>AUTO-SPIN</span>';
    tog.onclick = function(){ _autoSpin = !_autoSpin; updateCamToggles(); };
    p.appendChild(tog);
    var home = document.createElement('button'); home.textContent = '◎ RESET VIEW'; home.style.cssText = 'width:100%;margin-top:7px;background:rgba(0,255,255,.06);border:1px solid rgba(0,255,255,.28);color:#00ffff;border-radius:5px;font-family:inherit;cursor:pointer;font-size:.5rem;padding:6px 4px;letter-spacing:.1em';
    home.onclick = resetCam;
    p.appendChild(home);
    updateCamToggles();
  }
  function updateCamToggles(){
    CAM_MODES.forEach(function(m,i){ var b=$id('df-cm-'+i); if(b){ var on=(i===_camMode); b.style.background = on ? 'rgba(0,255,255,.22)' : 'rgba(0,255,255,.06)'; b.style.borderColor = on ? '#00ffff' : 'rgba(0,255,255,.28)'; b.style.color = on ? '#fff' : '#00ffff'; b.style.textShadow = on ? '0 0 6px #00ffff' : 'none'; b.style.boxShadow = on ? '0 0 10px -3px #00ffff' : 'none'; } });
    var sw = $id('df-spin-sw'), knob = $id('df-spin-knob');
    if(sw){ sw.style.background = _autoSpin ? 'rgba(0,255,255,.4)' : 'rgba(255,255,255,.1)'; }
    if(knob){ knob.style.left = _autoSpin ? '14px' : '2px'; knob.style.background = _autoSpin ? '#00ffff' : '#556'; knob.style.boxShadow = _autoSpin ? '0 0 6px #00ffff' : 'none'; }
  }
  function setCamMode(i){
    _camMode = i; updateCamToggles();
    if(_camMode === 0){ if(_onCamOverride) _onCamOverride(false); return; }
    if(_camera){ _tgtDist = _camera.position.length(); _tgtYaw = Math.atan2(_camera.position.x, _camera.position.z); _tgtPitch = Math.asin(Math.max(-1, Math.min(1, _camera.position.y / Math.max(0.001, _camera.position.length())))); }
    if(_onCamOverride) _onCamOverride(true);
    flash('◇ CAM — ' + CAM_MODES[i], 0x00ffff);
  }
  // ── PUBLIC CAMERA API (added 2026-07-29) ────────────────────────────────────────────────────
  // This module owns the camera: every frame it lerps cam toward _tgtYaw/_tgtPitch/_tgtDist (12%/frame).
  // Anything that writes cam.position directly is therefore erased within a few frames — measured while
  // fixing master's "the earth has turned black" (an external frame-the-day-side call kept snapping back
  // from 3.2 R to 1.83 R). So the owner exposes its targets instead of other modules fighting it.
  //   __fieldCam.lookDir(x,y,z,dist)  aim the camera FROM a world direction (e.g. the subsolar vector)
  //   __fieldCam.look(yaw,pitch,dist) raw orbit params · .state() · .setAutoSpin(bool)
  // Inverse of this module's own model: yaw = atan2(x, z), pitch = asin(y / |p|).
  window.__fieldCam = {
    look: function (yaw, pitch, dist) {
      if (typeof yaw === 'number') _tgtYaw = yaw;
      if (typeof pitch === 'number') _tgtPitch = Math.max(-1.5, Math.min(1.5, pitch));
      if (typeof dist === 'number' && dist > 0) _tgtDist = dist;
      return this.state();
    },
    lookDir: function (x, y, z, dist) {
      var l = Math.hypot(x, y, z) || 1;
      return this.look(Math.atan2(x / l, z / l), Math.asin(Math.max(-1, Math.min(1, y / l))), dist);
    },
    state: function () { return { yaw: _tgtYaw, pitch: _tgtPitch, dist: _tgtDist, mode: _camMode, autoSpin: _autoSpin }; },
    // The current shell was readable only by scraping this module's own HUD text. A consumer that
    // parses another module's DOM breaks the moment that DOM is restyled, so it is exposed properly.
    // Returns null before mount() has built LAYERS — callers must handle that rather than assume.
    shell: function () {
      var L = LAYERS[_current];
      if (!L) return null;
      return { index: _current, count: LAYERS.length, name: L.name, r: L.r, color: L.color,
        note: L.note, freq: L.freq, schu: L.schu, deep: !!L.deep };
    },
    shells: function () {
      return LAYERS.map(function (L, i) {
        return { index: i, name: L.name, r: L.r, color: L.color, deep: !!L.deep };
      });
    },
    setAutoSpin: function (on) { _autoSpin = !!on; try { updateCamToggles(); } catch (e) {} return _autoSpin; },
    // Mode changes MUST report the camera override, exactly as the toggle buttons do (line 282-285):
    // index.html:329 only runs its own `cam.position.lerp(target.pos)` when __onionCamOverride is
    // false, so a mode set that skips the notification either fights the page for the camera or — in
    // FREE — leaves the override latched and NOTHING can fly. Measured 2026-07-29: the voyage to XELA
    // ran its whole transit (encounter messages and all) while the camera sat still at radius 240.
    setMode: function (m) {
      if (typeof m === 'number') {
        _camMode = m;
        try { updateCamToggles(); } catch (e) {}
        if (_onCamOverride) _onCamOverride(m !== 0);
      }
      return _camMode;
    }
  };

  function resetCam(){ _camMode = 0; if(_onCamOverride) _onCamOverride(false); _tgtDist = _R * 1.8; _tgtYaw = 0.6; _tgtPitch = 0.35; updateCamToggles(); flash('◎ VIEW RESET', 0x00ffff); }

  // ── Radio ──
  function buildRadio(){
    var p = makePanel('df-onion-radio', '◉ Coma Radio', true);
    p.style.bottom = '16px'; p.style.left = '16px'; p.style.width = '280px';
    p.innerHTML += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span id="df-cr-onair" class="off" style="width:9px;height:9px;border-radius:50%;background:#442;box-shadow:none;flex:none"></span><span id="df-cr-freq" style="font-size:.72rem;color:#ff6b00;font-weight:700;text-shadow:0 0 6px rgba(255,107,0,.5)">91.2 MHz</span><span id="df-cr-track" style="font-size:.5rem;color:#6666aa;margin-left:auto;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">COMA RADIO</span></div>'
                 + '<canvas id="df-cr-spec" width="256" height="38" style="display:block;width:100%;height:38px;background:rgba(0,0,0,.4);border-radius:4px;margin-bottom:7px"></canvas>'
                 + '<div id="df-cr-status" style="font-size:.44rem;color:#997755;letter-spacing:.1em;margin-bottom:7px;height:.7em;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">STANDBY · PIRATE BROADCAST NETWORK</div>'
                 + '<div style="display:flex;align-items:center;gap:7px"><button id="df-cr-play" style="background:rgba(255,107,0,.12);border:1px solid rgba(255,107,0,.4);color:#ff6b00;border-radius:5px;font-family:inherit;cursor:pointer;font-size:.7rem;width:26px;height:24px">▶</button><button id="df-cr-stop" style="background:rgba(255,107,0,.12);border:1px solid rgba(255,107,0,.4);color:#ff6b00;border-radius:5px;font-family:inherit;cursor:pointer;font-size:.7rem;width:26px;height:24px">■</button><input id="df-cr-vol" type="range" min="0" max="100" value="55" style="flex:1;height:3px;accent-color:#ff6b00"></div>'
                 + '<div id="df-cr-stations" style="display:flex;gap:4px;margin-top:8px"></div>'
                 + '<audio id="df-cr-audio" crossorigin="anonymous"></audio>';
    _crAudio = $id('df-cr-audio');
    $id('df-cr-play').onclick = function(){ _crPlaying ? crPause() : crPlay(); };
    $id('df-cr-stop').onclick = crStop;
    $id('df-cr-vol').oninput = function(){ if(_crAudio) _crAudio.volume = +$id('df-cr-vol').value / 100; };
    var box = $id('df-cr-stations');
    STATIONS.forEach(function(s,i){
      var b = document.createElement('button'); b.className = 'df-cr-st'; b.textContent = s.freq; b.title = s.label;
      b.style.cssText = 'flex:1;background:rgba(255,255,255,.04);border:1px solid rgba(255,107,0,.2);color:#997755;border-radius:4px;font-family:inherit;font-size:.42rem;padding:4px 2px;cursor:pointer;letter-spacing:.05em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      b.onclick = function(){ crSetStation(i); _crPlaying = false; crPlay(); };
      box.appendChild(b);
    });
    _crAudio.onended = function(){ crSetStation((_crActive + 1) % STATIONS.length); _crPlaying = false; crPlay(); };
    _crAudio.onwaiting = function(){ $id('df-cr-status').textContent = '⟳ TUNING SIGNAL…'; };
    // AUTOPLAY the default station. It will usually be refused on a cold load — that is the browser's
    // policy, not a fault — and crPlay() handles the refusal by arming the first gesture. So the radio
    // opens by itself the instant it is allowed to, and the user never has to find a play button.
    // Deferred a beat so the panel is in the DOM before status text is written to it.
    setTimeout(function(){ if(!_crPlaying) crPlay(); }, 400);
    _crAudio.onerror = function(){ $id('df-cr-status').textContent = '✗ SIGNAL LOST — try another station'; };
    crSetStation(0);
  }
  var SPEC_COLS = [[180,0,255],[255,0,100],[255,55,0],[255,155,0],[220,255,0],[0,255,120],[0,220,255],[120,180,255]];
  function specColor(i,n){
    var t = (i / n) * (SPEC_COLS.length - 1), lo = Math.floor(t), hi = Math.min(lo + 1, SPEC_COLS.length - 1), f = t - lo;
    var a = SPEC_COLS[lo], b = SPEC_COLS[hi];
    return 'rgb(' + Math.round(a[0] + (b[0]-a[0])*f) + ',' + Math.round(a[1] + (b[1]-a[1])*f) + ',' + Math.round(a[2] + (b[2]-a[2])*f) + ')';
  }
  function drawSpec(){
    var c = $id('df-cr-spec'); if(!c) return;
    var ctx = c.getContext('2d'), SW = c.width, SH = c.height, BARS = 48, bw = Math.floor(SW / BARS) - 1;
    ctx.clearRect(0, 0, SW, SH); var vals = new Float32Array(BARS);
    if(_crPlaying && _crAnalyser){ var d = new Uint8Array(_crAnalyser.frequencyBinCount); _crAnalyser.getByteFrequencyData(d); for(var i=0;i<BARS;i++) vals[i] = d[Math.floor(i * d.length / BARS)] / 255; }
    else if(_crPlaying){ _crFake += 0.06; var t = _crFake; for(var i=0;i<BARS;i++){ vals[i] = 0.18 + 0.4 * Math.abs(Math.sin(t*0.9 + i*0.42)) + 0.22 * Math.abs(Math.sin(t*1.7 + i*0.85)) + 0.1 * Math.abs(Math.sin(t*3.1 + i*1.4)); vals[i] = Math.min(1, vals[i] + Math.max(0, 1 - (i/BARS)*1.6) * 0.25); } }
    else { for(var i=0;i<BARS;i++){ ctx.fillStyle = specColor(i,BARS); ctx.globalAlpha = 0.08; ctx.fillRect(i*(bw+1), SH-2, bw, 2); } ctx.globalAlpha = 1; return; }
    for(var i=0;i<BARS;i++){ var h = Math.max(1, vals[i] * SH), col = specColor(i, BARS); var g = ctx.createLinearGradient(0, SH-h, 0, SH); g.addColorStop(0, col); g.addColorStop(1, col.replace('rgb','rgba').replace(')',',0.22)')); ctx.fillStyle = g; ctx.fillRect(i*(bw+1), SH-h, bw, h); }
  }
  function crSetStation(i){
    _crActive = i; var s = STATIONS[i];
    $id('df-cr-freq').textContent = s.freq + ' MHz';
    $id('df-cr-track').textContent = s.label;
    document.querySelectorAll('.df-cr-st').forEach(function(b,k){ b.classList.toggle('tuned', k===i); b.style.color = (k===i) ? '#ff6b00' : '#997755'; b.style.borderColor = (k===i) ? 'rgba(255,107,0,.6)' : 'rgba(255,107,0,.2)'; b.style.background = (k===i) ? 'rgba(255,107,0,.14)' : 'rgba(255,255,255,.04)'; b.style.textShadow = (k===i) ? '0 0 5px rgba(255,107,0,.5)' : 'none'; });
  }
  function crSetupAnalyser(){
    if(_crConnected || !_crAudio) return; ensureAudio(); if(!_audioCtx) return;
    try{ var src = _audioCtx.createMediaElementSource(_crAudio); _crAnalyser = _audioCtx.createAnalyser(); _crAnalyser.fftSize = 256; src.connect(_crAnalyser); _crAnalyser.connect(_audioCtx.destination); _crConnected = true; }catch(e){}
  }
  function crPlay(){
    var s = STATIONS[_crActive]; if(!s.audio){ if(s.url) root.open(s.url, '_blank'); flash('◉ ' + s.label + ' → BROWSER', 0xff6b00); return; }
    if(_crAudio.getAttribute('data-st') !== String(_crActive)){ _crAudio.pause(); _crAudio.src = s.audio; _crAudio.setAttribute('data-st', String(_crActive)); _crAudio.load(); }
    _crAudio.volume = +$id('df-cr-vol').value / 100;
    // TWO BUGS FIXED HERE, both of which had to go before autoplay could mean anything.
    // 1. _crPlaying was set TRUE synchronously, before play() resolved — so a refused play still lit
    //    the ON AIR lamp and said "BROADCASTING". The state now follows what actually happened.
    // 2. Every rejection was reported as "SIGNAL LOST — try another station". A browser autoplay block
    //    (NotAllowedError) is not a lost signal; it means the page has not been touched yet. Telling
    //    someone their station is broken when the browser merely wants a tap is the same class of lie
    //    as a canned reply dressed up as a live one.
    var pr = _crAudio.play();
    if (pr && pr.then) {
      pr.then(function () { crOnAir(s); }).catch(function (err) {
        _crPlaying = false;
        $id('df-cr-play').textContent = '▶';
        if (err && err.name === 'NotAllowedError') {
          $id('df-cr-status').textContent = '◉ TAP ANYWHERE TO OPEN THE SIGNAL';
          armGestureStart();                       // start the moment the page is legally allowed to
        } else {
          $id('df-cr-status').textContent = '✗ SIGNAL LOST — try another station';
        }
      });
    } else { crOnAir(s); }                          // ancient browsers return undefined from play()
  }
  // Only ever called once playback has genuinely started.
  function crOnAir(s){
    _crPlaying = true;
    $id('df-cr-status').textContent = '▶ BROADCASTING — SOVRIAN ALLIANCE';
    var oa = $id('df-cr-onair');
    if (oa) { oa.classList.remove('off'); oa.style.background = '#ff1744'; }
    $id('df-cr-play').textContent = '⏸';
    crSetupAnalyser(); flash('◉ COMA RADIO — ' + s.label, 0xff6b00);
  }

  // Autoplay policy: a page may not make sound until the user has interacted with it. So the radio
  // ARMS itself — one listener, removed after it fires, on the same three events the AudioContext
  // unlock already uses. The user never hunts for a play button; the signal opens on their first
  // touch of the page, whatever that touch was for.
  var _armed = false;
  function armGestureStart(){
    if (_armed) return; _armed = true;
    function go(){
      ['pointerdown','keydown','touchstart'].forEach(function(e){ root.removeEventListener(e, go, true); });
      _armed = false;
      if (!_crPlaying) crPlay();
    }
    ['pointerdown','keydown','touchstart'].forEach(function(e){ root.addEventListener(e, go, true); });
  }

  function crPause(){ if(_crAudio) _crAudio.pause(); _crPlaying = false; $id('df-cr-status').textContent = 'PAUSED · SOVRIAN SIGNAL'; $id('df-cr-onair').classList.add('off'); $id('df-cr-onair').style.background = '#442'; $id('df-cr-onair').style.boxShadow = 'none'; $id('df-cr-play').textContent = '▶'; }
  function crStop(){ if(_crAudio){ _crAudio.pause(); _crAudio.currentTime = 0; } _crPlaying = false; $id('df-cr-status').textContent = 'STANDBY · PIRATE BROADCAST NETWORK'; $id('df-cr-onair').classList.add('off'); $id('df-cr-onair').style.background = '#442'; $id('df-cr-onair').style.boxShadow = 'none'; $id('df-cr-play').textContent = '▶'; }

  // ── Satellites + trade routes ──
  function altToRadius(km){
    var i; if(km < 600) i = 2; else if(km < 2000) i = 3; else if(km < 25000) i = 4; else i = 5;
    return LAYERS[i] ? LAYERS[i].r : _R * 2;
  }
  function satXYZ(lat, lon, km, out){
    var r = altToRadius(km), phi = Math.PI/2 - lat;
    out[0] = r * Math.sin(phi) * Math.cos(lon);
    out[1] = r * Math.cos(phi);
    out[2] = r * Math.sin(phi) * Math.sin(lon);
  }
  function satStat(g){ if(g.ctEl) g.ctEl.textContent = g.proc ? '~' + (g._proc ? g._proc.base.length : 0) : (g.satrecs.length || (g.loading ? '…' : '')); }
  function satBuild(g, n){
    if(g.pts){ _shellGroup.remove(g.pts); g.pts.geometry.dispose(); g.pts.material.dispose(); }
    var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    g.pts = new T.Points(geo, new T.PointsMaterial({ size:g.sz * (_R/BASE_R), color:g.col, sizeAttenuation:true, transparent:true, opacity:0.9, depthWrite:false }));
    g.pts.renderOrder = 10; g.pts.visible = g.on; _shellGroup.add(g.pts);
  }
  function satProp(g){
    if(!g.pts || !HAS_SAT || !g.satrecs.length) return;
    var now = new Date(), arr = g.pts.geometry.attributes.position.array, xyz = [0,0,0], n = Math.min(g.satrecs.length, g.max), gmst = root.satellite.gstime(now);
    for(var i=0;i<n;i++){
      try{ var pv = root.satellite.propagate(g.satrecs[i], now); if(!pv.position){ arr[i*3]=arr[i*3+1]=arr[i*3+2]=0; continue; }
        var gd = root.satellite.eciToGeodetic(pv.position, gmst); satXYZ(gd.latitude, gd.longitude, gd.height, xyz);
        arr[i*3]=xyz[0]; arr[i*3+1]=xyz[1]; arr[i*3+2]=xyz[2];
      }catch(e){ arr[i*3]=arr[i*3+1]=arr[i*3+2]=0; }
    }
    g.pts.geometry.attributes.position.needsUpdate = true;
  }
  function satProc(g){
    g.proc = true;
    var n = g.id === 'STARLINK' ? 120 : g.id === 'GPS-OPS' ? 24 : 18;
    satBuild(g, n);
    var km = g.id === 'GPS-OPS' ? 20000 : g.id === 'STATIONS' ? 420 : g.id === 'IRIDIUM-NEXT' ? 780 : 550, rr = altToRadius(km), inc = 0.35 + Math.random() * 0.9;
    g._proc = { r:rr, base:[] }; for(var i=0;i<n;i++) g._proc.base.push([Math.random() * 6.28, (Math.random() - 0.5) * inc]);
    satProcUpd(g); g.loaded = true; satStat(g);
  }
  function satProcUpd(g){
    if(!g._proc || !g.pts) return;
    var arr = g.pts.geometry.attributes.position.array, r = g._proc.r;
    g._proc.base.forEach(function(bp, i){
      var a = bp[0] + g.ang, b = bp[1];
      arr[i*3] = r * Math.cos(b) * Math.cos(a); arr[i*3+1] = r * Math.sin(b); arr[i*3+2] = r * Math.cos(b) * Math.sin(a);
    });
    g.pts.geometry.attributes.position.needsUpdate = true;
  }
  // celestrak blocks direct browser fetches (403) and forbids hammering. Drink from OUR 2h cache
  // (/api/dreamfield/orbits, serves raw TLE) for the two whitelisted groups; the rest render as a
  // procedural placeholder constellation so the layer is never empty and never touches celestrak.
  var SAT_PROXY = { 'STATIONS':'stations', 'GPS-OPS':'gnss' };
  function satFetch(g){
    if(g.loading || g.loaded) return;
    if(!HAS_SAT){ satProc(g); return; }
    var pg = SAT_PROXY[g.id];
    if(!pg){ g.loaded = true; satProc(g); buildRoutes(); return; }   // uncached group → procedural, never celestrak
    g.loading = true; satStat(g);
    fetch('/api/dreamfield/orbits?group=' + pg).then(function(r){ return r.json(); }).then(function(d){
      var lines = String((d && d.tle) || '').split(/\r?\n/), now = new Date(), c = 0;
      for(var i=0;i<lines.length-1 && c < g.max;i++){
        var l1 = lines[i].trim(), l2 = (lines[i+1]||'').trim();
        if(l1.charAt(0) !== '1' || l2.charAt(0) !== '2') continue;   // scan for a line-1/line-2 TLE pair (name lines skipped)
        try{ var sr = root.satellite.twoline2satrec(l1, l2); if(root.satellite.propagate(sr, now).position){ g.satrecs.push(sr); c++; } }catch(e){}
        i++;
      }
      if(!g.satrecs.length) throw 0;
      g.loaded = true; g.loading = false; satBuild(g, Math.min(g.satrecs.length, g.max)); satProp(g); satStat(g); buildRoutes();
    }).catch(function(){ g.loading = false; satProc(g); buildRoutes(); });
  }
  function buildRoutes(){
    try{
      var pts = [];
      _satGroups.forEach(function(g){ if(!g.pts || !g.on) return; var a = g.pts.geometry.attributes.position.array; for(var i=0;i<a.length;i+=3){ var x=a[i],y=a[i+1],z=a[i+2]; if(x||y||z) pts.push([x,y,z]); } });
      if(pts.length > 150){ var step = Math.ceil(pts.length / 150), s = []; for(var i=0;i<pts.length;i+=step) s.push(pts[i]); pts = s; }
      var segs = [], D2 = (_R*0.64)*(_R*0.64), MAX = 420;
      for(var i=0;i<pts.length && segs.length < MAX*6;i++){ var lk = 0; for(var j=i+1;j<pts.length && lk<3;j++){ var dx=pts[i][0]-pts[j][0], dy=pts[i][1]-pts[j][1], dz=pts[i][2]-pts[j][2]; if(dx*dx+dy*dy+dz*dz < D2){ segs.push(pts[i][0],pts[i][1],pts[i][2],pts[j][0],pts[j][1],pts[j][2]); lk++; } } }
      if(_routeLine){ _shellGroup.remove(_routeLine); _routeLine.geometry.dispose(); _routeLine.material.dispose(); _routeLine = null; }
      if(segs.length){ var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(segs), 3)); _routeLine = new T.LineSegments(geo, new T.LineBasicMaterial({ color:0x00ffcc, transparent:true, opacity:0.16, depthWrite:false })); _routeLine.frustumCulled = false; _shellGroup.add(_routeLine); }
      applyLayers();
    }catch(e){}
  }
  function buildSatAtlas(){
    var p = makePanel('df-onion-satlas', '◉ Satellite Atlas', true);
    p.style.top = '66px'; p.style.left = '230px'; p.style.width = '186px';
    var list = document.createElement('div'); p.appendChild(list);
    _satGroups.forEach(function(g){
      var row = document.createElement('div'); row.className = g.on ? '' : 'off';
      row.style.cssText = 'display:flex;align-items:center;gap:7px;font-size:.52rem;color:#cde;letter-spacing:.04em;padding:3px 4px;border-radius:4px;cursor:pointer;transition:background .15s';
      row.innerHTML = '<span class="df-sat-dot" style="width:9px;height:9px;border-radius:50%;flex:none;box-shadow:0 0 6px currentColor;background:' + hex(g.col) + ';color:' + hex(g.col) + '"></span><span style="flex:1;white-space:nowrap">' + g.label + '</span><span class="df-sat-ct" style="font-size:.46rem;color:#7899aa;flex:none">·</span>';
      g.ctEl = row.querySelector('.df-sat-ct');
      row.onmouseenter = function(){ row.style.background = 'rgba(255,255,255,.05)'; };
      row.onmouseleave = function(){ row.style.background = 'transparent'; };
      row.onclick = function(){ g.on = !g.on; row.classList.toggle('off', !g.on); row.style.opacity = g.on ? '1' : '0.4'; if(g.on && !g.loaded) satFetch(g); if(g.pts) g.pts.visible = g.on; buildRoutes(); applyLayers(); };
      list.appendChild(row); satStat(g);
    });
  }

  // ── Layers panel ──
  var LSTACK = [];
  function buildLayersPanel(){
    var p = makePanel('df-onion-layers', '▤ Onion Layers', true);
    p.style.top = '66px'; p.style.right = '16px'; p.style.width = '186px';
    var head = document.createElement('div'); head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;cursor:pointer;font-family:Orbitron,sans-serif;font-size:.55rem;letter-spacing:.2em;color:#00ffff;text-transform:uppercase;text-shadow:0 0 6px rgba(0,255,255,.4)'; head.innerHTML = '<span>▤ Layers</span><span id="df-ol-caret">▾</span>';
    p.appendChild(head);
    var shellCtl = document.createElement('div'); shellCtl.style.cssText = 'margin-top:8px;padding-top:7px;border-top:1px solid rgba(120,230,255,.14)';
    shellCtl.innerHTML = '<div style="font-size:.46rem;letter-spacing:.2em;color:#00ffff;text-transform:uppercase;margin-bottom:5px">◐ Shell Blend Mode</div>'
                       + '<div id="df-ol-blends" style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:5px"></div>'
                       + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:.44rem;letter-spacing:.1em;color:#6666aa;margin-top:4px"><span>OPACITY</span><input id="df-ol-op" type="range" min="0" max="100" value="100" style="width:98px;accent-color:#00ffff"></div>'
                       + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:.44rem;letter-spacing:.1em;color:#6666aa;margin-top:4px"><span>GRADIENT</span><input id="df-ol-grad" type="range" min="-100" max="100" value="40" style="width:98px;accent-color:#00ffff"></div>';
    p.appendChild(shellCtl);
    if(_useFieldShells){
      // field-shells.js owns the shell material; blend mode + gradient do not apply
      var blends = $id('df-ol-blends');
      if(blends){ blends.style.display = 'none'; if(blends.previousElementSibling) blends.previousElementSibling.style.display = 'none'; }
      var gradInput = $id('df-ol-grad');
      if(gradInput && gradInput.parentNode) gradInput.parentNode.style.display = 'none';
    }
    var list = document.createElement('div'); list.id = 'df-ol-list'; list.style.cssText = 'margin-top:8px;display:flex;flex-direction:column;gap:2px'; p.appendChild(list);

    BLENDS.forEach(function(b, i){
      var btn = document.createElement('button'); btn.textContent = b[0]; btn.id = 'df-bl-' + i;
      btn.style.cssText = 'background:rgba(0,255,255,.06);border:1px solid rgba(0,255,255,.24);color:#00ffff;border-radius:4px;font-family:inherit;font-size:.46rem;padding:4px 2px;cursor:pointer;letter-spacing:.08em';
      btn.onclick = function(){ _shellBlend = b[1]; document.querySelectorAll('[id^=df-bl-]').forEach(function(x,k){ var on=(k===i); x.style.background = on ? 'rgba(0,255,255,.24)' : 'rgba(0,255,255,.06)'; x.style.borderColor = on ? '#00ffff' : 'rgba(0,255,255,.24)'; x.style.color = on ? '#fff' : '#00ffff'; x.style.textShadow = on ? '0 0 5px #00ffff' : 'none'; }); refreshShells(); flash('◐ SHELLS — ' + b[0], LAYERS[_current].color); };
      document.getElementById('df-ol-blends').appendChild(btn);
    });
    document.getElementById('df-ol-op').oninput = function(){ _shellBaseOp = +this.value / 100; refreshShells(); };
    document.getElementById('df-ol-grad').oninput = function(){ _shellGrad = +this.value / 100; refreshShells(); };
    head.onclick = function(){ var collapsed = p.classList.toggle('df-collapsed'); list.style.display = collapsed ? 'none' : ''; shellCtl.style.display = collapsed ? 'none' : ''; $id('df-ol-caret').textContent = collapsed ? '▸' : '▾'; };

    LSTACK = [
      {key:'shells', special:'shells', label:'Onion Shells', tech:true},
      {key:'marker', special:'marker', label:'You-Marker', tech:true},
      {key:'sats', special:'sats', label:'Satellites', tech:true},
      {key:'routes', special:'routes', label:'Trade Routes', tech:true},
      {key:'tele', el:'#df-onion-tele', label:'Telemetry', tech:true},
      {key:'radar', el:'#df-onion-radar', label:'Shell Radar', tech:true},
      {key:'cam', el:'#df-onion-cam', label:'Camera', tech:true},
      {key:'radio', el:'#df-onion-radio', label:'Coma Radio', tech:true},
      {key:'shellinfo', el:'#df-onion-shell', label:'Shell Readout', tech:true},
      {key:'satpanel', el:'#df-onion-satlas', label:'Sat Atlas', tech:true}
    ];
    LSTACK.forEach(function(L){ _lvis[L.key] = true; _lop[L.key] = 1; });
    _lvis.tele = false; // start hidden, toggle via key
    LSTACK.forEach(function(L){
      var row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:7px;font-size:.48rem;color:#f0f0ff;letter-spacing:.05em;padding:1px 0';
      row.innerHTML = '<span class="df-eye" style="width:14px;text-align:center;cursor:pointer;color:#39ff14;flex:none">◉</span><span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + L.label + '</span><span style="font-size:.4rem;color:#5a4a77;flex:none;width:26px;text-align:right">' + (L.tech?'dev':'dream') + '</span>';
      var eye = row.querySelector('.df-eye');
      eye.onclick = function(){ _lvis[L.key] = !_lvis[L.key]; row.style.opacity = _lvis[L.key] ? '1' : '0.45'; eye.textContent = _lvis[L.key] ? '◉' : '○'; eye.style.color = _lvis[L.key] ? '#39ff14' : '#445'; applyLayers(); };
      list.appendChild(row);
    });
    // set initial active blend button style
    document.getElementById('df-bl-0').click();
  }
  function applyLayers(){
    LSTACK.forEach(function(L){
      var eff = _lvis[L.key] ? _lop[L.key] * (L.tech ? _master : 1) : 0;
      if(L.special === 'shells'){ if(_useFieldShells){ refreshShells(); } else { var vis = eff > 0.02; _shells.forEach(function(s){ s.fillMat.visible = vis; s.wireMat.visible = vis; }); refreshShells(); } }
      else if(L.special === 'marker'){ if(_marker) _marker.visible = eff > 0.02; }
      else if(L.special === 'sats'){ _satGroups.forEach(function(g){ if(g.pts) g.pts.visible = g.on && eff > 0.02; }); }
      else if(L.special === 'routes'){ if(_routeLine) _routeLine.visible = eff > 0.02; }
      else { var el = document.querySelector(L.el); if(el){ el.style.opacity = eff; el.style.pointerEvents = eff < 0.15 ? 'none' : 'auto'; el.style.display = eff < 0.02 ? 'none' : ''; } }
    });
  }

  // ── Keybinds ──
  function bindKeys(){
    root.addEventListener('keydown', function(e){
      if(e.key === 'e' || e.key === 'E') goTo(_current + 1);
      if(e.key === 'r' || e.key === 'R') goTo(_current - 1);
      if(e.key === '\\' || e.key === '|'){ _lvis.tele = !_lvis.tele; var list = $id('df-ol-list'); if(list){ var row = list.children[4]; if(row){ row.style.opacity = _lvis.tele ? '1' : '0.45'; row.querySelector('.df-eye').textContent = _lvis.tele ? '◉' : '○'; } } applyLayers(); }
    });
  }

  // ── Main update ──
  function update(dt, now){
    if(!_scene) return;
    // marker jump + orbit
    _markerAngle += dt * 0.4;
    if(_jump.t < 1) _jump.t = Math.min(1, _jump.t + dt / _jump.dur);
    var r = _jump.from + (_jump.to - _jump.from) * easePinch(_jump.t);
    if(_marker){ _marker.position.set(r * Math.cos(_markerAngle), Math.sin(now * 0.001) * _R * 0.12, r * Math.sin(_markerAngle)); _marker.rotation.y += dt * 1.5; _marker.rotation.x += dt * 0.9; }
    if(_markerGlow) _markerGlow.scale.setScalar(1 + Math.sin(now * 0.006) * 0.12);

    // shell pulse on active
    _shells.forEach(function(s,i){ if(i === _current && s._wo != null){ s.wireMat.opacity = s._wo * (1 + Math.sin(now * 0.004) * 0.45); } });

    // bursts
    for(var i = _bursts.length - 1; i >= 0; i--){
      var b = _bursts[i]; var arr = b.pts.geometry.attributes.position.array;
      for(var j = 0; j < b.v.length; j++){ arr[j*3] += b.v[j].x; arr[j*3+1] += b.v[j].y; arr[j*3+2] += b.v[j].z; }
      b.pts.geometry.attributes.position.needsUpdate = true; b.life -= dt * 1.1; b.pts.material.opacity = Math.max(0, b.life);
      if(b.life <= 0){ _shellGroup.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); _bursts.splice(i, 1); }
    }

    // satellites
    for(var i=0;i<_satGroups.length;i++){ var g=_satGroups[i]; if(g.proc){ g.ang += dt * 0.05; satProcUpd(g); } }
    _satT += dt; if(_satT > 2){ _satT = 0; for(var i=0;i<_satGroups.length;i++){ var g=_satGroups[i]; if(!g.proc && g.loaded) satProp(g); } buildRoutes(); }

    // camera modes
    applyCamera(dt);

    // telemetry + radar + spec
    updateTelemetry(dt);
    drawRadar();
    drawSpec();

    // fps (rough)
    _fpsN++; if(now - _fpsT >= 500){ var fps = Math.round(_fpsN * 1000 / (now - _fpsT)); _fpsT = now; _fpsN = 0; }
  }
  function applyCamera(dt){
    if(!_camera) return;
    // 🛳 ABOARD XELA — the ship (and its interior/boarding) owns the camera now.
    // Every boarding path sets window.__aboardXela; while set, do NOT force the
    // orbit/spin here or the view spins around the planet inside the hull.
    if(root.__aboardXela) return;
    var p = _getPlayer ? _getPlayer() : _camera.position;
    // 🪶 Wing-School mode wiring (was mislabeled: TOP-DOWN ran chase, CHASE+CINEMATIC ran plain orbit)
    if(_camMode === 2){ _tgtPitch = 1.35; }                                   // TOP-DOWN: pitch pinned near-vertical
    if(_camMode === 4){                                                        // CINEMATIC: the sky turns for you
      _tgtYaw += dt * 0.12;                                                    //   (own spin — faster than ORBIT's 0.05)
      _tgtPitch = 0.5 + Math.sin(performance.now() * 0.0001) * 0.3;            //   + slow pitch breath
    }
    if(_autoSpin && _camMode !== 0 && _camMode !== 3 && _camMode !== 4){ _tgtYaw += dt * 0.05; }   // orbit-family spin (not chase/cinematic)
    _camDist += (_tgtDist - _camDist) * 0.12;
    _camYaw += (_tgtYaw - _camYaw) * 0.12;
    _camPitch += (_tgtPitch - _camPitch) * 0.12;
    _camSpeed = Math.abs(_camYaw - _lastYaw); _lastYaw = _camYaw;
    var cp = Math.max(-1.4, Math.min(1.4, _camPitch));
    if(_camMode === 0){ // free: no override
      return;
    }
    if(_camMode === 3){ // CHASE the marker (was mislabeled onto mode 2)
      var mp = _marker ? _marker.position : new T.Vector3();
      var out = mp.clone().normalize();
      var behind = mp.clone().addScaledVector(out, _R * 0.6).add(new T.Vector3(0, _R * 0.3, 0));
      _camera.position.lerp(behind, 0.08); _camera.up.set(0,1,0); _camera.lookAt(mp);
      _tgtDist = _camera.position.length(); _tgtYaw = Math.atan2(_camera.position.x, _camera.position.z); _tgtPitch = Math.asin(Math.max(-1, Math.min(1, _camera.position.y / Math.max(0.001, _camera.position.length()))));
    } else {
      var x = _camDist * Math.cos(cp) * Math.sin(_camYaw);
      var y = _camDist * Math.sin(cp);
      var z = _camDist * Math.cos(cp) * Math.cos(_camYaw);
      _camera.position.set(x, y, z); _camera.up.set(0,1,0); _camera.lookAt(0,0,0);
    }
  }

  // ── Mount / unmount ──
  function mount(opts){
    opts = opts || {};
    _scene = opts.scene; _camera = opts.camera; _renderer = opts.renderer; _R = opts.R || 100;
    _getPlayer = opts.getPlayer; _getSunDir = opts.getSunDir; _onCamOverride = opts.onCamOverride;
    _prefix = opts.prefix || 'df-onion';
    if(!_scene || !_camera){ console.warn('[FieldOnionLayer] scene and camera required'); return; }

    _shellGroup = new T.Group(); _shellGroup.name = 'onion-layer'; _scene.add(_shellGroup);
    _shells = [];

    _useFieldShells = !!opts.useFieldShells || (!!window.__fieldShells);
    _fieldShells = window.__fieldShells;
    if(_useFieldShells) initLayersFromFieldShells(); else buildShells();
    buildHUD();
    buildRadar();
    buildTelemetry();
    buildCameraPanel();
    buildRadio();
    buildLayersPanel();
    buildSatAtlas();
    buildMarker();
    bindKeys();

    _satGroups = SAT_GROUPS; _satGroups.forEach(function(g){ g.satrecs = []; g.pts = null; g.loaded = false; g.loading = false; g.proc = false; g.ang = Math.random() * 6.28; g.ctEl = null; });
    _satGroups.forEach(function(g){ if(g.on) satFetch(g); });
    if(!HAS_SAT) buildRoutes();

    _fpsT = performance.now();
    refreshShells(); applyLayers();
    setTimeout(function(){ flash('◈ ONION LAYER ARMED — E/R shells · \\ telemetry', 0xffe600); }, 600);
    console.log('[FieldOnionLayer] mounted');
  }
  function unmount(){
    if(_shellGroup){ _scene.remove(_shellGroup); _shellGroup.traverse(function(o){ if(o.geometry) o.geometry.dispose(); if(o.material) (Array.isArray(o.material)?o.material:[o.material]).forEach(function(m){ m.dispose(); }); }); }
    ['df-onion-shell','df-onion-radar','df-onion-tele','df-onion-cam','df-onion-radio','df-onion-layers','df-onion-satlas','df-onion-flash'].forEach(function(id){ var el=$id(id); if(el) el.remove(); });
    _shells = []; _satGroups = []; _routeLine = null;
  }

  root.FieldOnionLayer = { mount:mount, unmount:unmount, update:update, goTo:goTo, setCamMode:setCamMode, CAM_MODES:CAM_MODES };
})(window);
