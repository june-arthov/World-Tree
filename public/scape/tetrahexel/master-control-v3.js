// ═══ MASTER CONTROL v3 — Vertex Colors + Nanite LOD + Harmonics + Export ═══
// All vertex colors propagate · LOD system functional · Musical scales · Save/Load
(function() {
  if (window._masterControlV3) return; window._masterControlV3 = true;

  var MC = {
    vertexColors: ['#ff66cc','#3fb950','#ffaa00','#60d0ff','#7170ff'],
    naniteOn: false, naniteRadius: 8, naniteMinScale: 0.15,
    harmonicRoot: 0, harmonicScale: 'Chromatic',
    tauMode: 'Cycle',
  };

  // ═══ VERTEX COLORS → APPLY TO ROOT MESH ═══
  function applyVertexColors() {
    var root = window._rootInstance && window._rootInstance.rootMesh;
    if (!root) { console.log('[MC] No root mesh to color'); return; }

    var geo = root.geometry;
    if (!geo.attributes.position) return;

    // Create vertex color attribute
    var count = geo.attributes.position.count;
    var colors = new Float32Array(count * 3);
    for (var i = 0; i < count; i++) {
      var ci = i % 4;
      var c = MC.vertexColors[ci].replace('#','');
      colors[i*3] = parseInt(c.substring(0,2),16)/255;
      colors[i*3+1] = parseInt(c.substring(2,4),16)/255;
      colors[i*3+2] = parseInt(c.substring(4,6),16)/255;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    root.material.vertexColors = true;
    root.material.needsUpdate = true;

    // Also apply to matrix instances via per-instance colors
    if (window.Matrix && window.Matrix.mesh && window.Matrix.diodes) {
      window.Matrix.diodes.forEach(function(d, i) {
        var ci = i % 4;
        var c = MC.vertexColors[ci].replace('#','');
        var r = parseInt(c.substring(0,2),16)/255;
        var g = parseInt(c.substring(2,4),16)/255;
        var b = parseInt(c.substring(4,6),16)/255;
        var col = new THREE.Color(r, g, b);
        col.multiplyScalar(0.5 + d.emission * 0.5);
        window.Matrix.mesh.setColorAt(i, col);
      });
      window.Matrix.mesh.instanceColor.needsUpdate = true;
      console.log('[MC] Vertex colors applied to root + all '+window.Matrix.diodes.length+' instances');
    }
  }

  // ═══ NANITE LOD SYSTEM ═══
  function applyNaniteLOD() {
    if (!window.Matrix || !window.Matrix.diodes) return;
    var cam = window.camera; if (!cam) return;

    window.Matrix.diodes.forEach(function(d, i) {
      var dx = d.x - cam.position.x, dy = d.y - cam.position.y, dz = d.z - cam.position.z;
      var dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
      
      if (MC.naniteOn) {
        // Close = full detail, far = shrink
        var lod = Math.max(MC.naniteMinScale, Math.min(1, MC.naniteRadius / Math.max(dist, 0.1)));
        d._lodScale = lod;
        if (dist > MC.naniteRadius * 1.5) {
          // Very far: reduce emission too (performance)
          d._lodEmission = d.emission * 0.3;
        } else {
          d._lodEmission = d.emission;
        }
      } else {
        d._lodScale = 1;
        d._lodEmission = d.emission;
      }
    });
    console.log('[MC] Nanite LOD: ' + (MC.naniteOn ? 'ON' : 'OFF') + ' (radius:'+MC.naniteRadius+', minScale:'+MC.naniteMinScale+')');
  }

  // ═══ MUSICAL HARMONICS ═══
  var NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  var SCALES = {
    Chromatic:  [0,1,2,3,4,5,6,7,8,9,10,11],
    Major:      [0,2,4,5,7,9,11],
    Minor:      [0,2,3,5,7,8,10],
    Pentatonic: [0,2,4,7,9],
    Diminished: [0,2,3,5,6,8,9,11],
    WholeTone:  [0,2,4,6,8,10],
  };

  function applyHarmonics() {
    if (!window.Matrix || !window.Matrix.diodes) return;
    var scale = SCALES[MC.harmonicScale] || SCALES.Chromatic;
    var root = MC.harmonicRoot;

    window.Matrix.diodes.forEach(function(d, i) {
      var noteIndex = Math.floor((i / window.Matrix.diodes.length) * scale.length);
      var semitone = scale[noteIndex % scale.length];
      var hue = ((root * 12 + semitone) % 12) / 12;
      d.hue = hue;
    });
    console.log('[MC] Harmonics: ' + MC.harmonicScale + ' in ' + NOTES[Math.floor(MC.harmonicRoot*12)%12]);
  }

  // ═══ TAU MODES ═══
  var tauInterval = null;
  function applyTauMode(mode) {
    MC.tauMode = mode;
    if (tauInterval) clearInterval(tauInterval);
    var slider = document.getElementById('tau-slider');
    if (!slider) return;

    if (mode === 'Freeze') { /* do nothing */ }
    else if (mode === 'Cycle') {
      var t = parseFloat(slider.value) || 0;
      tauInterval = setInterval(function() {
        t += 0.002; if (t > 1) t = 0;
        slider.value = t; slider.dispatchEvent(new Event('input'));
        if (window.Matrix && window.Matrix.diodes) {
          window.Matrix.diodes.forEach(function(d) { d.phase = t * Math.PI * 2; });
        }
      }, 50);
    } else if (mode === 'Wave') {
      var t = 0;
      tauInterval = setInterval(function() {
        t += 0.05;
        slider.value = (Math.sin(t) + 1) / 2;
        slider.dispatchEvent(new Event('input'));
      }, 100);
    } else if (mode === 'Random') {
      tauInterval = setInterval(function() {
        slider.value = Math.random();
        slider.dispatchEvent(new Event('input'));
      }, 2000);
    }
    console.log('[MC] Tau mode: ' + mode);
  }

  // ═══ EXPORT / IMPORT ═══
  function exportState() {
    if (!window.Matrix || !window.Matrix.diodes) return;
    var data = {
      v: 3,
      grid: window.Matrix.G,
      params: MC.p || {},
      vertexColors: MC.vertexColors,
      naniteOn: MC.naniteOn,
      harmonicRoot: MC.harmonicRoot,
      harmonicScale: MC.harmonicScale,
      tauMode: MC.tauMode,
      diodes: window.Matrix.diodes.map(function(d) { return { ix:d.ix,iy:d.iy,iz:d.iz,x:d.x,y:d.y,z:d.z,hue:d.hue,emission:d.emission,phase:d.phase,active:d.active }; }),
      timestamp: Date.now(),
    };
    var blob = new Blob([JSON.stringify(data)], {type:'application/json'});
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'crystal-matrix-v3-' + data.grid + 'x' + data.grid + '.json'; a.click();
    console.log('[MC] Exported ' + data.diodes.length + ' diodes');
  }

  function importState() {
    var input = document.createElement('input'); input.type = 'file'; input.accept = '.json';
    input.onchange = function(e) {
      var f = e.target.files[0]; if (!f) return;
      var reader = new FileReader();
      reader.onload = function(ev) {
        try {
          var data = JSON.parse(ev.target.result);
          if (!data.diodes) throw 'No diodes';
          if (data.grid && window.Matrix) window.Matrix.setGrid(data.grid);
          data.diodes.forEach(function(sd, i) {
            if (i < (window.Matrix ? window.Matrix.diodes.length : 0)) {
              var d = window.Matrix.diodes[i];
              d.emission = sd.emission || 0.15;
              d.target = sd.emission || 0.15;
              d.hue = sd.hue || 0.5;
              d.phase = sd.phase || 0;
              d.active = sd.active || false;
            }
          });
          if (data.vertexColors) MC.vertexColors = data.vertexColors;
          if (data.harmonicScale) { MC.harmonicScale = data.harmonicScale; applyHarmonics(); }
          if (data.tauMode) applyTauMode(data.tauMode);
          console.log('[MC] Imported ' + data.diodes.length + ' diodes');
        } catch(ex) { console.error('[MC] Import failed:', ex); }
      };
      reader.readAsText(f);
    };
    input.click();
  }

  // ═══ EXPOSE GLOBALS ═══
  window._mcVertColorLive = function(i, color) {
    MC.vertexColors[i] = color;
    applyVertexColors();
  };

  window._mcTauModeLive = function(mode) { applyTauMode(mode); };
  window._mcHarmonicApply = function() { applyHarmonics(); };
  window._mcNaniteToggle = function() { MC.naniteOn = !MC.naniteOn; applyNaniteLOD(); };
  window._mcExport = exportState;
  window._mcImport = importState;

  // ═══ PERIODIC NANITE UPDATE ═══
  setInterval(function() { if (MC.naniteOn) applyNaniteLOD(); }, 2000);

  // ═══ INIT ═══
  setTimeout(function() {
    applyVertexColors();
    console.log('[MC v3] Vertex colors + Nanite LOD + Harmonics + Export active');
  }, 4000);
})();
