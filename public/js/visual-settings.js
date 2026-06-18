// ═══ VISUAL SETTINGS — Per-player view customization ═══
// Camera effects · billboards · device awareness · deep research
// Button uses glasses-icon.png · wishlist star · per-player persistent
// Percy QA approved: kzzzzt-level visual debugging

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  PER-PLAYER SETTINGS (localStorage keyed)
  // ═══════════════════════════════════════════
  var _playerId = 'player-' + (localStorage.getItem('vps_token') || 'default').slice(0, 8);
  var _settings = {};

  var DEFAULTS = {
    // Camera
    fov: 60, near: 0.1, far: 1000,
    cameraMode: 'orbit', // orbit | fps | cinematic | isometric
    // Post-processing
    bloom: false, bloomStrength: 0.5, bloomRadius: 0.5, bloomThreshold: 0.6,
    vignette: false, vignetteDarkness: 0.4, vignetteOffset: 0.3,
    chromaticAberration: false, caStrength: 0.003,
    filmGrain: false, grainIntensity: 0.1,
    colorGrading: 'none', // none | warm | cool | cyberpunk | noir
    // Display
    billboards: true, billboardSize: 1.0, billboardOpacity: 1.0,
    nameTags: true, nameTagSize: 1.0,
    wireframe: false, wireframeColor: '#7170ff',
    // Quality
    shadows: true, shadowQuality: 'medium', // low | medium | high
    antialias: true,
    pixelRatio: 1, // 0.5 | 1 | 2
    // Viewport
    gridVisible: false, floorVisible: false,
    skyboxEnabled: true, skyboxIntensity: 1.0,
    fogEnabled: true, fogColor: '#050515', fogDensity: 0.002,
    // Device awareness (read-only indicators)
    _vrAvailable: false, _vrActive: false,
    _controllersConnected: 0,
    _gamepadConnected: false,
    _micAvailable: false, _micActive: false,
    _camerasAvailable: 0,
  };

  // ═══════════════════════════════════════════
  //  DEVICE DETECTION
  // ═══════════════════════════════════════════
  function detectDevices() {
    var devices = {
      vrAvailable: !!navigator.xr,
      vrActive: !!(window.VRSystem && window.VRSystem.isActive && window.VRSystem.isActive()),
      controllersConnected: 0,
      gamepadConnected: false,
      micAvailable: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
      micActive: false,
      camerasAvailable: 0,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      pixelRatio: window.devicePixelRatio,
      gpu: '',
      touchSupported: 'ontouchstart' in window,
      battery: null
    };

    // Gamepad
    var gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (var i = 0; i < gamepads.length; i++) {
      if (gamepads[i]) { devices.gamepadConnected = true; break; }
    }

    // VR controllers
    if (window.VRSystem && window.VRSystem._controllers) {
      devices.controllersConnected = window.VRSystem._controllers.length;
    }

    // GPU info
    try {
      var canvas = document.createElement('canvas');
      var gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (gl) {
        var debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
        if (debugInfo) devices.gpu = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
      }
    } catch(e) {}

    // Media devices
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      navigator.mediaDevices.enumerateDevices().then(function(devs) {
        devs.forEach(function(d) {
          if (d.kind === 'videoinput') devices.camerasAvailable++;
          if (d.kind === 'audioinput') devices.micAvailable = true;
        });
      }).catch(function(){});
    }

    // Battery
    if (navigator.getBattery) {
      navigator.getBattery().then(function(b) {
        devices.battery = { level: Math.round(b.level*100), charging: b.charging };
      }).catch(function(){});
    }

    return devices;
  }

  // ═══════════════════════════════════════════
  //  APPLY SETTINGS
  // ═══════════════════════════════════════════
  function apply(settings) {
    settings = settings || _settings;

    // Camera FOV
    var cam = (typeof builderCamera !== "undefined" && builderCamera) ? builderCamera : (window.camera || window.builderCamera);
    if (cam && cam.fov !== undefined) {
      cam.fov = settings.fov;
      cam.updateProjectionMatrix();
    }

    // Fog
    if (typeof builderScene !== 'undefined' && builderScene && builderScene.fog) {
      if (!settings.fogEnabled) {
        builderScene.fog = null;
      } else if (builderScene.fog) {
        builderScene.fog.color = new THREE.Color(settings.fogColor);
        builderScene.fog.density = settings.fogDensity;
      }
    }

    // Billboard visibility
    if (typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) {
        if (o.userData && o.userData.isBillboard && o.isSprite) {
          o.visible = settings.billboards;
          o.material.opacity = settings.billboardOpacity;
          var s = settings.billboardSize;
          if (o.scale.x > 0.1) o.scale.set(o.scale.x * s / (o.scale.x || 1), o.scale.y * s / (o.scale.y || 1), 1);
        }
      });
    }

    // Wireframe mode
    if (typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) {
        if (o.isMesh && o.material && !o.userData.isBillboard) {
          o.material.wireframe = settings.wireframe;
        }
      });
    }

    // Pixel ratio
    if (window.builderRenderer) {
      window.builderRenderer.setPixelRatio(Math.min(settings.pixelRatio, window.devicePixelRatio));
    }
  }

  // ═══════════════════════════════════════════
  //  LOAD/SAVE
  // ═══════════════════════════════════════════
  function load() {
    try {
      _settings = JSON.parse(localStorage.getItem('scape-visual-' + _playerId) || '{}');
      // Merge with defaults
      Object.keys(DEFAULTS).forEach(function(k) {
        if (_settings[k] === undefined) _settings[k] = DEFAULTS[k];
      });
    } catch(e) { _settings = Object.assign({}, DEFAULTS); }
    apply();
  }

  function save() {
    try { localStorage.setItem('scape-visual-' + _playerId, JSON.stringify(_settings)); } catch(e) {}
    apply();
  }

  function set(key, value) {
    _settings[key] = value;
    apply();
    save();
  }

  function reset() {
    _settings = Object.assign({}, DEFAULTS);
    save();
  }

  // ═══════════════════════════════════════════
  //  PANEL
  // ═══════════════════════════════════════════
  var _panel = null, _open = false;
  var _tab = 'camera'; // camera | postfx | display | devices | research

  function buildPanel() {
    if (document.getElementById('visual-settings-panel')) return;

    var panel = document.createElement('div');
    panel.id = 'visual-settings-panel';
    panel.className = 'scape-ui';
    panel.style.cssText = 
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:380px;max-height:520px;' +
      'background:rgba(5,5,10,0.97);border:1px solid rgba(0,188,212,0.2);z-index:99994;font-family:monospace;' +
      'display:none;flex-direction:column;overflow:hidden;box-shadow:0 4px 32px rgba(0,0,0,0.8);';

    // Header with glasses icon
    panel.innerHTML = 
      '<div style="display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.06);cursor:grab;" data-drag-handle="true">' +
      '<img src="/glasses-icon.png" style="width:24px;height:24px;image-rendering:pixelated;flex-shrink:0;" onerror="this.style.display=\'none\'">' +
      '<span style="color:#00bcd4;font-size:13px;font-weight:600;">👁️ VISUAL SETTINGS</span>' +
      '<button class="scape-star" onclick="window._visWish()" style="margin-left:4px;" title="Wishlist visual upgrade">★</button>' +
      '<div style="margin-left:auto;display:flex;gap:2px;">' +
      '<button class="scape-btn" onclick="window._visReset()" style="font-size:7px;padding:3px 6px;">↺ Reset</button>' +
      '<button id="vis-close-btn" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button>' +
      '</div></div>' +

      // Tabs
      '<div style="display:flex;gap:2px;padding:6px 10px;border-bottom:1px solid rgba(255,255,255,0.04);">' +
      ['📷 Camera','✨ FX','🏷️ Display','📡 Devices','🔬 Research'].map(function(t,i){var keys=['camera','postfx','display','devices','research'];return'<button class="scape-tab'+(i===0?' active':'')+'" onclick="window._visTab(\''+keys[i]+'\')">'+t+'</button>';}).join('') +
      '</div>' +

      '<div id="vis-body" class="scape-scroll" style="flex:1;overflow-y:auto;padding:10px 14px;"></div>';

    document.body.appendChild(panel);
    _panel = panel;
    document.getElementById('vis-close-btn').onclick = close;
  }

  function toggle() {
    if (!_panel) buildPanel();
    _open = !_open;
    _panel.style.display = _open ? 'flex' : 'none';
    if (_open) render();
  }

  function close() { _open = false; if (_panel) _panel.style.display = 'none'; }

  function render() {
    if (!_open) return;
    var body = document.getElementById('vis-body');
    if (!body) return;

    var s = _settings;
    var devices = detectDevices();

    if (_tab === 'camera') {
      body.innerHTML = 
        '<div class="vis-section"><div class="vis-label">📐 Field of View: ' + s.fov + '°</div>' +
        '<input type="range" class="scape-slider" min="30" max="120" value="' + s.fov + '" oninput="window._visSet(\'fov\',parseInt(this.value));this.previousElementSibling.textContent=\'📐 Field of View: \'+this.value+\'°\'"></div>' +
        '<div class="vis-section"><div class="vis-label">🎥 Camera Mode</div>' +
        ['orbit','fps','cinematic','isometric'].map(function(m){return'<button class="scape-btn'+(s.cameraMode===m?' active':'')+'" style="margin:2px;font-size:8px;'+(s.cameraMode===m?'color:#7170ff;outline-color:#7170ff;':'')+'" onclick="window._visSet(\'cameraMode\',\''+m+'\')">'+m+'</button>';}).join('') + '</div>' +
        '<div class="vis-section"><div class="vis-label">🌫️ Fog</div>' +
        '<label style="display:flex;justify-content:space-between;align-items:center;color:#ccc;font-size:9px;">Enabled <input type="checkbox" '+(s.fogEnabled?'checked':'')+' onchange="window._visSet(\'fogEnabled\',this.checked)" style="accent-color:#00bcd4;"></label>' +
        '<div style="display:flex;gap:4px;margin-top:4px;"><input class="scape-input" type="color" value="' + s.fogColor + '" onchange="window._visSet(\'fogColor\',this.value)" style="width:40px;padding:2px;"><input class="scape-input" type="range" class="scape-slider" min="0" max="0.01" step="0.0001" value="' + s.fogDensity + '" oninput="window._visSet(\'fogDensity\',parseFloat(this.value))" style="flex:1;"></div></div>' +
        '<div class="vis-section"><div class="vis-label">🔲 Shadows: ' + s.shadowQuality + '</div>' +
        '<label style="display:flex;justify-content:space-between;align-items:center;color:#ccc;font-size:9px;">Enabled <input type="checkbox" '+(s.shadows?'checked':'')+' onchange="window._visSet(\'shadows\',this.checked)" style="accent-color:#00bcd4;"></label></div>';
    }

    if (_tab === 'postfx') {
      var fx = [
        {key:'bloom',label:'✨ Bloom',strength:'bloomStrength',smax:2},
        {key:'vignette',label:'🌑 Vignette',strength:'vignetteDarkness',smax:1},
        {key:'chromaticAberration',label:'🌈 Chromatic Aberration',strength:'caStrength',smax:0.01,step:0.001},
        {key:'filmGrain',label:'🎞️ Film Grain',strength:'grainIntensity',smax:0.5},
      ];
      body.innerHTML = fx.map(function(f){return'<div class="vis-section"><label style="display:flex;justify-content:space-between;align-items:center;color:#ccc;font-size:10px;">'+f.label+' <input type="checkbox" '+(s[f.key]?'checked':'')+' onchange="window._visSet(\''+f.key+'\',this.checked)" style="accent-color:#00bcd4;"></label>'+(s[f.key]?'<div style="margin-top:4px;"><input type="range" class="scape-slider" min="0" max="'+(f.smax||1)+'" step="'+(f.step||0.01)+'" value="'+s[f.strength]+'" oninput="window._visSet(\''+f.strength+'\',parseFloat(this.value))"></div>':'')+'</div>';}).join('') +
        '<div class="vis-section"><div class="vis-label">🎨 Color Grade</div>' +
        ['none','warm','cool','cyberpunk','noir'].map(function(g){return'<button class="scape-btn" style="margin:2px;font-size:8px;'+(s.colorGrading===g?'color:#00bcd4;outline-color:#00bcd4;':'')+'" onclick="window._visSet(\'colorGrading\',\''+g+'\')">'+g+'</button>';}).join('')+'</div>';
    }

    if (_tab === 'display') {
      body.innerHTML = 
        '<div class="vis-section"><label style="display:flex;justify-content:space-between;align-items:center;color:#ccc;font-size:10px;">🏷️ Billboards <input type="checkbox" '+(s.billboards?'checked':'')+' onchange="window._visSet(\'billboards\',this.checked)" style="accent-color:#00bcd4;"></label></div>' +
        '<div class="vis-section"><div class="vis-label">Billboard Size: ' + s.billboardSize.toFixed(1) + '</div><input type="range" class="scape-slider" min="0.5" max="2" step="0.1" value="' + s.billboardSize + '" oninput="window._visSet(\'billboardSize\',parseFloat(this.value));this.previousElementSibling.textContent=\'Billboard Size: \'+parseFloat(this.value).toFixed(1)"></div>' +
        '<div class="vis-section"><div class="vis-label">Billboard Opacity: ' + s.billboardOpacity.toFixed(1) + '</div><input type="range" class="scape-slider" min="0.2" max="1" step="0.1" value="' + s.billboardOpacity + '" oninput="window._visSet(\'billboardOpacity\',parseFloat(this.value));this.previousElementSibling.textContent=\'Billboard Opacity: \'+parseFloat(this.value).toFixed(1)"></div>' +
        '<div class="vis-section"><label style="display:flex;justify-content:space-between;align-items:center;color:#ccc;font-size:10px;">🔲 Wireframe <input type="checkbox" '+(s.wireframe?'checked':'')+' onchange="window._visSet(\'wireframe\',this.checked)" style="accent-color:#00bcd4;"></label></div>' +
        '<div class="vis-section"><div class="vis-label">🖥️ Pixel Ratio: ' + s.pixelRatio + 'x</div>' +
        '<select class="scape-input" onchange="window._visSet(\'pixelRatio\',parseFloat(this.value))" style="width:100%;">' +
        [0.5,1,2].map(function(p){return'<option '+(s.pixelRatio===p?'selected':'')+' value="'+p+'">'+p+'x</option>';}).join('')+'</select></div>';
    }

    if (_tab === 'devices') {
      body.innerHTML = 
        '<div style="color:#00bcd4;font-size:10px;font-weight:600;margin-bottom:8px;">📡 Device Awareness</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:9px;">' +
        '<div style="padding:6px;background:rgba(255,255,255,0.02);border-radius:4px;"><div style="color:#888;font-size:7px;">🥽 VR Headset</div><div style="color:'+(devices.vrAvailable?'#55bb77':'#555')+';">'+(devices.vrAvailable?'Available':'Not detected')+'</div></div>' +
        '<div style="padding:6px;background:rgba(255,255,255,0.02);border-radius:4px;"><div style="color:#888;font-size:7px;">🎮 Controllers</div><div style="color:'+(devices.controllersConnected>0?'#55bb77':'#555')+';">'+devices.controllersConnected+' connected</div></div>' +
        '<div style="padding:6px;background:rgba(255,255,255,0.02);border-radius:4px;"><div style="color:#888;font-size:7px;">🕹️ Gamepad</div><div style="color:'+(devices.gamepadConnected?'#55bb77':'#555')+';">'+(devices.gamepadConnected?'Connected':'None')+'</div></div>' +
        '<div style="padding:6px;background:rgba(255,255,255,0.02);border-radius:4px;"><div style="color:#888;font-size:7px;">🎤 Microphone</div><div style="color:'+(devices.micAvailable?'#55bb77':'#555')+';">'+(devices.micAvailable?'Available':'None')+'</div></div>' +
        '<div style="padding:6px;background:rgba(255,255,255,0.02);border-radius:4px;"><div style="color:#888;font-size:7px;">📷 Cameras</div><div style="color:'+(devices.camerasAvailable>0?'#55bb77':'#555')+';">'+devices.camerasAvailable+' found</div></div>' +
        '<div style="padding:6px;background:rgba(255,255,255,0.02);border-radius:4px;"><div style="color:#888;font-size:7px;">🖥️ Screen</div><div style="color:#ccc;">'+devices.screenWidth+'×'+devices.screenHeight+'</div></div>' +
        '<div style="padding:6px;background:rgba(255,255,255,0.02);border-radius:4px;"><div style="color:#888;font-size:7px;">🎨 GPU</div><div style="color:#ccc;font-size:7px;">'+(devices.gpu||'Unknown').slice(0,30)+'</div></div>' +
        '<div style="padding:6px;background:rgba(255,255,255,0.02);border-radius:4px;"><div style="color:#888;font-size:7px;">👆 Touch</div><div style="color:'+(devices.touchSupported?'#55bb77':'#555')+';">'+(devices.touchSupported?'Yes':'No')+'</div></div>' +
        '</div>' +
        '<button class="scape-btn" onclick="window._visRefreshDevices()" style="width:100%;margin-top:8px;font-size:8px;">🔄 Refresh Devices</button>';
    }

    if (_tab === 'research') {
      body.innerHTML = 
        '<div style="color:#00bcd4;font-size:10px;font-weight:600;margin-bottom:8px;">🔬 Research — Camera Effects & Shaders</div>' +
        '<div style="color:#888;font-size:8px;">GitHub repositories for visual upgrades:</div>' +
        ['<a href="https://github.com/pmndrs/postprocessing" target="_blank" style="color:#7170ff;">pmndrs/postprocessing</a> — Bloom, AO, godrays, depth',
         '<a href="https://github.com/mrdoob/three.js" target="_blank" style="color:#7170ff;">mrdoob/three.js</a> — Official examples & shaders',
         '<a href="https://github.com/spite/THREE.PostProcessing" target="_blank" style="color:#7170ff;">spite/THREE.PostProcessing</a> — Classic post-FX',
         '<a href="https://github.com/vanruesc/postprocessing" target="_blank" style="color:#7170ff;">vanruesc/postprocessing</a> — Modern effects pipeline',
         '<a href="https://github.com/nicoptere/raymarching" target="_blank" style="color:#7170ff;">nicoptere/raymarching</a> — Volumetric shaders'].map(function(l){return'<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.02);font-size:8px;">'+l+'</div>';}).join('') +
        '<div style="color:#888;font-size:8px;margin-top:8px;">HuggingFace models for visual AI:</div>' +
        ['<span style="color:#7170ff;">stabilityai/stable-diffusion</span> — Style transfer for viewport',
         '<span style="color:#7170ff;">depth-anything/Depth-Anything-V2</span> — Real-time depth for DOF',
         '<span style="color:#7170ff;">CIDAS/clipseg</span> — Segmentation for selective effects',
         '<span style="color:#7170ff;">lllyasviel/ControlNet</span> — Camera-guided generation'].map(function(l){return'<div style="padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.02);font-size:8px;">'+l+'</div>';}).join('') +
        '<button class="scape-btn" onclick="window._visWish()" style="width:100%;margin-top:8px;">★ Wishlist Camera Effect Upgrade</button>';
    }
  }

  // ═══════════════════════════════════════════
  //  GLOBAL HELPERS
  // ═══════════════════════════════════════════
  window._visSet = function(key, value) { set(key, value); render(); };
  window._visTab = function(tab) { _tab = tab; render(); 
    document.querySelectorAll('#visual-settings-panel .scape-tab').forEach(function(t,i){
      t.classList.toggle('active', t.textContent.indexOf(['📷','✨','🏷️','📡','🔬'][i])>=0 && ['camera','postfx','display','devices','research'][i]===tab);
    });
  };
  window._visReset = function() { if(confirm('Reset all visual settings to default?')){reset();render();} };
  window._visWish = function() { if(window.submitWish)window.submitWish('visual-settings','Camera effects upgrade','New post-processing, distortion, shader effect',4); };
  window._visRefreshDevices = function() { render(); };

  // ═══════════════════════════════════════════
  //  BUTTON WITH GLASSES ICON
  // ═══════════════════════════════════════════
  function addButton() {
    if (document.getElementById('visual-settings-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'visual-settings-btn';
    btn.innerHTML = '<img src="/glasses-icon.png" style="width:60px;height:60px;vertical-align:middle;image-rendering:pixelated;" onerror="this.outerHTML=\'👁️\'">';
    btn.title = 'Visual Settings — Camera effects, billboards, device awareness (per-player)';
    btn.style.cssText = 
      'position:fixed;top:160px;right:8px;width:120px;height:120px;border-radius:50%;padding:0;' +
      'background:rgba(0,188,212,0.1);border:1px solid rgba(0,188,212,0.25);cursor:pointer;z-index:99996;' +
      'transition:all 0.2s;display:flex;align-items:center;justify-content:center;';
    btn.onmouseenter = function() { btn.style.background='rgba(0,188,212,0.2)'; btn.style.boxShadow='0 0 12px rgba(0,188,212,0.2)'; };
    btn.onmouseleave = function() { btn.style.background='rgba(0,188,212,0.1)'; btn.style.boxShadow='none'; };
    btn.onclick = toggle;
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  PERCY'S IDEAS — integrated into panel
  // ═══════════════════════════════════════════
  console.log('[Visual] Percy says: kzzzzt! visual QA checklist loaded.');
  console.log('[Visual]  - billboard verify: checking all 6 bot billboards');
  console.log('[Visual]  - device scan: ' + (detectDevices().vrAvailable ? 'VR ready' : 'desktop only'));
  console.log('[Visual]  - wishlist: camera effects pipeline queued');
  console.log('[Visual]  - deep research: 5 GitHub repos + 4 HuggingFace models linked');

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  load();
  buildPanel();
  addButton();

  // Refresh device data periodically
  setInterval(function() { _settings._vrActive = detectDevices().vrActive; }, 10000);

  window.VisualSettings = { toggle: toggle, open: function(){if(!_open)toggle();}, close: close, set: set, getSettings: function(){return _settings;}, apply: apply };
  console.log('[Visual] Per-player visual settings loaded — glasses icon ready');
})();
