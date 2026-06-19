// ═══ L1-L5: CAMERA FIX + MIRROR LAW + BACKGROUNDS + PATHS + PORTALS ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ L1: CAMERA EFFECTS ON ACTIVE SCENE ══════════════════════════
  var CamFX = {
    _scene: null, _cam: null, _ren: null,
    _settings: { fov:60, wireframe:false, fog:false, fogDensity:0.003, bloom:false, bloomStr:1.5,
                 vignette:false, vignetteDark:0.6, colorGrade:'none', shadows:true },

    init: function() {
      var iv = setInterval(function() {
        if (typeof window.activeScene !== 'undefined' && typeof window.activeCamera !== 'undefined') {
          CamFX._scene = window.activeScene; CamFX._cam = window.activeCamera; CamFX._ren = window.activeRenderer;
          clearInterval(iv);
          CamFX._loadSettings();
          CamFX.apply();
          console.log('[CamFX] Using activeScene/Camera — effects should now work');
        }
      }, 1000);
    },

    _loadSettings: function() { try { var s=JSON.parse(localStorage.getItem('scape-camfx')||'{}'); Object.assign(this._settings,s); } catch(e) {} },
    _save: function() { try { localStorage.setItem('scape-camfx',JSON.stringify(this._settings)); } catch(e) {} },

    apply: function() {
      var s = this._scene, c = this._cam, r = this._ren, st = this._settings;
      if (!s || !c) return;

      // FOV
      c.fov = st.fov; c.updateProjectionMatrix();

      // Wireframe via overrideMaterial
      s.overrideMaterial = st.wireframe ? new THREE.MeshBasicMaterial({wireframe:true,color:0x00ff88,transparent:true,opacity:0.7}) : null;

      // Fog
      if (st.fog) { if (!s.fog) s.fog = new THREE.FogExp2('#cceeff', st.fogDensity); s.fog.density = st.fogDensity; }
      else if (s.fog) { s.fog.density = 0; }

      // Ambient bloom
      var ambient = null;
      s.traverse(function(o) { if (o.isAmbientLight) ambient = o; });
      if (!ambient) { ambient = new THREE.AmbientLight(0x444444, 0.5); s.add(ambient); }
      ambient.intensity = st.bloom ? 0.5 * st.bloomStr : 0.5;
      var grades = { warm:0xffeedd, cool:0xddeeff, cyberpunk:0xffddff, noir:0x888888, none:0x444444 };
      ambient.color.setHex(grades[st.colorGrade] || 0x444444);

      // Shadows
      if (r && r.shadowMap) r.shadowMap.enabled = st.shadows;

      // Vignette ring
      if (!this._ring && c.add) {
        var g = new THREE.RingGeometry(0.4, 2.0, 32);
        var m = new THREE.MeshBasicMaterial({color:0x000000,side:THREE.DoubleSide,transparent:true,depthTest:false,depthWrite:false});
        this._ring = new THREE.Mesh(g,m); this._ring.renderOrder = 999;
        c.add(this._ring); this._ring.position.set(0,0,-1.5);
      }
      if (this._ring) { this._ring.visible = st.vignette; this._ring.material.opacity = st.vignetteDark; }
    },

    showPanel: function() {
      var st = this._settings;
      if (window.Panel && window.Panel.create) {
        window.Panel.create('camfx', { icon:'📷', title:'CAMERA FX', accent:'#00bcd4', width:360, height:380 });
        var h = '<div style=color:#00bcd4;font-size:12px;font-weight:600;>📷 CAMERA FX</div>';
        h += '<div style=color:#555;font-size:7px;>Active: ' + (this._cam ? '✅' : '❌') + '</div>';
        h += '<div><span style=color:#888;font-size:8px;>FOV: '+st.fov+'°</span><input type=range min=30 max=120 value='+st.fov+' oninput="var v=parseInt(this.value);CamFX._settings.fov=v;CamFX.apply();CamFX._save();CamFX.showPanel();" style=width:100%></div>';
        var toggles = [['🔲 Wireframe','wireframe'],['🌫️ Fog','fog'],['✨ Bloom','bloom'],['🔘 Vignette','vignette'],['👤 Shadows','shadows']];
        h += '<div style=display:grid;grid-template-columns:1fr 1fr;gap:4px;>';
        toggles.forEach(function(t){ h += '<label style=padding:4px;background:rgba(255,255,255,0.02);border-radius:6px;color:#ccc;font-size:9px;>'+t[0]+'<input type=checkbox '+(st[t[1]]?'checked':'')+' onchange="CamFX._settings.'+t[1]+'=this.checked;CamFX.apply();CamFX._save();CamFX.showPanel();" style=accent-color:#00bcd4;></label>'; });
        h += '</div>';
        h += '<div style=display:flex;gap:3px;margin-top:4px;>';['none','warm','cool','cyberpunk','noir'].forEach(function(g){h+='<button class=scape-btn style=font-size:8px;'+(st.colorGrade===g?'color:#00bcd4;':'')+' onclick="CamFX._settings.colorGrade=\''+g+'\';CamFX.apply();CamFX._save();CamFX.showPanel();">'+g+'</button>';});h+='</div>';
        window.Panel.setContent('camfx', h);
        window.Panel.toggle('camfx');
      }
    }
  };

  // ═══════════════════════════════════════════ L2: MIRROR LAW — observed objects glow ════════════════════
  var MirrorLaw = {
    _observed: {}, _glowInterval: null, _highlightPass: null,

    start: function() {
      if (this._glowInterval) return;
      this._glowInterval = setInterval(this._check.bind(this), 500);
      console.log('[Mirror] The Mirror Law: observed objects glow');
    },

    _check: function() {
      if (typeof builderCamera === 'undefined' || !builderCamera || typeof builderScene === 'undefined' || !builderScene) return;
      var self = this;
      var now = Date.now();
      var camPos = builderCamera.position;
      var frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(builderCamera.projectionMatrix, builderCamera.matrixWorldInverse));

      builderScene.traverse(function(o) {
        if (!o.isMesh || !o.material) return;
        if (frustum.containsPoint(o.position)) {
          self._observed[o.uuid] = now;
          if (o.material.emissive) {
            var orig = o.userData._origEmissive || o.material.emissive.getHex();
            o.userData._origEmissive = orig;
            o.material.emissive.setHex(orig);
            o.material.emissiveIntensity = 0.5;
          }
        } else {
          var lastSeen = self._observed[o.uuid] || 0;
          var elapsed = now - lastSeen;
          if (elapsed < 2000 && o.material.emissive && o.userData._origEmissive) {
            o.material.emissiveIntensity = Math.max(0, 0.5 * (1 - elapsed / 2000));
          } else if (o.material.emissive && o.userData._origEmissive) {
            o.material.emissive.setHex(o.userData._origEmissive);
            o.material.emissiveIntensity = 0;
          }
        }
      });
    },

    report: function() {
      var count = Object.keys(this._observed).length;
      var recent = 0;
      var now = Date.now();
      for (var k in this._observed) { if (now - this._observed[k] < 2000) recent++; }
      return { total: count, visible: recent };
    }
  };

  // ═══════════════════════════════════════════ L3: BACKGROUND MODES ═══════════════════════════════════════
  var Backgrounds = {
    _current: 'basic',
    _skyGeo: null,

    set: function(mode, options) {
      this._current = mode;
      var scene = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
      if (!scene) return;

      options = options || {};

      if (mode === 'basic') {
        scene.background = new THREE.Color(options.color || '#111122');
        if (this._skyGeo) { scene.remove(this._skyGeo); this._skyGeo = null; }
      }
      else if (mode === 'gradient') {
        var topColor = new THREE.Color(options.topColor || '#000022');
        var botColor = new THREE.Color(options.botColor || '#220044');
        // Gradient via vertex colors on a large sphere
        if (!this._skyGeo || this._skyGeo._type !== 'gradient') {
          if (this._skyGeo) scene.remove(this._skyGeo);
          var sGeo = new THREE.SphereGeometry(50, 32, 32);
          var colors = [];
          var pos = sGeo.attributes.position;
          for (var i = 0; i < pos.count; i++) {
            var y = pos.getY(i) / 50;
            var c = new THREE.Color().lerpColors(botColor, topColor, (y + 1) / 2);
            colors.push(c.r, c.g, c.b);
          }
          sGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
          var sMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false });
          this._skyGeo = new THREE.Mesh(sGeo, sMat);
          this._skyGeo._type = 'gradient';
          scene.add(this._skyGeo);
        }
        scene.background = null;
      }
      else if (mode === 'dark' || mode === 'void') {
        scene.background = new THREE.Color('#000005');
        if (this._skyGeo) { scene.remove(this._skyGeo); this._skyGeo = null; }
      }

      console.log('[Background] Set to', mode);
      if (window.TaskBar) window.TaskBar.done('Background: ' + mode);
    },

    toggle: function() {
      var modes = ['basic', 'gradient', 'dark'];
      var idx = modes.indexOf(this._current);
      this.set(modes[(idx + 1) % modes.length]);
    }
  };

  // ═══════════════════════════════════════════ L4: BOT PATH LIVE VISUALIZATION ═════════════════════════════
  var PathViz = {
    _lines: {}, _visible: true,

    update: function(botId, positions) {
      if (!this._visible) return;
      if (typeof builderScene === 'undefined' || !builderScene) return;

      var colors = { percy: 0x55bb77, drxr: 0xc07030, alethia: 0xd4af37, watcher: 0x7170ff };

      // Remove old line
      if (this._lines[botId]) { builderScene.remove(this._lines[botId]); }

      // Create new path line
      if (positions && positions.length > 1) {
        var pts = positions.map(function(p) { return new THREE.Vector3(p[0], p[1]||0.5, p[2]); });
        var geo = new THREE.BufferGeometry().setFromPoints(pts);
        var mat = new THREE.LineBasicMaterial({ color: colors[botId]||0xffffff, linewidth: 1, transparent: true, opacity: 0.6 });
        var line = new THREE.Line(geo, mat);
        line.name = 'path-' + botId;
        builderScene.add(line);
        this._lines[botId] = line;

        // Waypoint dots
        pts.forEach(function(pt, i) {
          var dot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: colors[botId]||0xffffff }));
          dot.position.copy(pt); dot.name = 'wp-'+botId+'-'+i; builderScene.add(dot);
        });
      }
    },

    toggle: function() { this._visible = !this._visible; Object.values(this._lines).forEach(function(l) { if (l) l.visible = this._visible; }); }
  };

  // Auto-hook to PatrolRoutes
  setInterval(function() {
    if (typeof window.PatrolRoutes !== 'undefined' && typeof builderScene !== 'undefined' && builderScene) {
      var routes = window.PatrolRoutes.getAllRoutes ? window.PatrolRoutes.getAllRoutes() : null;
      if (routes) {
        Object.keys(routes).forEach(function(botId) { PathViz.update(botId, routes[botId]); });
      }
    }
  }, 5000);

  // ═══════════════════════════════════════════ L5: PORTAL DESTINATION PREVIEW ══════════════════════════════
  var PortalPreview = {
    _labels: [],

    update: function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      this._labels.forEach(function(l) { builderScene.remove(l); });
      this._labels = [];

      builderScene.traverse(function(o) {
        if (o.name && o.name.toLowerCase().includes('portal') && o.isMesh) {
          var labelCanvas = document.createElement('canvas');
          labelCanvas.width = 256; labelCanvas.height = 64;
          var ctx = labelCanvas.getContext('2d');
          ctx.fillStyle = '#b388ff'; ctx.font = 'bold 18px monospace';
          ctx.fillText('→ ' + (o.userData.destination || o.userData.target || 'scape'), 10, 35);
          var tex = new THREE.CanvasTexture(labelCanvas);
          var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
          sprite.position.copy(o.position);
          sprite.position.y += 1.2;
          sprite.scale.set(3, 0.75, 1);
          builderScene.add(sprite);
          PortalPreview._labels.push(sprite);
        }
      });
    }
  };

  // ═══════════════════════════════════════════ INIT ══════════════════════════════════════════════════════════
  CamFX.init();
  MirrorLaw.start();
  setTimeout(function() { Backgrounds.set('basic', { color: '#0a0a1e' }); }, 5000);
  setInterval(function() { PortalPreview.update(); }, 10000);

  // Keyboard shortcuts
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.ctrlKey && e.key === 'b') { e.preventDefault(); Backgrounds.toggle(); }
  });

  window.CamFX = CamFX;
  window.MirrorLaw = MirrorLaw;
  window.Backgrounds = Backgrounds;
  window.PathViz = PathViz;
  window.PortalPreview = PortalPreview;
  window._showCameraPanel = function() { CamFX.showPanel(); };

  console.log('[L1-L5] Camera fix + Mirror Law + Backgrounds + Paths + Portals loaded');
  console.log('  Camera: CamFX.showPanel() | Background: Ctrl+B | Mirror: auto-glow on visible objects');
})();
