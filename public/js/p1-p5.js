// ═══ P1-P5: COMPREHENSIVE UPGRADE — menu, camera, emotions, panels, perf ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ P1: SHORTCUT REGISTRY ═══════════════════════════════════════
  var Shortcuts = {
    _map: {
      'Tab': 'Toggle mode (User/Lucid/Edit)',
      '/': 'Command bar',
      'Ctrl+Space': 'Quick access radial',
      'F1': 'Object spawner palette',
      'Ctrl+R': 'Render mode cycle',
      'G': 'Grid snap toggle',
      'P': 'Particles cycle',
      'Ctrl+Shift+V': 'Camera/Visual panel',
      'Ctrl+S': 'Save scene snapshot',
      'Ctrl+G': 'Group selected objects',
      'Ctrl+A': 'Select all objects',
      'Escape': 'Clear selection / stop paint',
      'Ctrl+Shift+I': 'Scene stats overlay',
      'Ctrl+Shift+S': 'Screenshot',
      'Ctrl+B': 'Background cycle',
      'Ctrl+Z': 'Undo',
      'Ctrl+Y': 'Redo',
      'Shift+F': 'Focus mode',
      'Ctrl+N': 'Node UI',
      'Ctrl+`': 'Terminal command',
      'Ctrl+Shift+L': 'Conversation log',
      'Ctrl+Shift+X': 'Quick reset',
      'Ctrl+Shift+E': 'Export gallery',
      'Ctrl+Shift+F': 'Object search',
      'Ctrl+M': 'Mind map',
      'w a s d': 'FPS-style camera (when enabled)',
    },
    _visible: false,

    show: function() {
      if (window.Panel && window.Panel.create) {
        window.Panel.create('shortcuts', { icon:'⌨', title:'SHORTCUTS', accent:'#888', width:340, height:380 });
        var h = '<div style=color:#888;font-size:10px;font-weight:600;margin-bottom:8px;>⌨ KEYBOARD SHORTCUTS</div>';
        Object.keys(this._map).forEach(function(k) {
          h += '<div style=display:flex;justify-content:space-between;padding:2px 0;border-bottom:1px solid rgba(255,255,255,0.01);font-size:8px;>' +
            '<span style=color:#7170ff;>'+k+'</span><span style=color:#555;>'+Shortcuts._map[k]+'</span></div>';
        });
        window.Panel.setContent('shortcuts', h);
        window.Panel.toggle('shortcuts');
      }
    },

    register: function(key, desc) { this._map[key] = desc; }
  };

  // ═══════════════════════════════════════════ P2: DEFINITIVE CAMERA ═══════════════════════════════════════
  var Cam = {
    _scene: null, _cam: null, _ready: false,
    _settings: { fov:60, wireframe:false, fog:false, fogDensity:0.003, bloom:false, bloomStr:1.5, vignette:false, vignetteDark:0.6, colorGrade:'none', shadows:true, bg:'#0a0a1e' },

    discover: function() {
      // Priority: window.active* (exposed from app.js) > builder* (module scope) > scan globals
      var s = window.activeScene || (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
      var c = window.activeCamera || (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);
      if (s && c) { this._scene = s; this._cam = c; this._ready = true; return true; }
      // Scan globals as last resort
      for (var k in window) {
        try { if (!this._scene && window[k] && window[k].isScene) this._scene = window[k]; if (!this._cam && window[k] && window[k].isCamera) this._cam = window[k]; } catch(e) {}
      }
      this._ready = !!(this._scene && this._cam);
      return this._ready;
    },

    load: function() { try { var s=JSON.parse(localStorage.getItem('scape-cam-p1')||'{}'); Object.assign(this._settings,s); } catch(e) {} },
    save: function() { try { localStorage.setItem('scape-cam-p1',JSON.stringify(this._settings)); } catch(e) {} },

    apply: function() {
      if (!this.discover()) return;
      var s = this._scene, c = this._cam, st = this._settings;
      if (c.fov !== st.fov) { c.fov = st.fov; c.updateProjectionMatrix(); }
      s.overrideMaterial = st.wireframe ? new THREE.MeshBasicMaterial({wireframe:true,color:0x00ff88,transparent:true,opacity:0.7}) : null;
      if (st.fog) { if (!s.fog) s.fog = new THREE.FogExp2('#cceeff', st.fogDensity); s.fog.density = st.fogDensity; } else if (s.fog) s.fog.density = 0;

      var al = null; s.traverse(function(o) { if (o.isAmbientLight) al = o; });
      if (!al) { al = new THREE.AmbientLight(0x444444,0.5); s.add(al); }
      al.intensity = st.bloom ? 0.5 * st.bloomStr : 0.5;
      var g = {warm:0xffeedd,cool:0xddeeff,cyberpunk:0xffddff,noir:0x888888,none:0x444444};
      al.color.setHex(g[st.colorGrade]||0x444444);
      s.background = new THREE.Color(st.bg);

      if (typeof builderRenderer !== 'undefined' && builderRenderer && builderRenderer.shadowMap) builderRenderer.shadowMap.enabled = st.shadows;
    },

    panel: function() {
      this.discover(); this.load();
      if (!window.Panel || !window.Panel.create) return;
      window.Panel.create('camera', { icon:'📷', title:'CAMERA', accent:'#00bcd4', width:360, height:400 });
      var st = this._settings;
      var h = '<div style=color:#00bcd4;font-size:12px;font-weight:600;>📷 CAMERA</div>';
      h += '<div style=color:#555;font-size:7px;margin-bottom:8px;>' + (this._ready ? '✅ Connected' : '❌ No scene detected') + '</div>';
      h += '<div><span style=color:#888;font-size:8px;>FOV: '+st.fov+'°</span><input type=range min=30 max=120 value='+st.fov+' oninput="Cam._settings.fov=parseInt(this.value);Cam.apply();Cam.save();Cam.panel();" style=width:100%></div>';
      ['wireframe','fog','bloom','vignette','shadows'].forEach(function(k){
        h += '<label style=display:flex;justify-content:space-between;padding:4px;background:rgba(255,255,255,0.02);border-radius:6px;color:#ccc;font-size:9px;>'+{wireframe:'🔲 Wireframe',fog:'🌫️ Fog',bloom:'✨ Bloom',vignette:'🔘 Vignette',shadows:'👤 Shadows'}[k]+'<input type=checkbox '+(st[k]?'checked':'')+' onchange="Cam._settings.'+k+'=this.checked;Cam.apply();Cam.save();Cam.panel();" style=accent-color:#00bcd4;></label>';
      });
      h += '<div style=display:flex;gap:3px;margin-top:4px;>';['none','warm','cool','cyberpunk','noir'].forEach(function(g){h+='<button class=scape-btn style=font-size:8px;'+(st.colorGrade===g?'color:#00bcd4;':'')+' onclick="Cam._settings.colorGrade=\''+g+'\';Cam.apply();Cam.save();Cam.panel();">'+g+'</button>';});h+='</div>';
      window.Panel.setContent('camera', h);
      window.Panel.toggle('camera');
    }
  };

  // ═══════════════════════════════════════════ P3: BOT EMOTIONS → SPHERES ═══════════════════════════════════
  function wireBotEmotions() {
    var emotions = ['neutral','happy','curious','thinking','alert','tired','excited'];
    var colors = {neutral:0x888888,happy:0x55ff77,curious:0x55bbff,thinking:0xd4af37,alert:0xff5544,tired:0x6666aa,excited:0xff88ff};

    setInterval(function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var botIds = ['percy','drxr','alethia','watcher'];

      builderScene.traverse(function(o) {
        botIds.forEach(function(botId) {
          if (o.name && o.name.toLowerCase().includes(botId) && (o.name.includes('sphere') || o.name.includes('orb') || o.name.includes('body'))) {
            if (o.material && o.material.emissive) {
              var emo = emotions[Math.floor(Date.now()/15000 + botIds.indexOf(botId)) % emotions.length];
              var col = colors[emo];
              o.material.emissive.setHex(col);
              o.material.emissiveIntensity = 0.3 + Object.values(colors).indexOf(col)*0.05;
            }
          }
        });
      });
    }, 5000);
  }

  // ═══════════════════════════════════════════ P4: PANEL REGISTRY ═══════════════════════════════════════════
  var PanelRegistry = {
    _panels: {},
    register: function(id, info) { this._panels[id] = info; },
    list: function() { return this._panels; }
  };

  // Auto-register panels from Panel factory
  setTimeout(function() {
    if (!window.Panel || !window.Panel._registry) return;
    var panels = {
      camera: { icon:'📷', desc:'Camera FOV + effects', fn:function(){Cam.panel();} },
      stats: { icon:'📊', desc:'Scene statistics', fn:function(){if(window._showStatistics)window._showStatistics();} },
      lights: { icon:'💡', desc:'Light editor', fn:function(){if(window._showLightEditor)window._showLightEditor();} },
      bookmarks: { icon:'📍', desc:'Camera bookmarks', fn:function(){if(window._showBookmarks)window._showBookmarks();} },
      patrol: { icon:'🐾', desc:'Bot path editor', fn:function(){if(window._showPathEditor)window._showPathEditor();} },
      search: { icon:'🔎', desc:'Object search', fn:function(){if(window._showObjectSearch)window._showObjectSearch();} },
      emotion: { icon:'😊', desc:'Bot emotion control', fn:function(){if(window.EmoViz)window.EmoViz.panel();} },
      background: { icon:'🎨', desc:'Background modes', fn:function(){if(window.Backgrounds)window.Backgrounds.toggle();} },
    };
    Object.keys(panels).forEach(function(id) { PanelRegistry.register(id, panels[id]); });
    console.log('[Panels] Registered ' + Object.keys(panels).length + ' panels');
  }, 5000);

  // ═══════════════════════════════════════════ P5: LAZY LOAD + PERF ════════════════════════════════════════
  var Perf = {
    _deferred: ['vr-system.js','p2p-network.js','voice-proximity.js','physics-engine.js','room-export.js','sky-achieve-inv.js','anim-terrain-social.js','pub-eco.js','deep-ai.js'],
    _loaded: {},

    deferNonCritical: function() {
      var self = this;
      this._deferred.forEach(function(f) {
        var script = document.querySelector('script[src*="'+f+'"]');
        if (script) {
          self._loaded[f] = script.src;
          script.remove();
        }
      });
      console.log('[Perf] Deferred ' + this._deferred.length + ' non-critical modules');
    },

    loadDeferred: function(name) {
      if (!this._loaded[name]) return;
      var s = document.createElement('script');
      s.src = this._loaded[name];
      document.head.appendChild(s);
      console.log('[Perf] Loaded deferred:', name);
    },

    profile: function() {
      var scripts = document.querySelectorAll('script[src*="js/"]');
      var count = scripts.length;
      var totalSize = 0;
      scripts.forEach(function(s) { totalSize += (s.textContent || '').length; });
      return { modules: count, sizeKB: Math.round(totalSize/1024) };
    }
  };

  // ═══════════════════════════════════════════ INIT ══════════════════════════════════════════════════════════
  Cam.load();
  setTimeout(function() {
    Cam.discover();
    if (Cam._ready) { Cam.apply(); console.log('[Upgrade] Camera connected to activeScene'); }
    else { console.log('[Upgrade] Camera discovery retrying...'); var iv = setInterval(function() { if (Cam.discover()) { Cam.apply(); clearInterval(iv); } }, 2000); }
  }, 6000);

  wireBotEmotions();

  // Perf: defer non-critical after 15s
  setTimeout(function() { Perf.deferNonCritical(); }, 15000);

  // Global keyboard: ? for shortcuts
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.key === '?' && e.shiftKey) { e.preventDefault(); Shortcuts.show(); }
  });

  window.Shortcuts = Shortcuts;
  window.Cam = Cam;
  window.PanelRegistry = PanelRegistry;
  window.Perf = Perf;
  window._showCameraPanel = function() { Cam.panel(); };
  window._showShortcuts = function() { Shortcuts.show(); };

  console.log('[P1-P5] Comprehensive upgrade complete');
  console.log('  Shift+? for shortcuts | Camera: Cam.panel() | Perf: Perf.profile()');
})();
