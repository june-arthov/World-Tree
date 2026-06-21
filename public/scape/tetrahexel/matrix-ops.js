// ═══ MATRIX OPS — Undo/Redo + Node Search + Toggle fixes ═══
(function() {
  if (window._matrixOps) return; window._matrixOps = true;

  // ═══ FIX MASTER CONTROL TOGGLES ═══
  // Override _mcToggle to actually do things
  var origToggle = window._mcToggle;
  window._mcToggle = function(t) {
    if (t === 'wireframe') {
      var M = window.Matrix; if (!M || !M.mesh) return;
      var wf = !M.mesh.material.wireframe;
      M.mesh.material.wireframe = wf; M.mesh.material.needsUpdate = true;
      if (M.bloom) M.bloom.visible = !wf;
      console.log('[Ops] Wireframe: ' + (wf ? 'ON' : 'OFF'));
    }
    if (t === 'showVertices') {
      if (window._rootInstance && window._rootInstance.vertexMarkers) {
        var vis = !window._rootInstance.vertexMarkers[0].visible;
        window._rootInstance.vertexMarkers.forEach(function(d) { d.visible = vis; });
      }
    }
    if (t === 'showNormals') {
      // Toggle normals on root instance
      for (var n = 0; n < 4; n++) {
        var arrow = window.camera ? window.camera.children.find(function(c) { return c.name === 'normal-'+n; }) : null;
        if (arrow) arrow.visible = !arrow.visible;
      }
    }
    if (origToggle) origToggle(t);
  };

  // ═══ FIX LAYER COLOR PICKERS ═══
  setInterval(function() {
    var fc = document.getElementById('mc-face-color');
    var ec = document.getElementById('mc-edge-color');
    if (fc && !fc._wired) { fc._wired = true;
      fc.addEventListener('input', function() {
        console.log('[Ops] Face color: ' + this.value);
        // Apply to scene cavity lines
        if (window.scene) window.scene.children.forEach(function(c) {
          if (c.isLine && c.material && c.material.color) {
            c.material.color.set(this.value);
          }
        });
      });
    }
    if (ec && !ec._wired) { ec._wired = true;
      ec.addEventListener('input', function() {
        console.log('[Ops] Edge color: ' + this.value);
      });
    }
  }, 2000);

  // ═══ UNDO / REDO ═══
  var history = [], historyIdx = -1, maxHistory = 30;

  function saveState() {
    if (!window.Matrix || !window.Matrix.diodes) return;
    var state = window.Matrix.diodes.map(function(d) {
      return { ix:d.ix, iy:d.iy, iz:d.iz, emission:d.emission, hue:d.hue, phase:d.phase, active:d.active, target:d.target };
    });
    if (historyIdx < history.length - 1) history = history.slice(0, historyIdx + 1);
    history.push(state); historyIdx++;
    if (history.length > maxHistory) { history.shift(); historyIdx--; }
  }

  function restoreState(state) {
    if (!window.Matrix || !window.Matrix.diodes || !state) return;
    state.forEach(function(sd, i) {
      if (i < window.Matrix.diodes.length) {
        var d = window.Matrix.diodes[i];
        d.emission = sd.emission; d.hue = sd.hue; d.phase = sd.phase;
        d.active = sd.active; d.target = sd.target;
      }
    });
  }

  window._undo = function() {
    if (historyIdx <= 0) { console.log('[Undo] Nothing to undo'); return; }
    historyIdx--;
    restoreState(history[historyIdx]);
    console.log('[Undo] Restored state ' + historyIdx + '/' + history.length);
  };

  window._redo = function() {
    if (historyIdx >= history.length - 1) { console.log('[Redo] Nothing to redo'); return; }
    historyIdx++;
    restoreState(history[historyIdx]);
    console.log('[Redo] Restored state ' + historyIdx + '/' + history.length);
  };

  // Auto-save state every 3 seconds
  setInterval(saveState, 3000);

  // Hook into fire events to auto-save
  setTimeout(function() {
    if (window.Matrix) {
      ['fireAt','fireAll','fireRandom','fireWave','fireSpiral','clearAll'].forEach(function(method) {
        var orig = window.Matrix[method];
        if (orig) {
          window.Matrix[method] = function() {
            orig.apply(window.Matrix, arguments);
            setTimeout(saveState, 500);
          };
        }
      });
    }
  }, 3000);

  // ═══ NODE SEARCH ═══
  window._searchNode = function(query) {
    if (!window.Matrix || !window.Matrix.diodes) return;
    query = (query || '').toLowerCase();
    var found = [];
    window.Matrix.diodes.forEach(function(d, i) {
      var str = d.ix+','+d.iy+','+d.iz + ' ' + d.hue.toFixed(2) + ' ' + d.emission.toFixed(2);
      if (str.indexOf(query) >= 0) found.push({ idx:i, diode:d });
    });

    if (found.length === 0) { console.log('[Search] No diodes match: ' + query); return; }

    // Highlight found diodes
    window.Matrix.diodes.forEach(function(d) { d._highlight = false; });
    found.forEach(function(f) { f.diode._highlight = true; f.diode.target = 2; f.diode.active = true; });

    // Center camera on first match
    if (found.length > 0 && window.camera && window.controls) {
      var d = found[0].diode;
      window.controls.target.set(d.x, d.y, d.z);
      window.camera.position.set(d.x+2, d.y+1, d.z+2);
      window.controls.update();
    }

    console.log('[Search] Found ' + found.length + ' diodes matching "' + query + '"');
    found.slice(0, 5).forEach(function(f) {
      console.log('  ['+f.diode.ix+','+f.diode.iy+','+f.diode.iz+'] hue:'+f.diode.hue.toFixed(2)+' emission:'+f.diode.emission.toFixed(2));
    });
    return found;
  };

  // ═══ KEYBOARD ═══
  window.addEventListener('keydown', function(e) {
    if (e.target.tagName === 'INPUT') return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); window._undo(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); window._redo(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'f') { e.preventDefault(); var q=prompt('Search nodes:'); if(q)window._searchNode(q); }
  });

  console.log('[MatrixOps] Undo/Redo (Ctrl+Z/Y) · Search (Ctrl+F) · Toggle fixes active');
})();
