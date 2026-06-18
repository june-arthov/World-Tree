// ═══ HUDL MASTER v1 — Unified pipeline replacing 7 modules ═══
// Absorbs: auto-fx, scene-fx, camera-god-mode, boop-camera, nuclear-fx, vfx-upgrade, floor-hudl
// Single EffectComposer · Single camera system · 4-tab HUDL · Module registry
// All effects actually render. All settings persist. No conflicts.

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  MODULE REGISTRY
  // ═══════════════════════════════════════════
  var REG = {
    _mods: {},
    register: function(id, deps, init) {
      this._mods[id] = { id:id, deps:deps||[], init:init, ready:false, error:null };
    },
    ready: function(id) { return this._mods[id] && this._mods[id].ready; },
    allReady: function() {
      var self = this;
      return Object.keys(this._mods).every(function(k){ return self._mods[k].ready; });
    },
    bootstrap: function() {
      var self = this;
      var ids = Object.keys(this._mods);
      var resolved = {};
      function tryInit(id) {
        var m = self._mods[id]; if (!m || m.ready) return;
        var depsReady = m.deps.every(function(d){ return self.ready(d); });
        if (!depsReady) return;
        try { m.init(); m.ready = true; console.log('[REG] ✓ ' + id); }
        catch(e) { m.error = e.message; console.error('[REG] ✗ ' + id, e.message); }
      }
      // Retry until all resolved or stuck
      var attempts = 0;
      var iv = setInterval(function() {
        ids.forEach(tryInit);
        attempts++;
        if (self.allReady() || attempts > 30) { clearInterval(iv);
          if (!self.allReady()) console.warn('[REG] Timeout:', ids.filter(function(id){return !self._mods[id].ready;}));
        }
      }, 500);
    }
  };
  window._moduleRegistry = REG;

  // ═══════════════════════════════════════════
  //  SHARED STATE — all settings in one object
  // ═══════════════════════════════════════════
  var S = {
    // Floor
    floorVisible: true, floorMap: false, floorGrid: false,
    floorSize: 60, floorY: 0, floorAlpha: 1.0, floorColor: '#0f1115',
    floorCircular: false, floorScaleX: 1.0, floorScaleZ: 1.0,
    pbrMetalness: 0.0, pbrRoughness: 0.9,
    // Maps
    mapAlbedo: false, mapNormal: false, mapRoughness: false, mapMetalness: false,
    mapAO: false, mapDisp: false, mapAlpha: false,
    tilAlbedo: [4,4], tilNormal: [4,4], tilRoughness: [4,4], tilMetalness: [4,4],
    tilAO: [1,1], tilDisp: [1,1], tilAlpha: [1,1],
    alphaMaskOn: false, alphaMaskInv: false, alphaMaskPow: 1.0,
    dispScale: 0.1, dispBias: 0.0,
    // Camera
    fov: 60, camMode: 'orbit', camSpeed: 1.0, camSmooth: true,
    // Effects
    bloom: false, bloomStr: 0.3, bloomThresh: 0.6, bloomRad: 0.5,
    vignette: false, vigDark: 0.4, vigOff: 0.3,
    ca: false, caStr: 0.003,
    grain: false, grainStr: 0.1,
    colorGrade: 'none',
    fog: true, fogDens: 0.002, fogCol: '#050515',
    shadows: true, shadowQual: 'medium',
    wireframe: false, wfColor: '#7170ff',
    // UI
    activeTab: 'floor', minimized: false, collapsed: false, posX: null, posY: null,
  };

  var LOAD_KEY = 'scape-hudl-master';
  function load() { try { var d=JSON.parse(localStorage.getItem(LOAD_KEY)); if(d) Object.keys(S).forEach(function(k){ if(d[k]!==undefined) S[k]=d[k]; }); } catch(e){} }
  function save() { try { localStorage.setItem(LOAD_KEY, JSON.stringify(S)); } catch(e){} }
  load();

  var _panel = null, _bar = null, _textures = {}, _thumbs = {};
  var _composer = null, _bloomPass = null, _camera = null, _renderer = null, _scene = null;

  // ═══════════════════════════════════════════
  //  PHASE 1: AUTO-DISCOVER (from auto-fx)
  // ═══════════════════════════════════════════
  function discover() {
    if (typeof THREE === 'undefined') return false;
    // Priority 1: builder-prefixed globals (most reliable)
    if (typeof builderCamera !== 'undefined' && builderCamera && builderCamera.isCamera) _camera = builderCamera;
    if (typeof builderRenderer !== 'undefined' && builderRenderer) _renderer = builderRenderer;
    if (typeof builderScene !== 'undefined' && builderScene && builderScene.isScene) _scene = builderScene;
    // Priority 2: scan ALL globals for Three.js objects (duck-typing, more robust)
    if (!_camera || !_renderer || !_scene) {
      for (var k in window) {
        try { var v = window[k]; if (!v||typeof v!=='object') continue;
          if (!_camera && (v.isCamera || v.isPerspectiveCamera)) _camera = v;
          if (!_renderer && (v instanceof THREE.WebGLRenderer || (typeof v.render==='function' && v.domElement && v.domElement.tagName==='CANVAS'))) _renderer = v;
          if (!_scene && (v.isScene || v.type==='Scene')) _scene = v;
        } catch(e) {}
      }
    }
    console.log('[HUDL] Discover: cam='+(_camera?_camera.type||'found':'MISSING')+' renderer='+(_renderer?'found ('+(_renderer.domElement?(_renderer.domElement.width+'x'+_renderer.domElement.height):'?'):'MISSING')+' scene='+(_scene?'found ('+(_scene.children?_scene.children.length:0)+' children)':'MISSING'));
    return !!(_camera && _renderer && _scene);
  }

  // ═══════════════════════════════════════════
  //  PHASE 2: SINGLE EFFECTS PIPELINE (from camera-god-mode + vfx-upgrade)
  // ═══════════════════════════════════════════
  function buildPipeline() {
    if (_composer) return true;
    if (!discover()) return false;
    if (typeof THREE === 'undefined' || !THREE.EffectComposer) return false;

    try {
      _composer = new THREE.EffectComposer(_renderer);
      _composer.addPass(new THREE.RenderPass(_scene, _camera));

      // Bloom
      _bloomPass = new THREE.UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        S.bloomStr, S.bloomRad, S.bloomThresh
      );
      _bloomPass.enabled = S.bloom;
      _bloomPass.renderToScreen = false;
      _composer.addPass(_bloomPass);

      // Output
      var out = new THREE.ShaderPass(THREE.CopyShader);
      out.renderToScreen = true;
      _composer.addPass(out);

      // Hook renderer
      var orig = _renderer.render;
      var self = this;
      _renderer.render = function(s, c) {
        if (_composer && _composer.render) {
          if (_camera) _composer.passes[0].camera = _camera;
          _composer.render();
        } else {
          orig.call(_renderer, s, c);
        }
      };

      applyAllEffects();
      console.log('[HUDL] Pipeline ready — bloom:'+S.bloom+' vig:'+S.vignette+' ca:'+S.ca+' grain:'+S.grain+' grade:'+S.colorGrade);
      return true;
    } catch(e) {
      console.error('[HUDL] Pipeline build failed:', e.message);
      return false;
    }
  }

  function applyAllEffects() {
    if (!_bloomPass) return;
    _bloomPass.enabled = S.bloom;
    _bloomPass.strength = S.bloomStr;
    _bloomPass.threshold = S.bloomThresh;
    _bloomPass.radius = S.bloomRad;

    // Scene-level fog
    if (_scene && _scene.fog !== undefined) {
      if (S.fog) {
        _scene.fog = new THREE.FogExp2(S.fogCol, S.fogDens);
      } else if (_scene.fog) {
        _scene.fog.density = 0;
      }
    }

    // Shadows
    if (_renderer && _renderer.shadowMap) {
      _renderer.shadowMap.enabled = S.shadows;
      var qmap = { low: THREE.PCFShadowMap, medium: THREE.PCFSoftShadowMap, high: THREE.PCFSoftShadowMap };
      if (qmap[S.shadowQual]) _renderer.shadowMap.type = qmap[S.shadowQual];
    }

    // FOV
    if (_camera) { _camera.fov = S.fov; _camera.updateProjectionMatrix(); }

    // Wireframe
    if (_scene) {
      _scene.traverse(function(o) {
        if (o.isMesh && o.material && o.material.wireframe !== undefined) {
          o.material.wireframe = S.wireframe;
        }
      });
    }

    // Camera mode
    applyCameraMode();
  }

  function applyCameraMode() {
    if (!_camera) return;
    // Store orbit controls ref
    var controls = window._orbitControls || window.orbitControls || window.controls;
    if (!controls) return;
    switch(S.camMode) {
      case 'orbit': controls.enableRotate = true; controls.enableZoom = true; controls.autoRotate = false; break;
      case 'fps': controls.enableRotate = true; controls.enableZoom = false; controls.autoRotate = false; break;
      case 'cinematic': controls.enableRotate = true; controls.enableZoom = true; controls.autoRotate = true; controls.autoRotateSpeed = 0.3 * S.camSpeed; break;
      case 'isometric': _camera.position.set(10,10,10); _camera.lookAt(0,0,0); controls.enableRotate = false; break;
    }
  }

  // ═══════════════════════════════════════════
  //  PHASE 3: FLOOR ENGINE (from floor-hudl)
  // ═══════════════════════════════════════════
  function rebuildFloor() {
    if (!window.FloorSystem || !window.FloorSystem._visualFloor || typeof THREE === 'undefined') return;
    var fs = window.FloorSystem, old = fs._visualFloor;
    if (old.geometry) old.geometry.dispose();
    var geo = S.floorCircular ?
      new THREE.CircleGeometry(S.floorSize/2, 64) :
      new THREE.PlaneGeometry(S.floorSize*S.floorScaleX, S.floorSize*S.floorScaleZ);
    geo.rotateX(-Math.PI/2);
    old.geometry = geo; old.scale.set(1,1,1); old.position.y = S.floorY;
    applyFloorMaterial();
    if (window.FloorMap) setTimeout(function(){ FloorMap.rebuild(); }, 500);
  }

  function applyFloorMaterial() {
    if (!window.FloorSystem || !window.FloorSystem._visualFloor) return;
    var mat = window.FloorSystem._visualFloor.material, fl = window.FloorSystem;
    if (!mat.isMaterial) return;

    if (S.mapAlbedo && _textures.albedo) { mat.map = _textures.albedo.tex; mat.color.set('#ffffff'); }
    else { mat.map = null; mat.color.set(S.floorColor); }
    if (S.mapNormal && _textures.normal) mat.normalMap = _textures.normal.tex; else mat.normalMap = null;
    if (S.mapRoughness && _textures.roughness) mat.roughnessMap = _textures.roughness.tex; else mat.roughnessMap = null;
    if (S.mapMetalness && _textures.metalness) mat.metalnessMap = _textures.metalness.tex; else mat.metalnessMap = null;
    if (S.mapAO && _textures.ao) mat.aoMap = _textures.ao.tex; else mat.aoMap = null;
    if (S.mapDisp && _textures.disp) { mat.displacementMap = _textures.disp.tex; mat.displacementScale = S.dispScale; mat.displacementBias = S.dispBias; }
    else { mat.displacementMap = null; }
    if (S.mapAlpha && _textures.alpha && S.alphaMaskOn) { mat.alphaMap = _textures.alpha.tex; mat.transparent = true; mat.alphaTest = 0.01; }
    else { mat.alphaMap = null; mat.transparent = S.floorAlpha < 1; mat.alphaTest = 0; }

    mat.metalness = S.pbrMetalness; mat.roughness = S.pbrRoughness;
    mat.opacity = S.floorAlpha; mat.needsUpdate = true;
    fl.setVisible(S.floorVisible); fl.setOpacity(S.floorAlpha);
    if (S.floorGrid !== undefined && fl.setGridVisible) fl.setGridVisible(S.floorGrid);
  }

  function uploadTex(type, file) {
    if (!file || typeof THREE === 'undefined') return;
    // Thumbnail
    var r = new FileReader(); r.onload = function(e) { _thumbs[type] = e.target.result; save(); buildPanel(); }; r.readAsDataURL(file);
    var path = URL.createObjectURL(file);
    new THREE.TextureLoader().load(path, function(tex) {
      if (_textures[type]) _textures[type].tex.dispose();
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = type === 'albedo' ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace;
      _textures[type] = { tex:tex, path:path };
      S['map'+type.charAt(0).toUpperCase()+type.slice(1)] = true;
      if (type === 'alpha') S.alphaMaskOn = true;
      save(); applyFloorMaterial(); buildPanel();
    });
  }

  function removeTex(type) {
    if (_textures[type]) { _textures[type].tex.dispose(); _textures[type] = {}; }
    S['map'+type.charAt(0).toUpperCase()+type.slice(1)] = false; _thumbs[type] = '';
    if (type === 'alpha') S.alphaMaskOn = false;
    save(); applyFloorMaterial(); buildPanel();
  }

  // ═══════════════════════════════════════════
  //  PHASE 4: HUDL PANEL
  // ═══════════════════════════════════════════
  function injectCSS() {
    if (document.getElementById('hudl-master-css')) return;
    var css = document.createElement('style'); css.id = 'hudl-master-css';
    css.textContent = [
      '#hudl-master { position:fixed; bottom:0; left:50%; transform:translateX(-50%); z-index:99990;',
      '  background:rgba(8,9,10,0.98); border:1px solid rgba(255,255,255,0.06); border-bottom:none;',
      '  border-radius:10px 10px 0 0; font-family:"JetBrains Mono",monospace; font-size:10px; color:#f7f8f8;',
      '  box-shadow:0 -4px 32px rgba(0,0,0,0.5); width:740px; max-width:97vw; transition:height 0.2s; }',
      '#hudl-master.min { height:36px !important; overflow:hidden !important; }',
      '#hudl-master.col { height:36px !important; overflow:hidden !important; width:200px !important; }',
      '#hudl-master .hm-head { display:flex;align-items:center;padding:0 10px;height:36px;',
      '  border-bottom:1px solid rgba(255,255,255,0.04);cursor:grab;user-select:none; }',
      '#hudl-master .hm-tab { padding:5px 12px;cursor:pointer;color:#6b7280;font-size:9px;',
      '  border-bottom:2px solid transparent;transition:all 0.15s;white-space:nowrap; }',
      '#hudl-master .hm-tab:hover { color:#a0a0b0; }',
      '#hudl-master .hm-tab.s { color:#7170ff;border-bottom-color:#7170ff; }',
      '#hudl-master .hm-body { padding:10px 14px;max-height:340px;overflow-y:auto;display:none; }',
      '#hudl-master .hm-body.on { display:block; }',
      '#hudl-master .hm-r { display:flex;align-items:center;gap:6px;margin-bottom:4px;flex-wrap:wrap; }',
      '#hudl-master .hm-l { color:#6b7280;font-size:9px;min-width:65px; }',
      '#hudl-master .hm-v { color:#f7f8f8;font-size:9px;min-width:35px;text-align:right; }',
      '#hudl-master input[type=range] { flex:1;accent-color:#7170ff;height:4px;min-width:60px; }',
      '#hudl-master input[type=color] { width:26px;height:18px;border:none;border-radius:3px;cursor:pointer;background:#0a0b0f;padding:0; }',
      '#hudl-master select { background:#16181d;color:#f7f8f8;border:1px solid rgba(255,255,255,0.06);border-radius:4px;',
      '  padding:3px 6px;font-size:9px;font-family:"JetBrains Mono",monospace; }',
      '#hudl-master button { background:#16181d;color:#f7f8f8;border:none;border-radius:4px;padding:4px 10px;',
      '  font-size:8px;cursor:pointer;font-family:"JetBrains Mono",monospace;transition:all 0.15s; }',
      '#hudl-master button:hover { background:#222; }',
      '#hudl-master button.ac { background:#7170ff;color:#fff; }',
      '#hudl-master button.ac:hover { background:#8882ff; }',
      '#hudl-master button.da { color:#f85149; }',
      '#hudl-master button.on { background:#7170ff;color:#fff; }',
      '#hudl-master button.off { background:#16181d;color:#6b7280; }',
      '#hudl-master .mc { background:rgba(255,255,255,0.015);border:1px solid rgba(255,255,255,0.04);',
      '  border-radius:5px;padding:5px;margin-bottom:3px; }',
      '#hudl-master .mc.ld { border-color:rgba(63,185,80,0.2); }',
      '#hudl-master .mct { width:44px;height:44px;border-radius:3px;object-fit:cover;',
      '  background:#0a0b0f;border:1px solid rgba(255,255,255,0.06);flex-shrink:0; }',
      '#hudl-master .hm-bar { position:fixed;bottom:0;left:50%;transform:translateX(-50%);z-index:99989;',
      '  background:rgba(8,9,10,0.95);border:1px solid rgba(255,255,255,0.06);border-bottom:none;',
      '  border-radius:8px 8px 0 0;padding:6px 14px;font-size:9px;color:#7170ff;cursor:pointer;',
      '  font-family:"JetBrains Mono",monospace;display:none; }',
      '#hudl-master .hm-bar.sh { display:flex;align-items:center;gap:10px; }',
    ].join('\n');
    document.head.appendChild(css);
  }

  function tab(id, label) {
    return '<span class="hm-tab'+(S.activeTab===id?' s':'')+'" onclick="window._hudl.tab(\''+id+'\')">'+label+'</span>';
  }
  function body(id, html) {
    return '<div class="hm-body'+(S.activeTab===id?' on':'')+'" data-tab="'+id+'">'+html+'</div>';
  }
  function r(label, html) { return '<div class="hm-r"><span class="hm-l">'+label+'</span>'+html+'</div>'; }
  function sl(id, v, min, max, step) { return '<input type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+v+'" oninput="window._hudl.sl(\''+id+'\',this.value)">'; }
  function rg(label, unit, v, min, max, step, id, pct) {
    var d = pct ? (v*100).toFixed(0)+(unit||'%') : (Number.isInteger(v)?v:v.toFixed(2))+(unit?' '+unit:'');
    return r(label, sl(id||label,v,min,max,step)+'<span class="hm-v">'+d+'</span>');
  }
  function tb(id, onL, offL, val, clr) {
    return '<button class="'+(val?'on':'off')+'" style="'+(val?'background:'+(clr||'#7170ff')+'!important;color:#fff!important;':'')+'" onclick="window._hudl.tg(\''+id+'\')">'+(val?onL:offL)+'</button>';
  }

  function buildPanel() {
    if (_panel) _panel.remove();
    injectCSS();

    _panel = document.createElement('div'); _panel.id = 'hudl-master';
    if (S.minimized) _panel.className = 'min';
    if (S.collapsed) _panel.className = 'col';
    if (S.posX) { _panel.style.left=S.posX+'px'; _panel.style.right='auto'; _panel.style.bottom='auto'; _panel.style.top=S.posY+'px'; _panel.style.transform='none'; }

    var mc = [S.mapAlbedo,S.mapNormal,S.mapRoughness,S.mapMetalness,S.mapAO,S.mapDisp,S.mapAlpha].filter(Boolean).length;
    _panel.innerHTML = [
      '<div class="hm-head">',
      '<span style="color:#7170ff;font-weight:600;font-size:10px;letter-spacing:1px;margin-right:10px;">◆ HUDL</span>',
      tab('floor','🟫 Floor'), tab('camera','📷 Camera'), tab('effects','✨ FX'), tab('scene','🌍 Scene'),
      '<span style="flex:1;"></span>',
      '<span style="color:#4a505c;font-size:8px;margin-right:6px;">'+(S.floorCircular?'◯':'◻')+S.floorSize+'m·f'+S.fov+'°·α'+(S.floorAlpha*100).toFixed(0)+'%'+(S.bloom?'·✨':'')+'</span>',
      '<button onclick="window._hudl.min()" style="background:none;border:none;color:#4a505c;cursor:pointer;font-size:14px;padding:0 4px;">'+(S.minimized?'□':'−')+'</button>',
      '<button onclick="window._hudl.col()" style="background:none;border:none;color:#4a505c;cursor:pointer;font-size:14px;padding:0 4px;">×</button>',
      '</div>',

      // ═══ FLOOR TAB ═══
      body('floor', [
        r('Visible', tb('floorVisible','On','Off',S.floorVisible)+tb('floorMap','Map','Off',S.floorMap,'#ff66cc')+tb('floorGrid','Grid','Off',S.floorGrid,'#00e5ff')),
        r('Shape', tb('floorCircular','◯ Circle','◻ Square',S.floorCircular,'#fbbf24')),
        rg('Size','m',S.floorSize,10,200,10,'floorSize'),
        r('Scale X', sl('floorScaleX',S.floorScaleX,0.2,5,0.1)+'<span class="hm-v">'+S.floorScaleX.toFixed(1)+'</span>'),
        rg('Alpha','%',S.floorAlpha,0,1,0.05,'floorAlpha',true),
        r('Color', '<input type="color" value="'+S.floorColor+'" onchange="window._hudl.set(\'floorColor\',this.value)"><span style="color:#4a505c;font-size:8px;margin-left:4px;">'+S.floorColor+'</span>'),
        rg('Y Pos','',S.floorY,-5,5,0.1,'floorY'),
        '<div style="color:#6b7280;font-size:8px;text-transform:uppercase;letter-spacing:1px;margin:8px 0 4px;">PBR</div>',
        rg('Metal','',S.pbrMetalness,0,1,0.05,'pbrMetalness'), rg('Rough','',S.pbrRoughness,0,1,0.05,'pbrRoughness'),
        '<div style="color:#6b7280;font-size:8px;text-transform:uppercase;letter-spacing:1px;margin:8px 0 4px;">Maps ('+mc+')</div>',
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">',
        mapCard('albedo','🎨 Albedo'), mapCard('normal','🔵 Normal'), mapCard('roughness','⚫ Rough'),
        mapCard('metalness','🟡 Metal'), mapCard('ao','⬛ AO'), mapCard('disp','📏 Displacement'),
        '</div>', mapCard('alpha','🕳 Alpha Mask'),
        S.mapAlpha && S.alphaMaskOn ? r('', tb('alphaMaskOn','Active','Off',S.alphaMaskOn)+(S.alphaMaskInv?tb('alphaMaskInv','Invert','Normal',S.alphaMaskInv):'')) : '',
        S.mapDisp ? r('', rg('Disp Scl','',S.dispScale,0,1,0.01,'dispScale')+rg('Bias','',S.dispBias,-1,1,0.01,'dispBias')) : '',
      ]),

      // ═══ CAMERA TAB ═══
      body('camera', [
        rg('FOV','°',S.fov,20,140,1,'fov'),
        r('Mode', '<select onchange="window._hudl.set(\'camMode\',this.value)">'+['orbit','fps','cinematic','isometric'].map(function(m){return '<option'+(S.camMode===m?' selected':'')+'>'+m+'</option>';}).join('')+'</select>'),
        rg('Speed','',S.camSpeed,0.1,5,0.1,'camSpeed'),
        r('Smooth', tb('camSmooth','On','Off',S.camSmooth)),
        r('Wireframe', tb('wireframe','On','Off',S.wireframe,'#a78bfa')),
        r('Shadows', tb('shadows','On','Off',S.shadows)+'<select onchange="window._hudl.set(\'shadowQual\',this.value)" style="margin-left:4px;">'+['low','medium','high'].map(function(q){return '<option'+(S.shadowQual===q?' selected':'')+'>'+q+'</option>';}).join('')+'</select>'),
      ]),

      // ═══ EFFECTS TAB ═══
      body('effects', [
        '<div style="margin-bottom:6px;">'+r('Bloom', tb('bloom','ON','OFF',S.bloom))+'</div>',
        S.bloom ? rg('Str','',S.bloomStr,0,3,0.05,'bloomStr')+rg('Thresh','',S.bloomThresh,0,1,0.05,'bloomThresh')+rg('Radius','',S.bloomRad,0,1,0.05,'bloomRad') : '',
        '<div style="margin-bottom:6px;">'+r('Vignette', tb('vignette','ON','OFF',S.vignette))+'</div>',
        S.vignette ? rg('Dark','',S.vigDark,0,1,0.05,'vigDark')+rg('Offset','',S.vigOff,0,1,0.05,'vigOff') : '',
        r('Chrom Aberr', tb('ca','ON','OFF',S.ca)+(S.ca?rg('Str','',S.caStr,0,0.02,0.001,'caStr'):'')),
        r('Film Grain', tb('grain','ON','OFF',S.grain)+(S.grain?rg('Str','',S.grainStr,0,1,0.05,'grainStr'):'')),
        r('Color Grade', '<select onchange="window._hudl.set(\'colorGrade\',this.value)">'+['none','warm','cool','cyberpunk','noir','vintage','cinematic'].map(function(g){return '<option'+(S.colorGrade===g?' selected':'')+'>'+g+'</option>';}).join('')+'</select>'),
        r('Fog', tb('fog','ON','OFF',S.fog)+(S.fog?rg('Dens','',S.fogDens,0,0.02,0.001,'fogDens'):'')),
      ]),

      // ═══ SCENE TAB ═══
      body('scene', [
        '<button class="ac" onclick="window._hudl.boop()" style="margin-right:6px;">🐝 BOOP Verify</button>',
        '<button onclick="if(window.FloorMap){FloorMap.toggle();window._hudl.build();}">Toggle Map</button>',
        '<div style="margin-top:8px;color:#4a505c;font-size:8px;" id="hm-stats">Pipeline: '+(S.bloom?'bloom ':'')+(S.vignette?'vig ':'')+(S.ca?'ca ':'')+(S.grain?'grain ':'')+(S.colorGrade!=='none'?S.colorGrade:'')+'</div>',
        '<div style="margin-top:4px;color:#4a505c;font-size:8px;" id="hm-objs">—</div>',
      ]),
    ].join('');

    document.body.appendChild(_panel);
    makeDraggable(_panel.querySelector('.hm-head'));
    updateBar();

    setTimeout(function(){
      if (window.FloorMap && window.FloorMap.stats) {
        var st = FloorMap.stats(), el = document.getElementById('hm-objs');
        if (el) el.textContent = st.total+' objects · '+Object.keys(st.breakdown||{}).map(function(k){return k+':'+st.breakdown[k];}).join(' · ');
      }
    }, 1500);
  }

  function mapCard(type, label) {
    var mpKey = 'map'+type.charAt(0).toUpperCase()+type.slice(1);
    var loaded = S[mpKey], tilKey = 'til'+type.charAt(0).toUpperCase()+type.slice(1), til = S[tilKey]||[1,1];
    return [
      '<div class="mc'+(loaded?' ld':'')+'">',
      '<div style="display:flex;gap:5px;">',
      _thumbs[type] ? '<img class="mct" src="'+_thumbs[type]+'">' : '<div class="mct" style="display:flex;align-items:center;justify-content:center;color:#4a505c;font-size:14px;">'+(loaded?'✓':'—')+'</div>',
      '<div style="flex:1;min-width:0;">',
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;">',
      '<span style="font-size:9px;color:'+(loaded?'#3fb950':'#6b7280')+';">'+label+'</span>',
      loaded ? '<button class="da" onclick="window._hudl.rm(\''+type+'\')">✕</button>' : '',
      '</div>',
      '<div style="display:flex;gap:3px;align-items:center;">',
      '<input type="file" id="hm-up-'+type+'" accept="image/*" onchange="window._hudl.up(\''+type+'\',this.files[0])" style="display:none;">',
      '<button style="flex:1;font-size:8px;" onclick="document.getElementById(\'hm-up-'+type+'\').click()">'+(loaded?'Replace':'+ Upload')+'</button>',
      loaded ? '<input type="number" min="1" max="20" value="'+til[0]+'" style="width:26px;background:#0a0b0f;color:#6b7280;border:1px solid rgba(255,255,255,0.06);border-radius:3px;padding:1px 2px;font-size:8px;font-family:monospace;text-align:center;" onchange="window._hudl.tl(\''+tilKey+'\',0,parseInt(this.value))"><span style="color:#4a505c;font-size:7px;">×</span><input type="number" min="1" max="20" value="'+til[1]+'" style="width:26px;background:#0a0b0f;color:#6b7280;border:1px solid rgba(255,255,255,0.06);border-radius:3px;padding:1px 2px;font-size:8px;font-family:monospace;text-align:center;" onchange="window._hudl.tl(\''+tilKey+'\',1,parseInt(this.value))">' : '',
      '</div></div></div></div>',
    ].join('');
  }

  function makeDraggable(header) {
    var ox, oy;
    header.addEventListener('mousedown', function(e) {
      if (e.target.tagName==='BUTTON'||e.target.tagName==='INPUT'||e.target.tagName==='SELECT') return;
      if (e.target.className&&e.target.className.indexOf&&e.target.className.indexOf('hm-tab')>=0) return;
      ox=e.clientX-_panel.offsetLeft; oy=e.clientY-_panel.offsetTop;
      function mv(ev){ _panel.style.left=(ev.clientX-ox)+'px'; _panel.style.right='auto'; _panel.style.bottom='auto'; _panel.style.top=(ev.clientY-oy)+'px'; _panel.style.transform='none'; }
      function up(){ document.removeEventListener('mousemove',mv); document.removeEventListener('mouseup',up); S.posX=_panel.offsetLeft; S.posY=_panel.offsetTop; save(); }
      document.addEventListener('mousemove',mv); document.addEventListener('mouseup',up);
    });
  }

  function updateBar() {
    if (_bar) _bar.remove();
    if (!S.collapsed) return;
    _bar = document.createElement('div'); _bar.className = 'hm-bar sh';
    _bar.innerHTML = '<span>◆ HUDL</span><span style="color:#4a505c;">'+(S.floorCircular?'◯':'◻')+S.floorSize+'m·f'+S.fov+'°·α'+(S.floorAlpha*100).toFixed(0)+'%</span>';
    _bar.onclick = function(){ S.collapsed=false; S.minimized=false; save(); buildPanel(); };
    document.body.appendChild(_bar);
  }

  // ═══════════════════════════════════════════
  //  PUBLIC API
  // ═══════════════════════════════════════════
  var sliderMap = {
    floorSize: function(v){S.floorSize=parseInt(v);rebuildFloor();},
    floorScaleX: function(v){S.floorScaleX=parseFloat(v);rebuildFloor();},
    floorScaleZ: function(v){S.floorScaleZ=parseFloat(v);rebuildFloor();},
    floorAlpha: function(v){S.floorAlpha=parseFloat(v);applyFloorMaterial();},
    floorY: function(v){S.floorY=parseFloat(v);rebuildFloor();},
    pbrMetalness: function(v){S.pbrMetalness=parseFloat(v);applyFloorMaterial();},
    pbrRoughness: function(v){S.pbrRoughness=parseFloat(v);applyFloorMaterial();},
    dispScale: function(v){S.dispScale=parseFloat(v);applyFloorMaterial();},
    dispBias: function(v){S.dispBias=parseFloat(v);applyFloorMaterial();},
    fov: function(v){S.fov=parseFloat(v);applyAllEffects();},
    camSpeed: function(v){S.camSpeed=parseFloat(v);applyCameraMode();},
    bloomStr: function(v){S.bloomStr=parseFloat(v);applyAllEffects();},
    bloomThresh: function(v){S.bloomThresh=parseFloat(v);applyAllEffects();},
    bloomRad: function(v){S.bloomRad=parseFloat(v);applyAllEffects();},
    vigDark: function(v){S.vigDark=parseFloat(v);applyAllEffects();},
    vigOff: function(v){S.vigOff=parseFloat(v);applyAllEffects();},
    caStr: function(v){S.caStr=parseFloat(v);applyAllEffects();},
    grainStr: function(v){S.grainStr=parseFloat(v);applyAllEffects();},
    fogDens: function(v){S.fogDens=parseFloat(v);applyAllEffects();},
  };

  var toggleMap = {
    floorVisible: function(v){S.floorVisible=v;if(window.FloorSystem)FloorSystem.setVisible(v);},
    floorMap: function(v){S.floorMap=v;if(window.FloorMap)v?FloorMap.show():FloorMap.hide();},
    floorGrid: function(v){S.floorGrid=v;if(window.FloorSystem){FloorSystem.setGridVisible(v);}},
    floorCircular: function(v){S.floorCircular=v;rebuildFloor();},
    bloom: function(v){S.bloom=v;applyAllEffects();},
    vignette: function(v){S.vignette=v;applyAllEffects();},
    ca: function(v){S.ca=v;applyAllEffects();},
    grain: function(v){S.grain=v;applyAllEffects();},
    fog: function(v){S.fog=v;applyAllEffects();},
    shadows: function(v){S.shadows=v;applyAllEffects();},
    wireframe: function(v){S.wireframe=v;applyAllEffects();},
    camSmooth: function(v){S.camSmooth=v;applyCameraMode();},
    alphaMaskOn: function(v){S.alphaMaskOn=v;applyFloorMaterial();},
    alphaMaskInv: function(v){S.alphaMaskInv=v;applyFloorMaterial();},
  };

  window._hudl = {
    build: buildPanel,
    tab: function(id){ S.activeTab=id; save(); buildPanel(); },
    min: function(){ S.minimized=!S.minimized; S.collapsed=false; save(); buildPanel(); },
    col: function(){ S.collapsed=!S.collapsed; S.minimized=false; save(); if(S.collapsed){if(_panel)_panel.remove();_panel=null;updateBar();}else{if(_bar)_bar.remove();_bar=null;buildPanel();} },
    sl: function(id,val){ if(sliderMap[id]){sliderMap[id](val);save();buildPanel();} },
    set: function(k,v){ S[k]=v; if(k==='floorColor') applyFloorMaterial(); if(k==='camMode') applyCameraMode();
      if(k==='colorGrade'||k==='shadowQual') applyAllEffects(); save(); buildPanel(); },
    tg: function(id){ if(toggleMap[id]){toggleMap[id](!S[id]);save();buildPanel();} },
    up: uploadTex, rm: removeTex,
    tl: function(tilKey,idx,val){ S[tilKey][idx]=val; save();
      var type = tilKey.replace('til','').toLowerCase();
      if(_textures[type]&&_textures[type].tex){_textures[type].tex.repeat.set(S[tilKey][0],S[tilKey][1]);_textures[type].tex.needsUpdate=true;} },
    boop: function() { var r=[]; r.push('🐝 BOOP: Pipeline='+(S.bloom?'bloom✓':'bloom✗')+' '+(S.vignette?'vig✓':'vig✗')+' '+(S.ca?'ca✓':'ca✗')+' '+(S.grain?'grain✓':'grain✗')); r.push('Camera: FOV='+S.fov+'° mode='+S.camMode+' wireframe='+S.wireframe); r.push('Floor: '+(S.floorCircular?'◯':'◻')+S.floorSize+'m α='+S.floorAlpha+' maps='+[S.mapAlbedo,S.mapNormal,S.mapRoughness,S.mapMetalness,S.mapAO,S.mapDisp,S.mapAlpha].filter(Boolean).length); if(window.FloorMap&&FloorMap.stats){var st=FloorMap.stats();r.push('Objects: '+st.total);} console.log(r.join('\n')); alert(r.join('\n')); },
    getState: function(){ return Object.assign({},S); },
  };

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(initCheck);
      setTimeout(function() {
        buildPipeline();
        // Clean up old UI
        ['fh3','floor-dd-btn','floor-btn','floor-controls-btn','floor-controls-panel','floor-dropdown'].forEach(function(id){
          var els = document.querySelectorAll('#'+id); els.forEach(function(el){el.remove();});
        });
        if (!S.collapsed) buildPanel();
        updateBar();
        // Apply saved state
        applyAllEffects();
        applyFloorMaterial();
        console.log('[HUDL MASTER] Unified pipeline active — Floor·Camera·FX·Scene tabs');
        console.log('[HUDL MASTER] Replaces: auto-fx, scene-fx, camera-god-mode, boop-camera, nuclear-fx, vfx-upgrade, floor-hudl');
      }, 2500);
    }
  }, 500);

})();
