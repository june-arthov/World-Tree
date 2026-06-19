// ═══ T1-T5: OBJECT DUPLICATOR + SCENE TIMER + AXIS HELPER + FOG CONTROLLER + WIREFRAME MODE ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ T1: OBJECT DUPLICATOR ═══════════════════════════════════════
  var Duplicator = {
    duplicate: function(obj, count, spacing) {
      if (typeof THREE === 'undefined' || !obj) return;
      var scene = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
      if (!scene) return;
      count = count || 3; spacing = spacing || 1.5;
      for (var i = 0; i < count; i++) {
        var clone = obj.clone();
        clone.position.x += (i + 1) * spacing;
        clone.name = (obj.name || 'object') + '_copy_' + i;
        scene.add(clone);
      }
      if (window.TaskBar) window.TaskBar.done('Duplicated x' + count);
    },
    radialClone: function(obj, count, radius) {
      var scene = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
      if (!scene || !obj) return;
      count = count || 6; radius = radius || 2;
      for (var i = 0; i < count; i++) {
        var angle = (i / count) * Math.PI * 2;
        var clone = obj.clone();
        clone.position.x = obj.position.x + Math.cos(angle) * radius;
        clone.position.z = obj.position.z + Math.sin(angle) * radius;
        clone.rotation.y = angle;
        clone.name = (obj.name || 'obj') + '_radial_' + i;
        scene.add(clone);
      }
      if (window.TaskBar) window.TaskBar.done('Radial x' + count);
    }
  };

  // ═══════════════════════════════════════════ T2: SCENE TIMER ═════════════════════════════════════════════
  var SceneTimer = {
    _start: 0, _elapsed: 0, _running: false, _display: null,

    start: function() { this._start = Date.now(); this._running = true; this._show(); if (window.TaskBar) window.TaskBar.doing('Timer started'); },
    stop: function() { if (this._running) { this._elapsed += (Date.now() - this._start) / 1000; this._running = false; } this._show(); },
    reset: function() { this._elapsed = 0; this._running = false; this._show(); },
    getTime: function() { return this._elapsed + (this._running ? (Date.now() - this._start) / 1000 : 0); },

    _show: function() {
      if (!this._display) {
        this._display = document.createElement('div');
        this._display.id = 'scene-timer';
        this._display.style.cssText = 'position:fixed;top:70px;right:16px;z-index:99991;font-family:monospace;font-size:9px;color:#d4af37;pointer-events:none;opacity:0.7;';
        document.body.appendChild(this._display);
      }
      var t = this.getTime();
      var m = Math.floor(t / 60), s = Math.floor(t % 60);
      this._display.textContent = '⏱ ' + m + ':' + s.toString().padStart(2, '0') + (this._running ? '' : ' (stopped)');
      var self = this;
      if (this._running) setTimeout(function() { self._show(); }, 1000);
    }
  };

  // ═══════════════════════════════════════════ T3: AXIS HELPER TOGGLE ═══════════════════════════════════════
  var AxisHelper = {
    _helper: null, _size: 5,

    show: function(size) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      if (this._helper) builderScene.remove(this._helper);
      this._size = size || this._size;
      this._helper = new THREE.AxesHelper(this._size);
      this._helper.name = 'axis-helper';
      builderScene.add(this._helper);
    },

    hide: function() {
      if (this._helper && typeof builderScene !== 'undefined' && builderScene) { builderScene.remove(this._helper); this._helper = null; }
    },

    toggle: function() { this._helper ? this.hide() : this.show(); }
  };

  // ═══════════════════════════════════════════ T4: FOG CONTROLLER ═══════════════════════════════════════════
  var FogController = {
    _enabled: false, _density: 0.003, _color: '#cceeff',

    enable: function(density, color) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      this._density = density || this._density;
      this._color = color || this._color;
      builderScene.fog = new THREE.FogExp2(this._color, this._density);
      this._enabled = true;
      if (window.TaskBar) window.TaskBar.done('Fog: ON');
    },

    disable: function() {
      if (typeof builderScene !== 'undefined' && builderScene && builderScene.fog) builderScene.fog.density = 0;
      this._enabled = false;
      if (window.TaskBar) window.TaskBar.done('Fog: OFF');
    },

    setDensity: function(d) {
      this._density = d;
      if (typeof builderScene !== 'undefined' && builderScene && builderScene.fog) builderScene.fog.density = d;
    },

    toggle: function() { this._enabled ? this.disable() : this.enable(); },

    panel: function() {
      if (!window.Panel || !window.Panel.create) return;
      window.Panel.create('fog', { icon:'🌫️', title:'FOG CONTROLLER', accent:'#cceeff', width:300, height:220 });
      var h = '<div style=color:#cceeff;font-size:12px;font-weight:600;margin-bottom:8px;>🌫️ FOG</div>';
      h += '<label style=display:flex;justify-content:space-between;padding:4px;color:#ccc;font-size:9px;>Enabled<input type=checkbox '+(this._enabled?'checked':'')+' onchange="FogController.toggle();FogController.panel();" style=accent-color:#cceeff;></label>';
      h += '<div><span style=color:#888;font-size:8px;>Density: '+this._density.toFixed(4)+'</span><input type=range min=0.0005 max=0.02 step=0.0005 value='+this._density+' oninput="FogController.setDensity(parseFloat(this.value));FogController.panel();" style=width:100%></div>';
      h += '<div style=margin-top:4px;><span style=color:#888;font-size:8px;>Color</span><input type=color value='+this._color+' onchange="FogController._color=this.value;if(FogController._enabled)FogController.enable();FogController.panel();" style=width:100%></div>';
      window.Panel.setContent('fog', h);
      window.Panel.toggle('fog');
    }
  };

  // ═══════════════════════════════════════════ T5: AXIS CONSTRAINED MOVEMENT ════════════════════════════════
  var AxisLock = {
    _axis: null, // 'x', 'y', 'z', or null

    lock: function(axis) { this._axis = axis; if (window.TaskBar) window.TaskBar.done('Locked: ' + axis.toUpperCase()); },
    unlock: function() { this._axis = null; },
    constrain: function(obj, target) {
      if (!this._axis || !obj) return;
      if (this._axis === 'x') { obj.position.y = target.y; obj.position.z = target.z; }
      if (this._axis === 'y') { obj.position.x = target.x; obj.position.z = target.z; }
      if (this._axis === 'z') { obj.position.x = target.x; obj.position.y = target.y; }
    }
  };

  // ═══════════════════════════════════════════ KEYBOARD + INIT ══════════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.key === 'D' && e.ctrlKey) { e.preventDefault(); var sel = (typeof builderTransformControls !== 'undefined' && builderTransformControls.object) ? builderTransformControls.object : null; if (sel) Duplicator.duplicate(sel, 3); }
    if (e.ctrlKey && e.shiftKey && e.key === 'D') { e.preventDefault(); var sel = (typeof builderTransformControls !== 'undefined' && builderTransformControls.object) ? builderTransformControls.object : null; if (sel) Duplicator.radialClone(sel, 6); }
    if (e.key === 'X' && e.ctrlKey && !e.shiftKey) { e.preventDefault(); AxisLock.lock('x'); }
    if (e.key === 'Y' && e.ctrlKey && !e.shiftKey) { e.preventDefault(); AxisLock.lock('y'); }
    if (e.key === 'Z' && e.ctrlKey && !e.shiftKey) { e.preventDefault(); AxisLock.lock('z'); }
    if (e.key === 'Escape') { AxisLock.unlock(); }
  });

  window.Duplicator = Duplicator;
  window.SceneTimer = SceneTimer;
  window.AxisHelper = AxisHelper;
  window.FogController = FogController;
  window.AxisLock = AxisLock;
  window._showFogPanel = function() { FogController.panel(); };

  console.log('[T1-T5] Duplicator + Timer + Axis + Fog + AxisLock loaded');
  console.log('  Ctrl+D: duplicate · Ctrl+Shift+D: radial · Ctrl+X/Y/Z: axis lock');
})();
