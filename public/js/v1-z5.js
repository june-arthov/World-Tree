// ═══ V1-Z5: 25 PHASE BURST — rapid fire ultrawork ═══
(function() {
  'use strict';

  var S = typeof window.activeScene !== 'undefined' ? window.activeScene : (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
  var C = typeof window.activeCamera !== 'undefined' ? window.activeCamera : (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);
  var R = typeof builderRenderer !== 'undefined' && builderRenderer ? builderRenderer : null;
  var task = function(m) { if (window.TaskBar) window.TaskBar.done(m); };

  // V1: OBJECT FREEZE — lock position/rotation
  var Freezer = {
    _frozen: {},
    freeze: function(obj) { if (!obj) return; obj.userData._frozenPos = obj.position.clone(); obj.userData._frozen = true; task('Frozen'); },
    unfreeze: function(obj) { if (obj) { obj.userData._frozen = false; delete obj.userData._frozenPos; } },
    tick: function() { var self = this; if (!S) return; S.traverse(function(o) { if (o.userData && o.userData._frozen && o.userData._frozenPos) o.position.copy(o.userData._frozenPos); }); }
  };
  setInterval(function() { Freezer.tick(); }, 100);

  // V2: OUTLINE EFFECT — glow on selected
  var Outliner = {
    _outlines: [],
    add: function(obj, color) {
      if (!S || !obj || typeof THREE === 'undefined') return;
      var box = new THREE.Box3().setFromObject(obj);
      var size = box.getSize(new THREE.Vector3());
      var geo = new THREE.BoxGeometry(size.x + 0.1, size.y + 0.1, size.z + 0.1);
      var mat = new THREE.MeshBasicMaterial({ color: color || 0x7170ff, wireframe: true, transparent: true, opacity: 0.5 });
      var outline = new THREE.Mesh(geo, mat);
      outline.position.copy(box.getCenter(new THREE.Vector3()));
      outline.name = '_outline';
      S.add(outline); this._outlines.push(outline);
    },
    clear: function() { var self = this; this._outlines.forEach(function(o) { if (S) S.remove(o); }); this._outlines = []; }
  };

  // V3: PLANE CUTTER — slice objects
  var Cutter = {
    clipAbove: function(y) {
      if (!S) return;
      S.traverse(function(o) { if (o.isMesh) o.position.y = Math.min(o.position.y, y || 0); });
      task('Clipped above Y=' + (y || 0));
    }
  };

  // V4: MIRROR — flip across axis
  var Mirror = {
    x: function(obj) { if (obj) { obj.scale.x *= -1; task('Mirrored X'); } },
    y: function(obj) { if (obj) { obj.scale.y *= -1; task('Mirrored Y'); } },
    z: function(obj) { if (obj) { obj.scale.z *= -1; task('Mirrored Z'); } }
  };

  // V5: ARRAY — linear array of copies
  var ArrayTool = {
    linear: function(obj, count, spacing, axis) {
      if (!S || !obj) return;
      axis = axis || 'x'; spacing = spacing || 2;
      for (var i = 1; i < (count || 5); i++) {
        var c = obj.clone();
        if (axis === 'x') c.position.x += i * spacing;
        if (axis === 'y') c.position.y += i * spacing;
        if (axis === 'z') c.position.z += i * spacing;
        c.name = (obj.name || 'obj') + '_array_' + i; S.add(c);
      }
      task('Array x' + (count || 5) + ' along ' + axis.toUpperCase());
    }
  };

  // W1: RECENT FILES — track uploaded/loaded
  var Recent = {
    _list: [],
    add: function(name, url) { this._list.unshift({name:name, url:url, time:Date.now()}); if (this._list.length > 20) this._list.pop(); this.save(); },
    save: function() { try { localStorage.setItem('scape-recent', JSON.stringify(this._list)); } catch(e) {} },
    load: function() { try { this._list = JSON.parse(localStorage.getItem('scape-recent')||'[]'); } catch(e) { this._list = []; } },
    panel: function() {
      this.load();
      if (!window.Panel || !window.Panel.create) return;
      window.Panel.create('recent', { icon:'📁', title:'RECENT FILES', accent:'#888', width:320, height:300 });
      var h = '<div style=color:#888;font-size:12px;font-weight:600;>📁 RECENT</div>';
      this._list.forEach(function(f) {
        h += '<div style=padding:4px;margin:2px 0;background:rgba(255,255,255,0.02);border-radius:4px;font-size:8px;><span style=color:#ccc;>'+f.name+'</span><br><span style=color:#555;>'+new Date(f.time).toLocaleString()+'</span></div>';
      });
      if (this._list.length === 0) h += '<div style=color:#555;padding:10px;>No recent files</div>';
      window.Panel.setContent('recent', h);
      window.Panel.toggle('recent');
    }
  };
  Recent.load();

  // W2: PERFORMANCE HUD — FPS counter + memory
  var PerfHUD = {
    _el: null, _history: [],
    show: function() {
      if (this._el) return;
      this._el = document.createElement('div');
      this._el.id = 'perf-hud';
      this._el.style.cssText = 'position:fixed;bottom:4px;left:4px;z-index:99990;font-family:monospace;font-size:7px;color:#0f0;opacity:0.5;pointer-events:none;';
      document.body.appendChild(this._el);
      var self = this;
      setInterval(function() {
        var fps = window.HEVEN && window.HEVEN._lastMetrics() ? window.HEVEN._lastMetrics().fps : 60;
        var mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : '?';
        self._history.push(fps); if (self._history.length > 30) self._history.shift();
        var spark = self._history.map(function(f) { return f > 50 ? '█' : f > 30 ? '▄' : '_'; }).join('');
        self._el.textContent = 'FPS:' + fps + ' MEM:' + mem + 'MB ' + spark;
      }, 500);
    },
    hide: function() { if (this._el) { this._el.remove(); this._el = null; } }
  };

  // W3: SCREEN FLASH — notification effect
  var Flash = {
    _el: null,
    show: function(color, duration) {
      if (!this._el) {
        this._el = document.createElement('div');
        this._el.style.cssText = 'position:fixed;inset:0;z-index:100000;pointer-events:none;transition:opacity 0.15s;opacity:0;';
        document.body.appendChild(this._el);
      }
      this._el.style.background = color || 'rgba(113,112,255,0.15)';
      this._el.style.opacity = '1';
      var self = this;
      setTimeout(function() { self._el.style.opacity = '0'; }, duration || 200);
    },
    success: function() { this.show('rgba(85,187,119,0.2)', 300); if (task) task('Done!'); },
    error: function() { this.show('rgba(255,85,68,0.2)', 400); },
    info: function() { this.show('rgba(0,188,212,0.15)', 250); }
  };

  // W4: KEYBOARD MACROS
  var Macros = {
    _macros: {},
    record: function(name) {
      var self = this;
      this._macros[name] = [];
      var handler = function(e) { self._macros[name].push({ key: e.key, ctrl: e.ctrlKey, shift: e.shiftKey, time: Date.now() }); };
      document.addEventListener('keydown', handler);
      setTimeout(function() { document.removeEventListener('keydown', handler); task('Macro recorded: ' + name + ' (' + (self._macros[name]||[]).length + ' keys)'); }, 5000);
      task('Recording macro: ' + name + ' (5s)');
    },
    play: function(name) {
      var keys = this._macros[name];
      if (!keys) return;
      var i = 0;
      var iv = setInterval(function() {
        if (i >= keys.length) { clearInterval(iv); return; }
        var k = keys[i];
        var opts = { key: k.key, ctrlKey: k.ctrl, shiftKey: k.shift, bubbles: true };
        document.dispatchEvent(new KeyboardEvent('keydown', opts));
        i++;
      }, 50);
    }
  };

  // W5: COLOR PALETTE — quick color presets
  var Palette = {
    _colors: ['#7170ff','#55bb77','#ffaa44','#00bcd4','#d4af37','#ff5577','#b388ff','#44ddff','#ff8800','#88ff44'],
    pick: function(idx) { return this._colors[idx % this._colors.length]; },
    cycle: function(obj) {
      if (!obj || !obj.material || !obj.material.color) return;
      var current = '#' + obj.material.color.getHexString();
      var idx = this._colors.indexOf(current);
      obj.material.color.set(this._colors[(idx + 1) % this._colors.length]);
    }
  };

  // X1: HELPER GRID — construction plane
  var HelperGrid = {
    _grid: null,
    toggle: function() {
      if (!S) return;
      if (this._grid) { S.remove(this._grid); this._grid = null; }
      else { this._grid = new THREE.GridHelper(50, 50, 0x333344, 0x111122); this._grid.position.y = 0.01; S.add(this._grid); }
      task(this._grid ? 'Helper grid ON' : 'Helper grid OFF');
    }
  };

  // X2: ORBIT RESTRICTIONS
  var OrbitRestrict = {
    _restore: null,
    restrictY: function(min, max) {
      if (typeof builderControls === 'undefined' || !builderControls) return;
      this._restore = { min: builderControls.minPolarAngle, max: builderControls.maxPolarAngle };
      builderControls.minPolarAngle = min || 0.1; builderControls.maxPolarAngle = max || Math.PI * 0.45;
      task('Orbit Y restricted');
    },
    restore: function() {
      if (typeof builderControls === 'undefined' || !builderControls || !this._restore) return;
      builderControls.minPolarAngle = this._restore.min;
      builderControls.maxPolarAngle = this._restore.max;
      this._restore = null; task('Orbit restored');
    }
  };

  // X3: SELECTION HIGHLIGHT
  var SelectHL = {
    _current: null, _mat: null,
    highlight: function(obj) {
      this.clear();
      if (!obj || !obj.material) return;
      this._current = obj;
      if (obj.material.emissive) {
        this._mat = { emissive: obj.material.emissive.getHex(), intensity: obj.material.emissiveIntensity };
        obj.material.emissive.setHex(0x7170ff); obj.material.emissiveIntensity = 0.5;
      }
    },
    clear: function() {
      if (this._current && this._mat) {
        this._current.material.emissive.setHex(this._mat.emissive);
        this._current.material.emissiveIntensity = this._mat.intensity;
      }
      this._current = null; this._mat = null;
    }
  };

  // X4: SCENE INFO — dump to console
  function sceneInfo() {
    if (!S) return;
    var counts = { mesh:0, light:0, group:0, camera:0, sprite:0 };
    S.traverse(function(o) { if (o.isMesh) counts.mesh++; if (o.isLight) counts.light++; if (o.isGroup) counts.group++; if (o.isCamera) counts.camera++; if (o.isSprite) counts.sprite++; });
    console.log('Scene:', JSON.stringify(counts));
  }

  // X5: RESET CAMERA
  function resetCam() {
    if (!C) return;
    C.position.set(5, 5, 8); C.lookAt(0, 0, 0);
    if (typeof builderControls !== 'undefined' && builderControls && builderControls.target) builderControls.target.set(0, 0, 0);
    task('Camera reset');
  }

  // Y1: FLOOR REFLECTIONS — fake via darker plane below
  var FloorReflect = {
    _plane: null,
    toggle: function() {
      if (!S) return;
      if (this._plane) { S.remove(this._plane); this._plane = null; task('Reflection OFF'); return; }
      this._plane = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, side: THREE.DoubleSide }));
      this._plane.rotation.x = -Math.PI / 2; this._plane.position.y = -0.5; this._plane.name = 'floor-reflect';
      S.add(this._plane); task('Reflection ON');
    }
  };

  // Y2: WIREFRAME COLOR
  var WireColor = {
    set: function(hex) {
      if (!S || !S.overrideMaterial || typeof THREE === 'undefined') return;
      S.overrideMaterial = new THREE.MeshBasicMaterial({ wireframe: true, color: hex || 0x7170ff, transparent: true, opacity: 0.7 });
      task('Wireframe color: #' + (hex||0x7170ff).toString(16));
    },
    cycle: function() {
      var cols = [0x7170ff, 0x55bb77, 0xffaa44, 0x00bcd4, 0xd4af37, 0xff5577];
      var current = S && S.overrideMaterial ? S.overrideMaterial.color.getHex() : 0;
      var idx = cols.indexOf(current);
      this.set(cols[(idx + 1) % cols.length]);
    }
  };

  // Y3: BULK DELETE — by name pattern
  function bulkDelete(pattern) {
    if (!S) return;
    var count = 0;
    var toRemove = [];
    S.traverse(function(o) { if (o.name && o.name.includes(pattern || '')) toRemove.push(o); });
    toRemove.forEach(function(o) { S.remove(o); count++; });
    task('Deleted ' + count + ' matching "' + (pattern||'') + '"');
  }

  // Y4: QUICK ORBIT MODES
  var QOrbit = {
    top: function() { if (C) { C.position.set(0, 15, 0.1); C.lookAt(0, 0, 0); } task('Top view'); },
    front: function() { if (C) { C.position.set(0, 2, 12); C.lookAt(0, 1, 0); } task('Front view'); },
    side: function() { if (C) { C.position.set(12, 2, 0); C.lookAt(0, 1, 0); } task('Side view'); },
    isometric: function() { if (C) { C.position.set(8, 7, 8); C.lookAt(0, 0, 0); } task('Isometric'); }
  };

  // Y5: OUTLINE ALL — brief flash outline everything
  function flashOutline() {
    if (!S) return;
    Outliner.clear();
    S.traverse(function(o) { if (o.isMesh && !o.name.startsWith('_')) Outliner.add(o, 0x7170ff); });
    setTimeout(function() { Outliner.clear(); }, 1000);
    task('Flash outline');
  }

  // Z1: PHANTOM MODE — semi-transparent scene
  var Phantom = {
    _enabled: false, _backup: [],
    enable: function() {
      if (!S || this._enabled) return;
      this._enabled = true;
      S.traverse(function(o) {
        if (o.material && o.material.opacity !== undefined) {
          Phantom._backup.push({ obj: o, opacity: o.material.opacity, transparent: o.material.transparent });
          o.material.transparent = true; o.material.opacity = Math.min(o.material.opacity, 0.3);
        }
      });
      task('Phantom mode ON');
    },
    disable: function() {
      this._backup.forEach(function(b) { b.obj.material.opacity = b.opacity; b.obj.material.transparent = b.transparent; });
      this._backup = []; this._enabled = false; task('Phantom mode OFF');
    },
    toggle: function() { this._enabled ? this.disable() : this.enable(); }
  };

  // Z2: SPIN OBJECT
  function spinObj(obj, speed) {
    if (!obj) return;
    obj.userData._spin = speed || 0.5;
    if (!S) return;
    setInterval(function() {
      S.traverse(function(o) { if (o.userData && o.userData._spin) o.rotation.y += o.userData._spin * 0.01; });
    }, 16);
  }

  // Z3: BOUNCE ANIMATION
  function bounceObj(obj, height) {
    if (!obj) return;
    obj.userData._bounce = { base: obj.position.y, height: height || 0.5, phase: Math.random() * Math.PI * 2 };
    setInterval(function() {
      if (!S) return;
      S.traverse(function(o) {
        if (o.userData && o.userData._bounce) {
          o.position.y = o.userData._bounce.base + Math.abs(Math.sin(Date.now() * 0.003 + o.userData._bounce.phase)) * o.userData._bounce.height;
        }
      });
    }, 16);
  }

  // Z4: DISTANCE FROM CAMERA
  function distFromCam(obj) {
    if (!C || !obj) return 0;
    return C.position.distanceTo(obj.position);
  }

  // Z5: NEAREST OBJECT
  function nearestObj() {
    if (!S || !C) return null;
    var closest = null, closestDist = Infinity;
    S.traverse(function(o) {
      if (o.isMesh && o.name) { var d = C.position.distanceTo(o.position); if (d < closestDist) { closest = o; closestDist = d; } }
    });
    return closest;
  }

  // ═══════════════════════════════════════════ KEYBOARD ════════════════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.ctrlKey && e.key === '0') { e.preventDefault(); resetCam(); }
    if (e.ctrlKey && e.key === '1') { e.preventDefault(); QOrbit.top(); }
    if (e.ctrlKey && e.key === '2') { e.preventDefault(); QOrbit.front(); }
    if (e.ctrlKey && e.key === '3') { e.preventDefault(); QOrbit.side(); }
    if (e.ctrlKey && e.key === '4') { e.preventDefault(); QOrbit.isometric(); }
    if (e.ctrlKey && e.shiftKey && e.key === 'W') { e.preventDefault(); WireColor.cycle(); }
    if (e.ctrlKey && e.shiftKey && e.key === 'P') { e.preventDefault(); Phantom.toggle(); }
    if (e.ctrlKey && e.key === 'O') { e.preventDefault(); flashOutline(); }
  });

  // ═══════════════════════════════════════════ EXPORT ALL ══════════════════════════════════════════════════
  window.Freezer = Freezer; window.Outliner = Outliner; window.Cutter = Cutter;
  window.Mirror = Mirror; window.ArrayTool = ArrayTool; window.Recent = Recent;
  window.PerfHUD = PerfHUD; window.Flash = Flash; window.Macros = Macros;
  window.Palette = Palette; window.HelperGrid = HelperGrid; window.OrbitRestrict = OrbitRestrict;
  window.SelectHL = SelectHL; window.sceneInfo = sceneInfo; window.resetCam = resetCam;
  window.FloorReflect = FloorReflect; window.WireColor = WireColor; window.bulkDelete = bulkDelete;
  window.QOrbit = QOrbit; window.flashOutline = flashOutline; window.Phantom = Phantom;
  window.spinObj = spinObj; window.bounceObj = bounceObj; window.distFromCam = distFromCam;
  window.nearestObj = nearestObj;

  console.log('[V1-Z5] 25-phases loaded: Freezer,Outliner,Cutter,Mirror,Array,Recent,PerfHUD,Flash,Macros,Palette,HelperGrid,OrbitRestrict,SelectHL,sceneInfo,resetCam,FloorReflect,WireColor,bulkDelete,QOrbit,flashOutline,Phantom,spinObj,bounceObj,distFromCam,nearestObj');
  console.log('  Ctrl+0: reset cam · Ctrl+1-4: views · Ctrl+Shift+W: wireframe color · Ctrl+Shift+P: phantom');
})();
