// ═══ N1-N5: SCENE SAVE/LOAD + GROUPS + LIGHT EDITOR + MATERIAL PAINTER + MINIMAP ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ N1: SCENE SAVE/LOAD ═════════════════════════════════════════
  var SceneIO = {
    _slots: [],

    save: function(slotName) {
      if (typeof builderScene === 'undefined' || !builderScene) return null;
      var data = { name: slotName, time: Date.now(), objects: [], fog: null, bg: null };

      builderScene.traverse(function(o) {
        if (o === builderScene) {
          if (o.fog) data.fog = { type: o.fog.constructor.name, density: o.fog.density, color: '#' + o.fog.color.getHexString() };
          if (o.background && o.background.isColor) data.bg = '#' + o.background.getHexString();
          return;
        }
        if (o.isMesh || o.isGroup || o.isLight || o.isPoints) {
          data.objects.push({
            type: o.isMesh ? 'mesh' : o.isGroup ? 'group' : o.isLight ? 'light' : o.isPoints ? 'points' : 'other',
            name: o.name || '', uuid: o.uuid,
            pos: [o.position.x, o.position.y, o.position.z],
            rot: [o.rotation.x, o.rotation.y, o.rotation.z],
            scl: [o.scale.x, o.scale.y, o.scale.z],
            visible: o.visible, children: o.children.length
          });
        }
      });

      // Save to slot
      this._slots.push(data);
      if (this._slots.length > 10) this._slots.shift();

      // Persist
      try { localStorage.setItem('scape-scenes', JSON.stringify(this._slots)); } catch(e) {}
      if (window.TaskBar) window.TaskBar.done('Saved: ' + slotName + ' (' + data.objects.length + ' objects)');
      return data;
    },

    apply: function(idx) {
      var data = this._slots[idx];
      if (!data) return;
      // Restore background + fog
      var scene = typeof window.activeScene !== 'undefined' ? window.activeScene : builderScene;
      if (!scene) return;
      if (data.bg) scene.background = new THREE.Color(data.bg);
      if (data.fog && data.fog.density > 0) { scene.fog = new THREE.FogExp2(data.fog.color, data.fog.density); }
      else if (scene.fog) scene.fog.density = 0;
      if (window.TaskBar) window.TaskBar.done('Loaded: ' + data.name);
    },

    load: function() { try { this._slots = JSON.parse(localStorage.getItem('scape-scenes')||'[]'); } catch(e) { this._slots = []; } },
  };
  SceneIO.load();

  // ═══════════════════════════════════════════ N2: OBJECT GROUPING ══════════════════════════════════════════
  var Grouper = {
    _selected: [],
    _highlighted: [],

    select: function(obj) {
      if (this._selected.indexOf(obj) >= 0) { this.deselect(obj); return; }
      this._selected.push(obj);
      var box = new THREE.Box3Helper(new THREE.Box3().setFromObject(obj), 0xffaa44);
      box.name = '_grouper_highlight';
      if (typeof builderScene !== 'undefined' && builderScene) builderScene.add(box);
      this._highlighted.push(box);
    },

    deselect: function(obj) {
      var idx = this._selected.indexOf(obj);
      if (idx >= 0) { this._selected.splice(idx, 1); }
      this._highlighted.forEach(function(h) { if (typeof builderScene !== 'undefined' && builderScene) builderScene.remove(h); });
      this._highlighted = [];
    },

    selectAll: function() {
      var self = this;
      if (typeof builderScene === 'undefined' || !builderScene) return;
      builderScene.traverse(function(o) { if (o.isMesh && o.name) self.select(o); });
    },

    clearSelection: function() {
      var self = this;
      this._selected = [];
      this._highlighted.forEach(function(h) { if (typeof builderScene !== 'undefined' && builderScene) builderScene.remove(h); });
      this._highlighted = [];
    },

    group: function() {
      if (this._selected.length < 2) return;
      var group = new THREE.Group();
      group.name = 'Group_' + Date.now();
      var self = this;
      this._selected.forEach(function(o) { group.add(o); });
      if (typeof builderScene !== 'undefined' && builderScene) builderScene.add(group);
      this.clearSelection();
      if (window.TaskBar) window.TaskBar.done('Grouped ' + this._selected.length + ' objects');
    },

    ungroup: function(group) {
      if (!group || !group.isGroup) return;
      while (group.children.length > 0) {
        var child = group.children[0];
        group.remove(child);
        group.parent.add(child);
      }
      group.parent.remove(group);
      if (window.TaskBar) window.TaskBar.done('Ungrouped');
    }
  };

  // ═══════════════════════════════════════════ N3: LIGHT EDITOR ═════════════════════════════════════════════
  function showLightEditor() {
    if (!window.Panel || !window.Panel.create) return;
    window.Panel.create('lights', { icon:'💡', title:'LIGHT EDITOR', accent:'#ffaa44', width:360, height:400 });

    var lights = { directional:[], ambient:[], point:[], spot:[] };
    if (typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) {
        if (o.isDirectionalLight) lights.directional.push(o);
        if (o.isAmbientLight) lights.ambient.push(o);
        if (o.isPointLight) lights.point.push(o);
        if (o.isSpotLight) lights.spot.push(o);
      });
    }

    var html = '<div style=color:#ffaa44;font-size:12px;font-weight:600;>💡 LIGHTS</div>';
    
    // Ambient
    html += '<div style=color:#888;font-size:9px;margin-top:8px;>Ambient</div>';
    lights.ambient.forEach(function(l, i) {
      html += '<div style=display:flex;align-items:center;gap:6px;margin:4px 0;>' +
        '<span style=color:#ccc;font-size:8px;>#'+(i+1)+'</span>' +
        '<input type=range min=0 max=3 step=0.1 value='+l.intensity+' oninput="this.nextSibling.textContent=parseFloat(this.value).toFixed(1);l.intensity=parseFloat(this.value)" style=flex:1;>' +
        '<span style=color:#888;font-size:8px;>'+l.intensity.toFixed(1)+'</span></div>';
    });

    // Directional
    html += '<div style=color:#888;font-size:9px;margin-top:8px;>Directional</div>';
    lights.directional.forEach(function(l, i) {
      html += '<div style=display:flex;align-items:center;gap:6px;margin:4px 0;>' +
        '<span style=color:#ccc;font-size:8px;>#'+(i+1)+' Int:</span>' +
        '<input type=range min=0 max=2 step=0.1 value='+l.intensity+' oninput="this.nextSibling.textContent=parseFloat(this.value).toFixed(1);l.intensity=parseFloat(this.value)" style=flex:1;>' +
        '<span style=color:#888;font-size:8px;>'+l.intensity.toFixed(1)+'</span></div>';
    });

    html += '<div style=color:#555;font-size:7px;margin-top:8px;>' + (lights.ambient.length+lights.directional.length+lights.point.length+lights.spot.length) + ' lights found</div>';
    window.Panel.setContent('lights', html);
    window.Panel.toggle('lights');
  }

  // ═══════════════════════════════════════════ N4: MATERIAL PAINTER ═════════════════════════════════════════
  var Painter = {
    _color: 0x7170ff, _active: false,

    start: function(color) {
      this._color = color || 0x7170ff;
      this._active = true;
      if (typeof builderScene !== 'undefined' && builderScene && builderScene._painterHooked) return;
      if (typeof builderScene !== 'undefined' && builderScene) builderScene._painterHooked = true;

      // Hook into existing raycaster/click handler
      var canvas = typeof builderRenderer !== 'undefined' && builderRenderer ? builderRenderer.domElement : document.querySelector('canvas');
      if (canvas) {
        canvas.style.cursor = 'crosshair';
        var self = this;
        canvas._paintHandler = function(e) {
          if (!self._active || typeof THREE === 'undefined') return;
          var mouse = new THREE.Vector2((e.clientX/window.innerWidth)*2-1, -(e.clientY/window.innerHeight)*2+1);
          var rc = new THREE.Raycaster();
          rc.setFromCamera(mouse, typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);
          if (typeof builderScene !== 'undefined' && builderScene) {
            var hits = rc.intersectObjects(builderScene.children, true);
            if (hits.length > 0 && hits[0].object.material) {
              if (hits[0].object.material.color) hits[0].object.material.color.setHex(self._color);
              if (window.TaskBar) window.TaskBar.done('Painted #' + self._color.toString(16));
            }
          }
        };
        canvas.addEventListener('click', canvas._paintHandler);
      }
    },

    stop: function() {
      this._active = false;
      var canvas = typeof builderRenderer !== 'undefined' && builderRenderer ? builderRenderer.domElement : document.querySelector('canvas');
      if (canvas) {
        canvas.style.cursor = '';
        if (canvas._paintHandler) canvas.removeEventListener('click', canvas._paintHandler);
      }
    }
  };

  // ═══════════════════════════════════════════ N5: SCENE MINIMAP ════════════════════════════════════════════
  function createMinimap() {
    if (document.getElementById('scene-minimap')) return;
    var container = document.createElement('div');
    container.id = 'scene-minimap';
    container.style.cssText = 'position:fixed;bottom:16px;right:16px;width:150px;height:150px;border-radius:50%;overflow:hidden;border:1px solid rgba(113,112,255,0.3);z-index:99990;background:rgba(5,5,10,0.8);opacity:0.6;transition:opacity 0.3s;cursor:pointer;';
    container.onmouseenter = function() { this.style.opacity = '1'; };
    container.onmouseleave = function() { this.style.opacity = '0.6'; };
    container.title = 'Scene minimap — click to toggle';
    document.body.appendChild(container);

    var miniCanvas = document.createElement('canvas');
    miniCanvas.width = 150; miniCanvas.height = 150;
    container.appendChild(miniCanvas);
    var ctx = miniCanvas.getContext('2d');

    // Minimap render loop
    function renderMinimap() {
      if (typeof builderScene === 'undefined' || !builderScene || typeof builderCamera === 'undefined' || !builderCamera) { requestAnimationFrame(renderMinimap); return; }

      ctx.fillStyle = 'rgba(5,5,10,0.6)';
      ctx.fillRect(0, 0, 150, 150);

      // Draw objects as dots
      var camPos = builderCamera.position;
      var scale = 5; // world units to pixels
      var cx = 75, cy = 75;

      builderScene.traverse(function(o) {
        if (!o.isMesh && !o.isLight && !o.isGroup) return;
        var dx = (o.position.x - camPos.x) * scale;
        var dz = (o.position.z - camPos.z) * scale;
        var px = cx + dx, py = cy + dz;
        if (px < -20 || px > 170 || py < -20 || py > 170) return;

        ctx.fillStyle = o.isLight ? '#ffaa44' : o.isGroup ? '#888' : '#7170ff';
        ctx.beginPath();
        ctx.arc(px, py, o.isLight ? 2.5 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Camera as triangle
      ctx.fillStyle = '#00bcd4';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx - 4, cy + 4);
      ctx.lineTo(cx + 4, cy + 4);
      ctx.fill();

      requestAnimationFrame(renderMinimap);
    }
    requestAnimationFrame(renderMinimap);

    // Click to toggle
    container.onclick = function() { this.style.display = this.style.display === 'none' ? 'block' : 'none'; };
  }

  // ═══════════════════════════════════════════ KEYBOARD + INIT ══════════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.ctrlKey && e.key === 's') { e.preventDefault(); SceneIO.save('QuickSave ' + new Date().toLocaleTimeString()); }
    if (e.ctrlKey && e.key === 'g') { e.preventDefault(); Grouper.group(); }
    if (e.ctrlKey && e.key === 'a' && !e.shiftKey) { e.preventDefault(); Grouper.selectAll(); }
    if (e.key === 'Escape') { Grouper.clearSelection(); Painter.stop(); }
  });

  // Init minimap
  createMinimap();

  window.SceneIO = SceneIO;
  window.Grouper = Grouper;
  window._showLightEditor = showLightEditor;
  window.Painter = Painter;

  console.log('[N1-N5] SceneIO + Grouper + Light Editor + Painter + Minimap loaded');
  console.log('  Ctrl+S: save | Ctrl+G: group | Ctrl+A: select all | Esc: clear');
})();
