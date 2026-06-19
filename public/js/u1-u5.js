// ═══ U1-U5: RANDOMIZER + BATCH RENAME + PIVOT SETTER + SCALE RESETTER + VISIBILITY TOGGLES ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ U1: OBJECT RANDOMIZER ═══════════════════════════════════════
  var Randomizer = {
    pos: function(obj, range) { range = range || 5; obj.position.set((Math.random()-0.5)*range*2, Math.random()*range, (Math.random()-0.5)*range*2); },
    rot: function(obj) { obj.rotation.set(Math.random()*Math.PI*2, Math.random()*Math.PI*2, Math.random()*Math.PI*2); },
    scale: function(obj, min, max) { var s = min + Math.random()*(max-min); obj.scale.setScalar(s); },
    color: function(obj) { if (obj.material && obj.material.color) obj.material.color.setHSL(Math.random(), 0.7, 0.5); },

    explode: function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var count = 0;
      builderScene.traverse(function(o) { if (o.isMesh) { Randomizer.pos(o, 8); Randomizer.rot(o); count++; } });
      if (window.TaskBar) window.TaskBar.done('Exploded ' + count + ' objects');
    },

    rainbow: function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var count = 0, idx = 0;
      builderScene.traverse(function(o) { if (o.isMesh && o.material && o.material.color) { o.material.color.setHSL(idx/20, 0.8, 0.5); idx++; count++; } });
      if (window.TaskBar) window.TaskBar.done('Rainbow ' + count + ' objects');
    }
  };

  // ═══════════════════════════════════════════ U2: BATCH RENAME ════════════════════════════════════════════
  var Renamer = {
    batch: function(prefix) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var idx = 0;
      builderScene.traverse(function(o) { if (o.isMesh || o.isGroup) { o.name = (prefix || 'Object') + '_' + idx; idx++; } });
      if (window.TaskBar) window.TaskBar.done('Renamed ' + idx + ' objects');
    },

    renameSelected: function(name) {
      var sel = (typeof builderTransformControls !== 'undefined' && builderTransformControls.object) ? builderTransformControls.object : null;
      if (sel) { sel.name = name || 'Renamed'; if (window.TaskBar) window.TaskBar.done('Renamed: ' + sel.name); }
    },

    panel: function() {
      if (!window.Panel || !window.Panel.create) return;
      window.Panel.create('rename', { icon:'✏️', title:'BATCH RENAME', accent:'#888', width:300, height:180 });
      var h = '<div style=color:#888;font-size:12px;font-weight:600;margin-bottom:8px;>✏️ RENAME OBJECTS</div>';
      h += '<input class=scape-input id=rename-prefix style=width:100%;margin-bottom:4px; placeholder="Prefix (e.g. Tree)">';
      h += '<button class=scape-btn style=font-size:8px;margin:4px; onclick="Renamer.batch(document.getElementById(\"rename-prefix\").value);Renamer.panel();">📋 Batch Rename All</button>';
      h += '<button class=scape-btn style=font-size:8px;margin:4px; onclick="Renamer.renameSelected(document.getElementById(\"rename-prefix\").value);Renamer.panel();">✏️ Rename Selected</button>';
      window.Panel.setContent('rename', h);
      window.Panel.toggle('rename');
    }
  };

  // ═══════════════════════════════════════════ U3: PIVOT SETTER ════════════════════════════════════════════
  var Pivot = {
    center: function(obj) {
      if (!obj || typeof THREE === 'undefined') return;
      var box = new THREE.Box3().setFromObject(obj);
      var center = box.getCenter(new THREE.Vector3());
      obj.position.sub(center);
      if (window.TaskBar) window.TaskBar.done('Pivot centered');
    },
    toGround: function(obj) {
      if (!obj) return;
      var box = new THREE.Box3().setFromObject(obj);
      obj.position.y -= box.min.y;
      if (window.TaskBar) window.TaskBar.done('Grounded');
    },
    toOrigin: function(obj) { if (obj) { obj.position.set(0, 0, 0); if (window.TaskBar) window.TaskBar.done('Origin'); } }
  };

  // ═══════════════════════════════════════════ U4: SCALE RESETTER ═══════════════════════════════════════════
  var Scaler = {
    reset: function(obj) { if (obj) { obj.scale.set(1, 1, 1); } },
    resetAll: function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var count = 0;
      builderScene.traverse(function(o) { if (o.isMesh) { o.scale.set(1,1,1); count++; } });
      if (window.TaskBar) window.TaskBar.done('Reset ' + count + ' scales');
    },
    uniform: function(obj, s) { if (obj) obj.scale.setScalar(s || 1); },
    fitTo: function(obj, size) {
      if (!obj || typeof THREE === 'undefined') return;
      var box = new THREE.Box3().setFromObject(obj);
      var maxDim = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z);
      if (maxDim > 0) obj.scale.setScalar((size || 1) / maxDim);
      if (window.TaskBar) window.TaskBar.done('Fit to ' + (size || 1) + 'm');
    }
  };

  // ═══════════════════════════════════════════ U5: VISIBILITY MANAGER ═══════════════════════════════════════
  var Visibility = {
    hideAll: function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      builderScene.traverse(function(o) { if (o.isMesh) o.visible = false; });
      if (window.TaskBar) window.TaskBar.done('Hidden all');
    },
    showAll: function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      builderScene.traverse(function(o) { if (o.isMesh) o.visible = true; });
      if (window.TaskBar) window.TaskBar.done('Shown all');
    },
    isolate: function(obj) {
      if (typeof builderScene === 'undefined' || !builderScene || !obj) return;
      builderScene.traverse(function(o) { if (o.isMesh) o.visible = (o === obj); });
      if (window.TaskBar) window.TaskBar.done('Isolated');
    },
    byName: function(pattern, visible) {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      var count = 0;
      builderScene.traverse(function(o) { if (o.name && o.name.includes(pattern)) { o.visible = visible !== false; count++; } });
      return count;
    }
  };

  // ═══════════════════════════════════════════ KEYBOARD + INIT ══════════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea')) return;
    if (e.key === 'E' && e.ctrlKey && !e.shiftKey) { e.preventDefault(); Randomizer.explode(); }
    if (e.ctrlKey && e.shiftKey && e.key === 'R') { e.preventDefault(); Scaler.resetAll(); }
    if (e.key === 'H' && e.ctrlKey) { e.preventDefault(); Visibility.hideAll(); }
  });

  window.Randomizer = Randomizer;
  window.Renamer = Renamer;
  window.Pivot = Pivot;
  window.Scaler = Scaler;
  window.Visibility = Visibility;
  window._showRenamePanel = function() { Renamer.panel(); };

  console.log('[U1-U5] Randomizer + Renamer + Pivot + Scaler + Visibility loaded');
  console.log('  Ctrl+E: explode · Ctrl+Shift+R: reset scales · Ctrl+H: hide all');
})();
