// === PERSONA CARD x10 — Camera FX + Avatar + Controls + Rig ===
(function() {
  "use strict";
  var _container = null;
  var _profile = {
    name: 'Explorer', avatar: '\ud83d\udc64', color: '#7170ff', bio: '',
    appearance: { headModel: '', bodyColor: '#7170ff', size: 1.0, nameTag: true, nameTagColor: '#ffffff', glowColor: '#7170ff', glowIntensity: 0.3, trailEnabled: false, trailColor: '#7170ff' },
    cameraFX: { activePreset: 'default', fov: 60, near: 0.01, far: 1000, bloom: false, bloomStrength: 0.5, vignette: 0.15, chromatic: 0, grain: 0, saturation: 1.0, contrast: 1.0, motionBlur: 0, tiltShift: 0, colorGrading: 'neutral' },
    controls: { scheme: 'wasd', thrustSpeed: 5, thrustDamping: 0.92, vrHandTracking: false, gamepadDeadzone: 0.15, invertY: false, sensitivity: 1.0, headBobEnabled: true, headBobAmount: 0.02 },
    cameraRig: { mode: 'tpp', tppDistance: 4, tppHeight: 1.6, tppSmoothing: 0.1, fpsEyeHeight: 1.6, orbitRadius: 8, orbitHeight: 3, orbitSpeed: 0.3, shakeAmount: 0, shakeFrequency: 10 }
  };

  try { var s = JSON.parse(localStorage.getItem('persona-profile')); if (s) Object.assign(_profile, s); } catch(e) {}
  function save() { try { localStorage.setItem('persona-profile', JSON.stringify(_profile)); } catch(e) {} }

  function create() {
    if (_container) return _container;
    _container = document.createElement('div');
    _container.id = 'persona-card';
    Object.assign(_container.style, {
      position:'fixed',top:'48px',right:'12px',width:'270px',
      background:'rgba(5,7,12,0.94)',backdropFilter:'blur(16px)',
      border:'1px solid rgba(255,255,255,0.06)',borderTop:'none',
      borderRadius:'0 0 8px 8px',zIndex:'8015',
      fontFamily:'"JetBrains Mono",monospace',color:'#c8ccd0',fontSize:'9px',
      display:'none',pointerEvents:'auto',overflow:'hidden',maxHeight:'80vh',overflowY:'auto'
    });
    _container.addEventListener('click', handleClick);
    _container.addEventListener('change', handleChange);
    _container.addEventListener('input', handleInput);
    document.body.appendChild(_container);
    return _container;
  }

  // Single delegation handler for all interactions
  function handleClick(e) {
    var t = e.target.closest('[data-action]');
    if (!t) return;
    var a = t.dataset.action;
    if (a === 'myscape') window.PersonaCard.openPage('myscape');
    if (a === 'appearance') window.PersonaCard.openPage('appearance');
    if (a === 'controls') window.PersonaCard.openPage('controls');
    if (a === 'camera-rig') window.PersonaCard.openPage('camera-rig');
    if (a === 'edit') window.PersonaCard.editProfile();
    if (a === 'back') window.PersonaCard.openPage('main');
    if (a && a.indexOf('preset-') === 0) window.PersonaCard.selectPreset(a.replace('preset-', ''));
    if (a && a.indexOf('scheme-') === 0) window.PersonaCard.setControl('scheme', a.replace('scheme-', ''));
    if (a && a.indexOf('rigmode-') === 0) window.PersonaCard.setCameraRig('mode', a.replace('rigmode-', ''));
    if (a === 'select-preset') window.PersonaCard.selectPreset(t.dataset.preset);
  }

  function handleChange(e) {
    var t = e.target;
    if (t.dataset.fx) { var v = t.type === 'checkbox' ? t.checked : parseFloat(t.value); window.PersonaCard.setFX(t.dataset.fx, v); return; }
    if (t.dataset.app) { window.PersonaCard.setAppearance(t.dataset.app, t.value); return; }
    if (t.dataset.ctl) { var v2 = t.type === 'checkbox' ? t.checked : parseFloat(t.value); window.PersonaCard.setControl(t.dataset.ctl, v2); return; }
    if (t.dataset.rig) { var v3 = t.type === 'checkbox' ? t.checked : parseFloat(t.value); window.PersonaCard.setCameraRig(t.dataset.rig, v3); return; }
  }

  function handleInput(e) {
    var t = e.target;
    if (t.dataset.slider) {
      var val = parseFloat(t.value);
      var lbl = document.getElementById('val-' + t.dataset.slider);
      if (lbl) lbl.textContent = val.toFixed(3);
    }
  }

  // Helpers
  function S(label, key, val, min, max, step) {
    return '<div style="margin:2px 10px;"><div style="display:flex;justify-content:space-between;"><span style="color:#888;font-size:7px;">' + label + '</span><span id="val-' + key + '" style="color:#d4af37;font-size:7px;">' + (typeof val==='number'?val.toFixed(3):val) + '</span></div><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-slider="' + key + '" style="width:100%;height:3px;margin-top:1px;"></div>';
  }

  function SF(key, val, min, max, step) {
    return '<div style="margin:2px 10px;"><div style="display:flex;justify-content:space-between;"><span style="color:#888;font-size:7px;">' + key + '</span><span id="val-' + key + '" style="color:#d4af37;font-size:7px;">' + (typeof val==='number'?val.toFixed(3):val) + '</span></div><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-fx="' + key + '" data-slider="' + key + '" style="width:100%;height:3px;margin-top:1px;"></div>';
  }

  function SC(key, val, min, max, step) {
    return '<div style="margin:2px 10px;"><div style="display:flex;justify-content:space-between;"><span style="color:#888;font-size:7px;">' + key + '</span><span id="val-' + key + '" style="color:#d4af37;font-size:7px;">' + (typeof val==='number'?val.toFixed(3):val) + '</span></div><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-ctl="' + key + '" data-slider="' + key + '" style="width:100%;height:3px;margin-top:1px;"></div>';
  }

  function SR(key, val, min, max, step) {
    return '<div style="margin:2px 10px;"><div style="display:flex;justify-content:space-between;"><span style="color:#888;font-size:7px;">' + key + '</span><span id="val-' + key + '" style="color:#d4af37;font-size:7px;">' + (typeof val==='number'?val.toFixed(3):val) + '</span></div><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-rig="' + key + '" data-slider="' + key + '" style="width:100%;height:3px;margin-top:1px;"></div>';
  }

  function TF(key, val) {
    return '<div style="margin:2px 10px;display:flex;justify-content:space-between;align-items:center;"><span style="color:#888;font-size:7px;">' + key + '</span><input type="checkbox" ' + (val?'checked':'') + ' data-fx="' + key + '" style="accent-color:#d4af37;"></div>';
  }

  function TC(key, val) {
    return '<div style="margin:2px 10px;display:flex;justify-content:space-between;align-items:center;"><span style="color:#888;font-size:7px;">' + key + '</span><input type="checkbox" ' + (val?'checked':'') + ' data-ctl="' + key + '" style="accent-color:#d4af37;"></div>';
  }

  function CP(key, val) {
    return '<div style="margin:2px 10px;display:flex;justify-content:space-between;align-items:center;"><span style="color:#888;font-size:7px;">' + key + '</span><input type="color" value="' + val + '" data-app="' + key + '" style="width:22px;height:16px;border:none;border-radius:3px;cursor:pointer;background:transparent;"></div>';
  }

  function render(page) {
    if (!_container) return;
    if (page === 'myscape') { renderMyScape(); return; }
    if (page === 'appearance') { renderAppearance(); return; }
    if (page === 'controls') { renderControls(); return; }
    if (page === 'camera-rig') { renderCameraRig(); return; }

    var p = _profile, ap = p.appearance, cf = p.cameraFX, ct = p.controls, cr = p.cameraRig;
    var h = '';
    h += '<div style="padding:10px;border-bottom:1px solid rgba(255,255,255,0.04);display:flex;align-items:center;gap:8px;">';
    h += '<div style="width:36px;height:36px;border-radius:50%;background:' + p.color + '22;border:2px solid ' + p.color + '44;display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0;">' + p.avatar + '</div>';
    h += '<div style="flex:1;"><div style="color:#d4af37;font-size:10px;font-weight:600;">' + p.name + '</div><div style="color:#666;font-size:7px;">' + ct.scheme.toUpperCase() + ' · ' + cr.mode.toUpperCase() + '</div></div></div>';

    h += '<div style="padding:4px 10px;border-bottom:1px solid rgba(255,255,255,0.04);display:flex;gap:4px;font-size:8px;">';
    h += '<span data-action="myscape" style="color:#d4af37;cursor:pointer;padding:2px 6px;">FX</span>';
    h += '<span data-action="appearance" style="color:#888;cursor:pointer;padding:2px 6px;">Look</span>';
    h += '<span data-action="controls" style="color:#888;cursor:pointer;padding:2px 6px;">Input</span>';
    h += '<span data-action="camera-rig" style="color:#888;cursor:pointer;padding:2px 6px;">Rig</span>';
    h += '<span data-action="edit" style="color:#888;cursor:pointer;padding:2px 6px;margin-left:auto;">Edit</span></div>';

    h += '<div style="padding:6px 10px;font-size:8px;">';
    h += '<div style="color:#888;">CAMERA ' + cf.activePreset + ' · FOV ' + cf.fov + '</div>';
    h += '<div style="color:#888;">CTRL ' + ct.scheme.toUpperCase() + ' · ' + ct.thrustSpeed + 'm/s</div>';
    h += '<div style="color:#888;">SIZE ' + ap.size + 'x · GLOW ' + (ap.glowIntensity*100|0) + '%</div></div>';
    _container.innerHTML = h;
  }

  function renderMyScape() {
    var h = '', cf = _profile.cameraFX;
    h += '<div data-action="back" style="padding:6px 10px;border-bottom:1px solid rgba(255,255,255,0.04);color:#d4af37;cursor:pointer;font-size:8px;">Back</div>';
    h += '<div style="padding:6px 10px;border-bottom:1px solid rgba(255,255,255,0.04);"><div style="color:#888;font-size:8px;margin-bottom:4px;">PRESETS</div>';
    ['default','cinematic','scout','nostalgia','cyberpunk'].forEach(function(k) {
      h += '<div data-action="select-preset" data-preset="' + k + '" style="padding:4px 8px;margin:2px 0;background:' + (cf.activePreset===k?'rgba(212,175,55,0.08)':'transparent') + ';border-left:2px solid ' + (cf.activePreset===k?'#d4af37':'transparent') + ';cursor:pointer;font-size:8px;color:' + (cf.activePreset===k?'#d4af37':'#c8ccd0') + ';">' + k + '</div>';
    });
    h += '</div>';
    h += SF('fov', cf.fov, 20, 120, 1);
    h += SF('vignette', cf.vignette, 0, 1, 0.01);
    h += SF('chromatic', cf.chromatic, 0, 0.02, 0.001);
    h += SF('grain', cf.grain, 0, 0.2, 0.01);
    h += SF('saturation', cf.saturation, 0, 2, 0.05);
    h += SF('contrast', cf.contrast, 0.5, 2, 0.05);
    h += SF('motionBlur', cf.motionBlur, 0, 1, 0.01);
    h += SF('tiltShift', cf.tiltShift, 0, 1, 0.01);
    h += TF('bloom', cf.bloom);
    h += SF('bloomStrength', cf.bloomStrength, 0, 2, 0.01);
    h += '<div style="margin:3px 10px;"><span style="color:#888;font-size:7px;">Color Grade</span><select data-fx="colorGrading" style="width:100%;background:rgba(0,0,0,0.3);color:#c8ccd0;border:1px solid rgba(255,255,255,0.06);padding:3px;font-size:8px;border-radius:3px;"><option ' + (cf.colorGrading==='neutral'?'selected':'') + '>neutral</option><option ' + (cf.colorGrading==='warm'?'selected':'') + '>warm</option><option ' + (cf.colorGrading==='cool'?'selected':'') + '>cool</option><option ' + (cf.colorGrading==='vintage'?'selected':'') + '>vintage</option><option ' + (cf.colorGrading==='noir'?'selected':'') + '>noir</option><option ' + (cf.colorGrading==='vivid'?'selected':'') + '>vivid</option></select></div>';
    h += '<div style="padding:6px 10px;border-top:1px solid rgba(255,255,255,0.04);"><span style="color:#888;font-size:8px;">VIEWPORT</span>';
    h += '<div style="margin-top:4px;display:flex;justify-content:space-between;"><span style="color:#888;font-size:7px;">Floor/Grid</span><input type="checkbox" checked onchange="if(window.toggleGrid)window.toggleGrid()" style="accent-color:#d4af37;"></div></div>';
    _container.innerHTML = h;
  }

  function renderAppearance() {
    var h = '', ap = _profile.appearance;
    h += '<div data-action="back" style="padding:6px 10px;border-bottom:1px solid rgba(255,255,255,0.04);color:#d4af37;cursor:pointer;font-size:8px;">Back</div>';
    h += '<div style="padding:6px 10px;"><div style="color:#d4af37;font-size:9px;margin-bottom:6px;">HOW OTHERS SEE YOU</div>';
    h += S('Body Size', 'bodySize', ap.size, 0.5, 3, 0.1);
    h += '<div style="margin:2px 10px;"><span style="color:#888;font-size:7px;">Body Size</span><input type="range" min="0.5" max="3" step="0.1" value="' + ap.size + '" data-app="size" data-slider="bodySize" style="width:100%;height:3px;margin-top:1px;"></div>';
    h += CP('bodyColor', ap.bodyColor);
    h += CP('glowColor', ap.glowColor);
    h += '<div style="margin:2px 10px;"><span style="color:#888;font-size:7px;">Glow Int</span><input type="range" min="0" max="1" step="0.05" value="' + ap.glowIntensity + '" data-app="glowIntensity" style="width:100%;height:3px;margin-top:1px;"></div>';
    h += '<div style="margin:2px 10px;display:flex;justify-content:space-between;"><span style="color:#888;font-size:7px;">Name Tag</span><input type="checkbox" ' + (ap.nameTag?'checked':'') + ' data-app="nameTag" style="accent-color:#d4af37;"></div>';
    h += CP('nameTagColor', ap.nameTagColor);
    h += '<div style="margin:2px 10px;display:flex;justify-content:space-between;"><span style="color:#888;font-size:7px;">Trail</span><input type="checkbox" ' + (ap.trailEnabled?'checked':'') + ' data-app="trailEnabled" style="accent-color:#d4af37;"></div>';
    h += CP('trailColor', ap.trailColor);
    h += '<div style="margin:4px 10px;"><span style="color:#888;font-size:7px;">Head Model URL</span><br><input value="' + (ap.headModel||'') + '" data-app="headModel" style="width:100%;background:rgba(0,0,0,0.3);color:#c8ccd0;border:1px solid rgba(255,255,255,0.06);padding:3px;font-size:8px;border-radius:3px;margin-top:2px;"></div>';
    h += '</div>';
    _container.innerHTML = h;
  }

  function renderControls() {
    var h = '', ct = _profile.controls;
    h += '<div data-action="back" style="padding:6px 10px;border-bottom:1px solid rgba(255,255,255,0.04);color:#d4af37;cursor:pointer;font-size:8px;">Back</div>';
    h += '<div style="padding:6px 10px;"><div style="color:#d4af37;font-size:9px;margin-bottom:6px;">INPUT SCHEME</div>';
    h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:3px;margin-bottom:6px;">';
    ['wasd','thrust','gamepad','vr-hands'].forEach(function(s) {
      var a = ct.scheme === s;
      h += '<div data-action="scheme-' + s + '" style="padding:6px;text-align:center;background:' + (a?'rgba(212,175,55,0.1)':'rgba(255,255,255,0.02)') + ';border:1px solid ' + (a?'rgba(212,175,55,0.3)':'rgba(255,255,255,0.04)') + ';border-radius:4px;cursor:pointer;font-size:8px;color:' + (a?'#d4af37':'#888') + ';">' + s.toUpperCase() + '</div>';
    });
    h += '</div>';
    h += SC('thrustSpeed', ct.thrustSpeed, 1, 20, 0.5);
    h += SC('thrustDamping', ct.thrustDamping, 0.8, 0.99, 0.01);
    h += SC('sensitivity', ct.sensitivity, 0.1, 3, 0.1);
    h += SC('gamepadDeadzone', ct.gamepadDeadzone, 0.05, 0.5, 0.01);
    h += TC('invertY', ct.invertY);
    h += TC('vrHandTracking', ct.vrHandTracking);
    h += TC('headBobEnabled', ct.headBobEnabled);
    h += SC('headBobAmount', ct.headBobAmount, 0, 0.1, 0.005);
    h += '</div>';
    _container.innerHTML = h;
  }

  function renderCameraRig() {
    var h = '', cr = _profile.cameraRig;
    h += '<div data-action="back" style="padding:6px 10px;border-bottom:1px solid rgba(255,255,255,0.04);color:#d4af37;cursor:pointer;font-size:8px;">Back</div>';
    h += '<div style="padding:6px 10px;"><div style="color:#d4af37;font-size:9px;margin-bottom:6px;">CAMERA RIG</div>';
    h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:3px;margin-bottom:6px;">';
    ['tpp','fps','orbit','cinematic'].forEach(function(m) {
      var a = cr.mode === m;
      h += '<div data-action="rigmode-' + m + '" style="padding:6px;text-align:center;background:' + (a?'rgba(212,175,55,0.1)':'rgba(255,255,255,0.02)') + ';border:1px solid ' + (a?'rgba(212,175,55,0.3)':'rgba(255,255,255,0.04)') + ';border-radius:4px;cursor:pointer;font-size:8px;color:' + (a?'#d4af37':'#888') + ';">' + m.toUpperCase() + '</div>';
    });
    h += '</div>';
    h += SR('tppDistance', cr.tppDistance, 1, 15, 0.5);
    h += SR('tppHeight', cr.tppHeight, 0.5, 5, 0.1);
    h += SR('tppSmoothing', cr.tppSmoothing, 0.01, 0.5, 0.01);
    h += SR('fpsEyeHeight', cr.fpsEyeHeight, 1, 2.5, 0.05);
    h += SR('orbitRadius', cr.orbitRadius, 3, 30, 0.5);
    h += SR('orbitHeight', cr.orbitHeight, 1, 15, 0.5);
    h += SR('shakeAmount', cr.shakeAmount, 0, 0.1, 0.002);
    h += '</div>';
    _container.innerHTML = h;
  }

  // ── PUBLIC API ──────────────────────────────────────────
  window.PersonaCard = {
    show: function() { create(); _container.style.display = 'block'; render(); },
    hide: function() { if (_container) _container.style.display = 'none'; },
    toggle: function() { if (!_container || _container.style.display === 'none') this.show(); else this.hide(); },
    openPage: function(p) { render(p); },
    editProfile: function() { var n = prompt('Pilot name:', _profile.name); if (n) { _profile.name = n; save(); render(); } },

    setFX: function(key, val) {
      _profile.cameraFX[key] = val;
      save();
      if (window.builderCamera) {
        if (key === 'fov') { window.builderCamera.fov = val; window.builderCamera.updateProjectionMatrix(); }
      }
      if (window.onPersonaChanged) window.onPersonaChanged(_profile);
    },

    setAppearance: function(key, val) {
      _profile.appearance[key] = val;
      save();
      if (window.onPersonaChanged) window.onPersonaChanged(_profile);
    },

    setControl: function(key, val) {
      _profile.controls[key] = val;
      save();
      if (window.onPersonaChanged) window.onPersonaChanged(_profile);
    },

    setCameraRig: function(key, val) {
      _profile.cameraRig[key] = val;
      save();
      if (window.onPersonaChanged) window.onPersonaChanged(_profile);
    },

    selectPreset: function(key) {
      var presets = {
        'default': { fov: 60, vignette: 0.15, chromatic: 0, grain: 0, saturation: 1, bloom: false, bloomStrength: 0.5, motionBlur: 0, tiltShift: 0, contrast: 1, colorGrading: 'neutral', activePreset: 'default' },
        'cinematic': { fov: 45, vignette: 0.35, chromatic: 0.002, grain: 0.02, saturation: 1.2, bloom: true, bloomStrength: 0.8, motionBlur: 0.01, tiltShift: 0.1, contrast: 1.1, colorGrading: 'warm', activePreset: 'cinematic' },
        'scout': { fov: 90, vignette: 0.05, chromatic: 0, grain: 0, saturation: 0.9, bloom: false, bloomStrength: 0.2, motionBlur: 0, tiltShift: 0, contrast: 1, colorGrading: 'cool', activePreset: 'scout' },
        'nostalgia': { fov: 55, vignette: 0.4, chromatic: 0.005, grain: 0.08, saturation: 0.7, bloom: false, bloomStrength: 0.3, motionBlur: 0.02, tiltShift: 0.3, contrast: 0.9, colorGrading: 'vintage', activePreset: 'nostalgia' },
        'cyberpunk': { fov: 75, vignette: 0.25, chromatic: 0.008, grain: 0.04, saturation: 1.4, bloom: true, bloomStrength: 1.2, motionBlur: 0.02, tiltShift: 0, contrast: 1.2, colorGrading: 'vivid', activePreset: 'cyberpunk' }
      };
      var p = presets[key]; if (!p) return;
      Object.assign(_profile.cameraFX, p);
      save();
      if (window.builderCamera) { window.builderCamera.fov = p.fov; window.builderCamera.updateProjectionMatrix(); }
      if (window.onPersonaChanged) window.onPersonaChanged(_profile);
    },

    getProfile: function() { return _profile; }
  };

  console.log('[PersonaCard x10] 4 pages: FX · Look · Input · Rig. 5 presets. 4 input schemes.');
})();
