// ═══ Q1-Q5: RADIAL MENU + MATERIAL LIBRARY + ANIMATION + CURSORS + EXPORT ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ Q1: ENHANCED RADIAL MENU ════════════════════════════════════
  var Radial = {
    _items: [],
    _shown: false,

    show: function(x, y, items) {
      this.hide();
      this._items = items || [
        { icon:'💬', label:'Chat', color:'#55bb77', fn:function(){if(window._showChat)window._showChat();} },
        { icon:'🔍', label:'Inspect', color:'#00bcd4', fn:function(){if(window._showInspector)window._showInspector();} },
        { icon:'🤖', label:'Builder', color:'#7170ff', fn:function(){if(window.AIBuilder)window.AIBuilder.show();} },
        { icon:'📷', label:'Camera', color:'#ffaa44', fn:function(){if(window._showCameraPanel)window._showCameraPanel();} },
        { icon:'🧹', label:'Organize', color:'#ff5577', fn:function(){if(window.UIField)window.UIField.organize();} },
        { icon:'📸', label:'Screenshot', color:'#d4af37', fn:function(){window._screenshot();} },
        { icon:'🧊', label:'Spawn', color:'#44ddff', fn:function(){if(window.Spawner)window.Spawner.spawnPalette();} },
        { icon:'✖', label:'Close', color:'#555', fn:function(){Radial.hide();} },
      ];

      var self = this;
      this._items.forEach(function(item, i) {
        var angle = (i / self._items.length) * Math.PI * 2 - Math.PI / 2;
        var r = 90;
        var btn = document.createElement('button');
        btn.textContent = item.icon;
        btn.title = item.label;
        btn.style.cssText = 'position:fixed;left:'+(x+Math.cos(angle)*r-22)+'px;top:'+(y+Math.sin(angle)*r-22)+'px;width:44px;height:44px;border-radius:50%;padding:0;font-size:16px;z-index:100005;background:rgba(5,5,10,0.95);border:1px solid '+item.color+'30;color:#ccc;cursor:pointer;transition:all 0.15s;';
        btn.onmouseenter = function() { this.style.background = item.color+'20'; this.style.transform = 'scale(1.1)'; };
        btn.onmouseleave = function() { this.style.background = 'rgba(5,5,10,0.95)'; this.style.transform = 'scale(1)'; };
        btn.onclick = function() { item.fn(); self.hide(); };
        btn.className = 'radial-item';
        document.body.appendChild(btn);
      });

      // Center dot
      var center = document.createElement('div');
      center.className = 'radial-item';
      center.style.cssText = 'position:fixed;left:'+(x-8)+'px;top:'+(y-8)+'px;width:16px;height:16px;border-radius:50%;background:#7170ff;z-index:100006;pointer-events:none;';
      document.body.appendChild(center);
      this._shown = true;

      // Click outside to dismiss
      var self = this;
      setTimeout(function() {
        document.addEventListener('click', function dismiss(e) {
          if (!e.target.closest('.radial-item')) { self.hide(); document.removeEventListener('click', dismiss); }
        });
      }, 100);
    },

    hide: function() {
      document.querySelectorAll('.radial-item').forEach(function(el) { el.remove(); });
      this._shown = false;
    }
  };

  // Right-click anywhere to open radial
  document.addEventListener('contextmenu', function(e) {
    if (e.target.closest('.scape-ui, .scape-btn, .scape-tab, input, textarea')) return;
    e.preventDefault();
    Radial.show(e.clientX, e.clientY);
  });

  // ═══════════════════════════════════════════ Q2: MATERIAL LIBRARY ═════════════════════════════════════════
  var MaterialLib = {
    _presets: {
      'Gold': { color:0xd4af37, roughness:0.2, metalness:0.8 },
      'Silver': { color:0xcccccc, roughness:0.15, metalness:0.9 },
      'Copper': { color:0xc07030, roughness:0.25, metalness:0.7 },
      'Neon': { color:0x7170ff, roughness:0.1, metalness:0, emissive:0x7170ff, emissiveIntensity:0.5 },
      'Glass': { color:0xffffff, roughness:0.05, metalness:0, transparent:true, opacity:0.4 },
      'Matte': { color:0x888888, roughness:1.0, metalness:0 },
      'Chrome': { color:0xeeeeff, roughness:0.05, metalness:1.0 },
      'Glow': { color:0x44ff88, roughness:0.1, metalness:0, emissive:0x44ff88, emissiveIntensity:0.8 },
    },
    _saved: [],

    load: function() { try { this._saved = JSON.parse(localStorage.getItem('scape-materials')||'[]'); } catch(e) { this._saved = []; } },

    apply: function(mesh, presetName) {
      var cfg = this._presets[presetName];
      if (!cfg || !mesh || !mesh.material) return;
      Object.keys(cfg).forEach(function(k) {
        if (mesh.material[k] !== undefined && k !== 'emissive') mesh.material[k] = cfg[k];
      });
      if (cfg.emissive && mesh.material.emissive) mesh.material.emissive.setHex(cfg.emissive);
      if (cfg.emissiveIntensity !== undefined) mesh.material.emissiveIntensity = cfg.emissiveIntensity;
      mesh.material.needsUpdate = true;
      if (window.TaskBar) window.TaskBar.done('Material: ' + presetName);
    },

    save: function(mesh, name) {
      if (!mesh || !mesh.material) return;
      var m = mesh.material;
      var cfg = { color: m.color ? m.color.getHex() : 0, roughness: m.roughness||0, metalness: m.metalness||0 };
      if (m.emissive) cfg.emissive = m.emissive.getHex();
      cfg.emissiveIntensity = m.emissiveIntensity || 0;
      this._presets[name] = cfg;
      this._saved.push(name);
      try { localStorage.setItem('scape-materials', JSON.stringify(this._saved)); } catch(e) {}
      if (window.TaskBar) window.TaskBar.done('Saved material: ' + name);
    },

    panel: function() {
      if (!window.Panel || !window.Panel.create) return;
      window.Panel.create('materials', { icon:'🎨', title:'MATERIALS', accent:'#d4af37', width:360, height:380 });
      var h = '<div style=color:#d4af37;font-size:12px;font-weight:600;margin-bottom:8px;>🎨 MATERIAL LIBRARY</div>';
      h += '<div style=display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;>';
      var self = this;
      Object.keys(this._presets).forEach(function(name) {
        var c = '#' + self._presets[name].color.toString(16).padStart(6,'0');
        h += '<button class=scape-btn style=padding:8px;font-size:9px;text-align:center; onclick="var obj=(typeof builderScene!==\"undefined\"?builderScene:null);if(obj){obj.traverse(function(o){if(o.isMesh&&o.material&&o.material.color&&window.MaterialLib)window.MaterialLib.apply(o,\''+name+'\');});MaterialLib.panel();}"><div style=width:20px;height:20px;border-radius:50%;background:'+c+';margin:0 auto 4px;border:1px solid rgba(255,255,255,0.15);></div>'+name+'</button>';
      });
      h += '</div>';
      h += '<div style=color:#555;font-size:7px;margin-top:8px;>Click a material to apply to ALL meshes</div>';
      window.Panel.setContent('materials', h);
      window.Panel.toggle('materials');
    }
  };
  MaterialLib.load();

  // ═══════════════════════════════════════════ Q3: ANIMATION TIMELINE SCRUB ════════════════════════════════
  var AnimTimeline = {
    _objects: {}, _animations: {}, _playing: false, _time: 0, _duration: 5,

    addObject: function(obj) {
      if (!obj || !obj.uuid) return;
      this._objects[obj.uuid] = { obj:obj, pos:[], rot:[], scl:[] };
      if (window.TaskBar) window.TaskBar.done('Object added to timeline');
    },

    recordFrame: function() {
      var self = this;
      Object.keys(this._objects).forEach(function(uuid) {
        var o = self._objects[uuid];
        if (!o.obj) return;
        o.pos.push([o.obj.position.x, o.obj.position.y, o.obj.position.z]);
        o.rot.push([o.obj.rotation.x, o.obj.rotation.y, o.obj.rotation.z]);
        o.scl.push([o.obj.scale.x, o.obj.scale.y, o.obj.scale.z]);
      });
      this._time += 0.1;
    },

    play: function() {
      if (this._playing) return;
      this._playing = true;
      var self = this;
      var startTime = Date.now();

      function loop() {
        if (!self._playing) return;
        var t = (Date.now() - startTime) / 1000 / self._duration;
        if (t >= 1) { self._playing = false; return; }

        Object.keys(self._objects).forEach(function(uuid) {
          var o = self._objects[uuid];
          if (!o.obj || o.pos.length < 2) return;
          var frame = Math.floor(t * (o.pos.length - 1));
          var next = Math.min(frame + 1, o.pos.length - 1);
          var frac = t * (o.pos.length - 1) - frame;

          o.obj.position.lerpVectors(
            new THREE.Vector3(o.pos[frame][0], o.pos[frame][1], o.pos[frame][2]),
            new THREE.Vector3(o.pos[next][0], o.pos[next][1], o.pos[next][2]),
            frac
          );
        });

        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
      if (window.TaskBar) window.TaskBar.done('Animation playing (' + this._duration + 's)');
    },

    stop: function() { this._playing = false; },
    clear: function() { this._objects = {}; this._time = 0; }

    // ═══════════════════════════════════════════ Q4: COLLABORATION CURSORS ══════════════════════════════════
  };
  var CollabCursors = {
    _cursors: {}, _container: null,

    init: function() {
      this._container = document.createElement('div');
      this._container.id = 'collab-cursors';
      this._container.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99989;';
      document.body.appendChild(this._container);
    },

    update: function(playerId, x, y, name, color) {
      if (!this._container) this.init();
      if (!this._cursors[playerId]) {
        var el = document.createElement('div');
        el.style.cssText = 'position:absolute;transition:left 0.15s,top 0.15s;';
        el.innerHTML = '<div style=width:12px;height:12px;border-radius:50%;background:'+(color||'#7170ff')+';opacity:0.8;></div><div style=color:'+(color||'#7170ff')+';font-size:7px;font-family:monospace;>'+name+'</div>';
        this._container.appendChild(el);
        this._cursors[playerId] = el;
      }
      this._cursors[playerId].style.left = x + 'px';
      this._cursors[playerId].style.top = y + 'px';
    },

    remove: function(playerId) {
      if (this._cursors[playerId]) {
        this._cursors[playerId].remove();
        delete this._cursors[playerId];
      }
    }
  };

  // Simulate other players moving cursors (demo)
  setTimeout(function() {
    var names = ['Player2', 'Guest3', 'Viewer4'];
    var colors = ['#55bb77', '#ffaa44', '#b388ff'];
    setInterval(function() {
      names.forEach(function(name, i) {
        CollabCursors.update(name, Math.random()*window.innerWidth, Math.random()*window.innerHeight, name, colors[i]);
      });
    }, 2000);
  }, 10000);

  // ═══════════════════════════════════════════ Q5: EXPORT TO GIF/MP4 ════════════════════════════════════════
  var Exporter = {
    _recording: false, _frames: [], _fps: 15,

    startRecord: function(fps) {
      this._fps = fps || 15;
      this._recording = true;
      this._frames = [];
      var self = this;
      var canvas = typeof builderRenderer !== 'undefined' && builderRenderer ? builderRenderer.domElement : document.querySelector('canvas:not([id*=gaussian])');
      if (!canvas) return;

      function capture() {
        if (!self._recording) return;
        self._frames.push(canvas.toDataURL('image/jpeg', 0.8));
        if (self._frames.length > 100) self.stopRecord();
        setTimeout(capture, 1000 / self._fps);
      }
      capture();
      if (window.TaskBar) window.TaskBar.doing('Recording...');
    },

    stopRecord: function() {
      this._recording = false;
      if (window.TaskBar) window.TaskBar.done('Recorded ' + this._frames.length + ' frames');
      this.downloadGIF();
    },

    downloadGIF: function() {
      // Simple sequential image download (GIF would need a library)
      if (this._frames.length === 0) return;
      var link = document.createElement('a');
      link.download = 'scape_' + this._frames.length + 'frames.png';
      link.href = this._frames[0];
      link.click();
      if (window.TaskBar) window.TaskBar.done('Exported frame (full GIF needs gif.js library)');
    }
  };

  // ═══════════════════════════════════════════ KEYBOARD + INIT ══════════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.key === 'R' && !e.ctrlKey && !window.PirateRadio) { Radial.show(e.clientX || window.innerWidth/2, e.clientY || window.innerHeight/2); }
    if (e.ctrlKey && e.key === 'm') { e.preventDefault(); if (window.MaterialLib) window.MaterialLib.panel(); }
    if (e.ctrlKey && e.shiftKey && e.key === 'R') { e.preventDefault(); Exporter._recording ? Exporter.stopRecord() : Exporter.startRecord(10); }
  });

  window.Radial = Radial;
  window.MaterialLib = MaterialLib;
  window.AnimTimeline = AnimTimeline;
  window.CollabCursors = CollabCursors;
  window.Exporter = Exporter;

  console.log('[Q1-Q5] Radial + Materials + Animation + Cursors + Export loaded');
  console.log('  Right-click: radial menu · Ctrl+M: materials · Ctrl+Shift+R: record');
})();
