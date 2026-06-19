// ═══ S1-S5: OBJECT ALIGNER + BILLBOARD TOGGLE + SCENE NOTES + QUICK TELEPORT + GRID EDITOR ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ S1: OBJECT ALIGNER ══════════════════════════════════════════
  var Aligner = {
    alignX: function(objects) {
      var avg = 0; objects.forEach(function(o) { avg += o.position.x; }); avg /= objects.length;
      objects.forEach(function(o) { o.position.x = avg; });
      if (window.TaskBar) window.TaskBar.done('Aligned X');
    },
    alignY: function(objects) {
      var avg = 0; objects.forEach(function(o) { avg += o.position.y; }); avg /= objects.length;
      objects.forEach(function(o) { o.position.y = avg; });
      if (window.TaskBar) window.TaskBar.done('Aligned Y');
    },
    distributeX: function(objects) {
      if (objects.length < 2) return;
      objects.sort(function(a, b) { return a.position.x - b.position.x; });
      var min = objects[0].position.x, max = objects[objects.length-1].position.x;
      objects.forEach(function(o, i) { o.position.x = min + (max - min) * i / (objects.length - 1); });
      if (window.TaskBar) window.TaskBar.done('Distributed X');
    },
    grid: function(objects, cols) {
      cols = cols || Math.ceil(Math.sqrt(objects.length));
      objects.forEach(function(o, i) {
        o.position.x = (i % cols) * 2;
        o.position.z = Math.floor(i / cols) * 2;
      });
      if (window.TaskBar) window.TaskBar.done('Grid layout');
    }
  };

  // ═══════════════════════════════════════════ S2: BILLBOARD TOGGLE ════════════════════════════════════════
  var Billboards = {
    _visible: true,
    toggle: function() {
      this._visible = !this._visible;
      if (typeof builderScene === 'undefined' || !builderScene) return;
      builderScene.traverse(function(o) {
        if (o.isSprite) o.visible = Billboards._visible;
      });
      if (window.TaskBar) window.TaskBar.done('Billboards: ' + (this._visible ? 'ON' : 'OFF'));
    },
    setSize: function(size) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      builderScene.traverse(function(o) {
        if (o.isSprite) o.scale.setScalar(size || 1);
      });
    },
    setOpacity: function(op) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      builderScene.traverse(function(o) {
        if (o.isSprite && o.material) o.material.opacity = op || 0.9;
      });
    }
  };

  // ═══════════════════════════════════════════ S3: SCENE NOTES PANEL ════════════════════════════════════════
  var SceneNotes = {
    _notes: {},
    add: function(key, text) { this._notes[key] = text; this.save(); if (window.TaskBar) window.TaskBar.done('Note saved'); },
    get: function(key) { return this._notes[key]; },
    save: function() { try { localStorage.setItem('scape-notes-v2', JSON.stringify(this._notes)); } catch(e) {} },
    load: function() { try { this._notes = JSON.parse(localStorage.getItem('scape-notes-v2')||'{}'); } catch(e) { this._notes = {}; } },

    panel: function() {
      if (!window.Panel || !window.Panel.create) return;
      this.load();
      window.Panel.create('notes', { icon:'📝', title:'SCENE NOTES', accent:'#ffaa44', width:360, height:400 });
      var h = '<div style=color:#ffaa44;font-size:12px;font-weight:600;margin-bottom:8px;>📝 SCENE NOTES</div>';
      h += '<input class=scape-input id=note-key style=width:100%;margin-bottom:4px; placeholder="Note title">';
      h += '<textarea class=scape-input id=note-text style=width:100%;height:100px;resize:none; placeholder="Note content"></textarea>';
      h += '<button class=scape-btn green style=font-size:8px;margin:4px 0; onclick="SceneNotes.add(document.getElementById(\"note-key\").value,document.getElementById(\"note-text\").value);SceneNotes.panel();">💾 Save</button>';
      h += '<div style=max-height:180px;overflow-y:auto;margin-top:8px;>';
      var self = this;
      Object.keys(this._notes).forEach(function(k) {
        h += '<div style=padding:4px;margin:2px 0;background:rgba(255,255,255,0.02);border-radius:6px;font-size:8px;><span style=color:#d4af37;>' + k + '</span><br><span style=color:#888;>' + self._notes[k].slice(0,80) + '</span></div>';
      });
      h += '</div>';
      window.Panel.setContent('notes', h);
      window.Panel.toggle('notes');
    }
  };
  SceneNotes.load();

  // ═══════════════════════════════════════════ S4: QUICK TELEPORT ═══════════════════════════════════════════
  var Teleport = {
    _points: {},

    set: function(name, pos) {
      this._points[name] = pos ? [pos.x, pos.y, pos.z] : (typeof builderCamera !== 'undefined' && builderCamera ? [builderCamera.position.x, builderCamera.position.y, builderCamera.position.z] : [0,2,5]);
      try { localStorage.setItem('scape-teleports', JSON.stringify(this._points)); } catch(e) {}
      if (window.TaskBar) window.TaskBar.done('Point saved: ' + name);
    },

    go: function(name) {
      var p = this._points[name];
      if (!p || typeof builderCamera === 'undefined' || !builderCamera) return;
      builderCamera.position.set(p[0], p[1], p[2]);
      if (window.TaskBar) window.TaskBar.done('Teleported: ' + name);
    },

    load: function() { try { this._points = JSON.parse(localStorage.getItem('scape-teleports')||'{}'); } catch(e) { this._points = {}; } },

    panel: function() {
      if (!window.Panel || !window.Panel.create) return;
      this.load();
      window.Panel.create('teleport', { icon:'🌀', title:'TELEPORT', accent:'#00bcd4', width:300, height:340 });
      var h = '<div style=color:#00bcd4;font-size:12px;font-weight:600;margin-bottom:8px;>🌀 QUICK TELEPORT</div>';
      var self = this;
      Object.keys(this._points).forEach(function(k) {
        var p = self._points[k];
        h += '<div style=padding:6px;margin:2px 0;background:rgba(255,255,255,0.02);border-radius:6px;cursor:pointer;font-size:9px;display:flex;justify-content:space-between; onclick="Teleport.go(\''+k+'\')"><span style=color:#ccc;>'+k+'</span><span style=color:#555;>'+p[0].toFixed(1)+','+p[1].toFixed(1)+','+p[2].toFixed(1)+'</span></div>';
      });
      h += '<button class=scape-btn style=font-size:8px;margin-top:6px; onclick="Teleport.set(prompt(\"Name:\"));Teleport.panel();">📍 Save Current</button>';
      window.Panel.setContent('teleport', h);
      window.Panel.toggle('teleport');
    }
  };
  Teleport.load();

  // ═══════════════════════════════════════════ S5: GRID EDITOR ══════════════════════════════════════════════
  var GridEditor = {
    _grid: null, _size: 20, _divisions: 20,

    show: function(size, divisions) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      if (this._grid) builderScene.remove(this._grid);
      this._size = size || this._size;
      this._divisions = divisions || this._divisions;
      this._grid = new THREE.GridHelper(this._size, this._divisions, 0x333355, 0x111122);
      this._grid.name = 'editable-grid';
      builderScene.add(this._grid);
      if (window.TaskBar) window.TaskBar.done('Grid: ' + this._size + 'm');
    },

    hide: function() {
      if (this._grid && typeof builderScene !== 'undefined' && builderScene) { builderScene.remove(this._grid); this._grid = null; }
      if (window.TaskBar) window.TaskBar.done('Grid: OFF');
    },

    toggle: function() { this._grid ? this.hide() : this.show(); },

    panel: function() {
      if (!window.Panel || !window.Panel.create) return;
      window.Panel.create('gridedit', { icon:'📐', title:'GRID EDITOR', accent:'#888', width:300, height:200 });
      var h = '<div style=color:#888;font-size:12px;font-weight:600;margin-bottom:8px;>📐 GRID EDITOR</div>';
      h += '<div><span style=color:#888;font-size:8px;>Size: '+this._size+'m</span><input type=range min=5 max=100 step=5 value='+this._size+' oninput="GridEditor.show(parseInt(this.value));GridEditor.panel();" style=width:100%></div>';
      h += '<div><span style=color:#888;font-size:8px;>Divisions: '+this._divisions+'</span><input type=range min=5 max=100 step=5 value='+this._divisions+' oninput="GridEditor.show(GridEditor._size,parseInt(this.value));GridEditor.panel();" style=width:100%></div>';
      h += '<button class=scape-btn style=font-size:8px;margin-top:4px; onclick="GridEditor.hide();GridEditor.panel();">🗑 Hide Grid</button>';
      window.Panel.setContent('gridedit', h);
      window.Panel.toggle('gridedit');
    }
  };

  // ═══════════════════════════════════════════ KEYBOARD + INIT ══════════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.key === 'T' && !e.ctrlKey) { e.preventDefault(); Teleport.panel(); }
    if (e.key === 'B' && !e.ctrlKey && !e.metaKey) { Billboards.toggle(); }
  });

  window.Aligner = Aligner;
  window.Billboards = Billboards;
  window.SceneNotes = SceneNotes;
  window.Teleport = Teleport;
  window.GridEditor = GridEditor;
  window._showSceneNotes = function() { SceneNotes.panel(); };
  window._showTeleport = function() { Teleport.panel(); };

  console.log('[S1-S5] Aligner + Billboards + Notes + Teleport + GridEditor loaded');
  console.log('  Press T: teleport · Press B: billboards');
})();
