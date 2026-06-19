// ═══ O1-O5: SPAWNER + GRID SNAP + STATS + SCREENSHOT + RENDER MODES ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ O1: QUICK OBJECT SPAWNER ════════════════════════════════════
  var Spawner = {
    _primitives: [
      { name:'Cube', geo:function(){return new THREE.BoxGeometry(1,1,1);}, color:0x7170ff },
      { name:'Sphere', geo:function(){return new THREE.SphereGeometry(0.5,16,16);}, color:0x55bb77 },
      { name:'Cylinder', geo:function(){return new THREE.CylinderGeometry(0.5,0.5,1,16);}, color:0xffaa44 },
      { name:'Plane', geo:function(){return new THREE.PlaneGeometry(2,2);}, color:0x00bcd4 },
      { name:'Torus', geo:function(){return new THREE.TorusGeometry(0.5,0.15,8,16);}, color:0xd4af37 },
      { name:'Cone', geo:function(){return new THREE.ConeGeometry(0.5,1,16);}, color:0xff5577 },
      { name:'Ring', geo:function(){return new THREE.RingGeometry(0.3,0.5,16);}, color:0xb388ff },
      { name:'Light', geo:function(){return null;}, color:0xffff44, isLight:true },
    ],

    spawn: function(primIdx) {
      if (typeof THREE === 'undefined') return;
      var scene = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
      if (!scene) return;

      var prim = this._primitives[primIdx];
      if (!prim) return;

      if (prim.isLight) {
        var light = new THREE.PointLight(prim.color, 1, 10);
        light.position.set((Math.random()-0.5)*2, 2, (Math.random()-0.5)*2);
        light.name = 'Spawned_' + prim.name;
        scene.add(light);
        if (window.TaskBar) window.TaskBar.done('Spawned: ' + prim.name);
        return;
      }

      var geo = prim.geo();
      if (!geo) return;
      var mat = new THREE.MeshStandardMaterial({ color:prim.color, roughness:0.4, metalness:0.1 });
      var obj = new THREE.Mesh(geo, mat);
      obj.position.set((Math.random()-0.5)*4, 1.5, (Math.random()-0.5)*4);
      obj.name = 'Spawned_' + prim.name;
      obj.castShadow = true;
      obj.receiveShadow = true;
      scene.add(obj);
      if (window.TaskBar) window.TaskBar.done('Spawned: ' + prim.name);
    },

    spawnPalette: function() {
      var self = this;
      var palette = document.createElement('div');
      palette.id = 'spawn-palette';
      palette.style.cssText = 'position:fixed;bottom:60px;left:50%;transform:translateX(-50%);z-index:99992;display:flex;gap:6px;padding:8px 14px;background:rgba(5,5,10,0.95);border-radius:14px;border:1px solid rgba(255,255,255,0.05);';
      this._primitives.forEach(function(p, i) {
        var btn = document.createElement('button');
        btn.textContent = p.name;
        btn.style.cssText = 'padding:4px 8px;font-size:8px;font-family:monospace;background:rgba(255,255,255,0.03);color:#ccc;border:1px solid rgba(255,255,255,0.08);border-radius:8px;cursor:pointer;';
        btn.onmouseenter = function() { this.style.background = '#' + p.color.toString(16).padStart(6,'0') + '30'; };
        btn.onmouseleave = function() { this.style.background = 'rgba(255,255,255,0.03)'; };
        btn.onclick = function() { self.spawn(i); };
        palette.appendChild(btn);
      });
      // Close button
      var close = document.createElement('button');
      close.textContent = '×'; close.style.cssText = 'padding:2px 6px;font-size:10px;color:#f55;background:none;border:none;cursor:pointer;';
      close.onclick = function() { palette.remove(); };
      palette.appendChild(close);
      document.body.appendChild(palette);
    }
  };

  // ═══════════════════════════════════════════ O2: GRID SNAP ════════════════════════════════════════════════
  var GridSnap = {
    _enabled: false, _gridSize: 1.0,

    enable: function(size) {
      this._enabled = true;
      this._gridSize = size || 1.0;
      if (typeof builderTransformControls !== 'undefined') {
        builderTransformControls.translationSnap = this._gridSize;
      }
      if (window.TaskBar) window.TaskBar.done('Grid snap: ' + this._gridSize + 'm');
    },

    disable: function() {
      this._enabled = false;
      if (typeof builderTransformControls !== 'undefined') {
        builderTransformControls.translationSnap = null;
      }
      if (window.TaskBar) window.TaskBar.done('Grid snap: OFF');
    },

    toggle: function() { this._enabled ? this.disable() : this.enable(); }
  };

  // Hook into TransformControls if available
  var _snapObserver = setInterval(function() {
    if (typeof builderTransformControls !== 'undefined' && builderTransformControls) {
      clearInterval(_snapObserver);
      console.log('[GridSnap] TransformControls detected, snap ready');
    }
  }, 2000);

  // ═══════════════════════════════════════════ O3: SCENE STATS OVERLAY ═════════════════════════════════════
  function createStatsOverlay() {
    if (document.getElementById('scene-stats')) return;
    var stats = document.createElement('div');
    stats.id = 'scene-stats';
    stats.style.cssText = 'position:fixed;top:40px;left:8px;z-index:99991;font-size:8px;font-family:monospace;color:#555;line-height:1.6;pointer-events:none;opacity:0;transition:opacity 0.3s;';
    document.body.appendChild(stats);

    // Show on Ctrl+Shift+I
    var visible = false;
    document.addEventListener('keydown', function(e) {
      if (e.ctrlKey && e.shiftKey && e.key === 'I') { visible = !visible; stats.style.opacity = visible ? '0.8' : '0'; }
    });

    function update() {
      if (typeof builderScene === 'undefined' || !builderScene || typeof builderRenderer === 'undefined' || !builderRenderer) return;
      var meshes = 0, lights = 0, groups = 0, totalTris = 0, drawCalls = 0, textures = 0;

      builderScene.traverse(function(o) {
        if (o.isMesh) { meshes++; if (o.geometry && o.geometry.index) totalTris += o.geometry.index.count / 3; else if (o.geometry && o.geometry.attributes.position) totalTris += o.geometry.attributes.position.count / 3; }
        if (o.isLight) lights++;
        if (o.isGroup) groups++;
      });
      drawCalls = meshes + lights; // approximate
      if (builderRenderer.info) { drawCalls = builderRenderer.info.render.calls; textures = builderRenderer.info.memory.textures; }

      var fps = window.HEVEN && window.HEVEN._lastMetrics() ? window.HEVEN._lastMetrics().fps : 60;
      stats.innerHTML = [
        '⚡ ' + fps + 'fps',
        '◻ ' + meshes + ' meshes',
        '△ ' + Math.round(totalTris) + ' tris',
        '📞 ' + drawCalls + ' calls',
        '💡 ' + lights + ' lights',
        '📁 ' + groups + ' groups',
        '🖼 ' + textures + ' tex',
      ].join('<br>');
    }
    update();
    setInterval(update, 2000);
  }

  // ═══════════════════════════════════════════ O4: SCREENSHOT ═══════════════════════════════════════════════
  function screenshot() {
    var canvas = typeof builderRenderer !== 'undefined' && builderRenderer ? builderRenderer.domElement : document.querySelector('canvas:not([id*=gaussian]):not([id*=navigator])');
    if (!canvas) { console.log('No canvas found'); return; }

    var link = document.createElement('a');
    link.download = 'scape_' + new Date().toISOString().slice(0,19).replace(/:/g,'-') + '.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
    if (window.TaskBar) window.TaskBar.done('Screenshot saved');
  }

  // Screenshot button top-right
  setTimeout(function() {
    if (document.getElementById('screenshot-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'screenshot-btn';
    btn.textContent = '📸';
    btn.title = 'Screenshot (Ctrl+Shift+S)';
    btn.style.cssText = 'position:fixed;top:10px;right:100px;z-index:99995;width:28px;height:28px;border-radius:50%;border:1px solid rgba(255,255,255,0.08);background:rgba(5,5,10,0.9);color:#888;font-size:12px;cursor:pointer;';
    btn.onclick = screenshot;
    document.body.appendChild(btn);
  }, 3000);

  // ═══════════════════════════════════════════ O5: RENDER MODE TOGGLE ═══════════════════════════════════════
  var RenderModes = {
    _mode: 'solid', // solid, wireframe, points, normals

    set: function(mode) {
      this._mode = mode;
      var scene = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
      if (!scene) return;

      if (mode === 'solid') {
        scene.overrideMaterial = null;
      } else if (mode === 'wireframe') {
        scene.overrideMaterial = new THREE.MeshBasicMaterial({ wireframe:true, color:0x00ff88, transparent:true, opacity:0.8 });
      } else if (mode === 'points') {
        scene.overrideMaterial = new THREE.PointsMaterial({ size:0.05, color:0x7170ff });
      } else if (mode === 'normals') {
        scene.overrideMaterial = new THREE.MeshNormalMaterial();
      }
      if (window.TaskBar) window.TaskBar.done('Render: ' + mode);
    },

    cycle: function() {
      var modes = ['solid', 'wireframe', 'points', 'normals'];
      var idx = modes.indexOf(this._mode);
      this.set(modes[(idx + 1) % modes.length]);
    }
  };

  // ═══════════════════════════════════════════ KEYBOARD + INIT ══════════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.key === 'F1') { e.preventDefault(); Spawner.spawnPalette(); }
    if (e.ctrlKey && e.key === 'r') { e.preventDefault(); RenderModes.cycle(); }
    if (e.ctrlKey && e.shiftKey && e.key === 'S') { e.preventDefault(); screenshot(); }
    if (e.key === 'G' && !e.ctrlKey) { e.preventDefault(); GridSnap.toggle(); }
  });

  createStatsOverlay();

  window.Spawner = Spawner;
  window.GridSnap = GridSnap;
  window.RenderModes = RenderModes;
  window._screenshot = screenshot;

  console.log('[O1-O5] Spawner + GridSnap + Stats + Screenshot + RenderModes loaded');
  console.log('  F1: spawn palette | Ctrl+R: render mode | G: grid snap | Ctrl+Shift+I: stats');
})();
