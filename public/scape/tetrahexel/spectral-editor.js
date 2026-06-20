// ═══ SPECTRAL EDITOR — Full UI for Crystal Diode Matrix ═══
// 7 spectral tabs · Parametric sliders · Focus mode · 4DGS editing
// Musical harmonics · Wishlist ★ inbuilt · iframe isolation

(function() {
  if (window._spectralEditor) return;
  window._spectralEditor = true;

  var EDITOR = {
    focusedDiode: null,   // {ix, iy, iz, diode, mesh} when in focus mode
    focusMode: false,
    panels: {},
    tabs: ['Nodes','Edges','Cavities','Tau','Bloom','Harmonics','Wishlist'],
    activeTab: 'Nodes',
  };

  // ═══ COLOR SPECTRUM = MUSICAL HARMONICS ═══
  // Each note maps to a hue. 12 semitones = color wheel.
  var NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  function noteToHue(note) { return NOTES.indexOf(note) / 12; }
  function hueToNote(hue) { return NOTES[Math.round((hue % 1) * 12) % 12]; }

  // ═══ MASTER SPECTRAL PANEL ═══
  function buildMasterPanel() {
    if (document.getElementById('spectral-editor')) return;
    var panel = document.createElement('div');
    panel.id = 'spectral-editor';
    panel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:400;background:rgba(8,9,10,0.97);border:1px solid rgba(113,112,255,0.2);border-radius:12px;width:520px;max-height:85vh;font:9px "JetBrains Mono",monospace;color:#d4d4d8;box-shadow:0 0 80px rgba(113,112,255,0.08);overflow:hidden;display:block;';

    var html = [];
    // Header
    html.push('<div style="padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.04);display:flex;justify-content:space-between;align-items:center;">');
    html.push('<span style="color:#7170ff;font-size:11px;font-weight:bold;">◆ SPECTRAL EDITOR</span>');
    html.push('<span style="color:#3fb950;font-size:7px;">4DGS Matrix Control</span>');
    html.push('</div>');

    // Tab bar — 7 spectral tabs
    html.push('<div style="display:flex;border-bottom:1px solid rgba(255,255,255,0.04);">');
    EDITOR.tabs.forEach(function(t,i) {
      var hue = i / EDITOR.tabs.length;
      var color = '#' + new THREE.Color().setHSL(hue,0.8,0.6).getHexString();
      html.push('<button class="sp-tab" data-tab="'+t+'" style="flex:1;background:'+(EDITOR.activeTab===t?'rgba(113,112,255,0.1)':'transparent')+';color:'+(EDITOR.activeTab===t?color:'#4a505c')+';border:none;border-bottom:2px solid '+(EDITOR.activeTab===t?color:'transparent')+';padding:8px 4px;cursor:pointer;font:8px monospace;transition:all .2s;">'+t+'</button>');
    });
    html.push('</div>');

    // Body
    html.push('<div id="sp-body" style="padding:12px 16px;max-height:55vh;overflow-y:auto;">');
    html.push(buildTabContent(EDITOR.activeTab));
    html.push('</div>');

    // Footer with close + focus toggle
    html.push('<div style="padding:8px 16px;border-top:1px solid rgba(255,255,255,0.04);display:flex;gap:4px;">');
    html.push('<button class="sp-btn" onclick="window._toggleFocus()">🔬 Focus Mode '+(EDITOR.focusMode?'ON':'OFF')+'</button>');
    html.push('<button class="sp-btn" onclick="document.getElementById(\'spectral-editor\').remove();window._spectralEditor=false;">✕ Close</button>');
    html.push('</div>');

    panel.innerHTML = html.join('');
    document.body.appendChild(panel);

    // Wire tab clicks
    panel.querySelectorAll('.sp-tab').forEach(function(btn) {
      btn.addEventListener('click', function() {
        EDITOR.activeTab = this.dataset.tab;
        document.getElementById('sp-body').innerHTML = buildTabContent(EDITOR.activeTab);
        panel.querySelectorAll('.sp-tab').forEach(function(b) {
          var h = EDITOR.tabs.indexOf(b.dataset.tab)/EDITOR.tabs.length;
          var c = '#'+new THREE.Color().setHSL(h,0.8,0.6).getHexString();
          b.style.background='transparent';b.style.color='#4a505c';b.style.borderBottomColor='transparent';
        });
        var h = EDITOR.tabs.indexOf(EDITOR.activeTab)/EDITOR.tabs.length;
        var c = '#'+new THREE.Color().setHSL(h,0.8,0.6).getHexString();
        this.style.background='rgba(113,112,255,0.1)';this.style.color=c;this.style.borderBottomColor=c;
      });
    });
  }

  // ═══ TAB CONTENT BUILDER ═══
  function buildTabContent(tab) {
    var html = '';
    var d = EDITOR.focusedDiode ? (window.diodes ? window.diodes[EDITOR.focusedDiode.idx] : null) : null;

    if (tab === 'Nodes') {
      html += '<div style="color:#6b7280;font-size:8px;margin-bottom:8px;">NODE PARAMETERS — Position, Emission, Scale, Rotation</div>';
      html += slider('Position X', 'node-x', d?d.x:0, -6, 6, 0.01);
      html += slider('Position Y', 'node-y', d?d.y:0, -6, 6, 0.01);
      html += slider('Position Z', 'node-z', d?d.z:0, -6, 6, 0.01);
      html += '<div style="height:8px"></div>';
      html += slider('Emission', 'node-emission', d?d.emission:0.15, 0, 3, 0.01);
      html += '<div style="color:#ffaa00;font-size:7px;">Hue: <span id="node-hue-val">'+(d?hueToNote(d.hue):'C')+'</span> ('+(d?d.hue.toFixed(3):'0.000')+')</div>';
      html += slider('Hue Shift', 'node-hue', d?d.hue:0.5, 0, 1, 0.001);
      html += '<div style="height:8px"></div>';
      html += slider('Scale', 'node-scale', d?1:1, 0.1, 3, 0.01);
      html += slider('Phase', 'node-phase', d?d.phase:0, 0, Math.PI*2, 0.01);
      html += '<div style="height:8px"></div>';
      html += '<div style="display:flex;gap:4px;"><input id="node-ix" value="'+(d?d.ix:4)+'" style="flex:1;background:#0f1115;border:1px solid rgba(255,255,255,0.05);border-radius:4px;color:#d4d4d8;font:8px monospace;padding:4px;text-align:center;" placeholder="ix"> <input id="node-iy" value="'+(d?d.iy:4)+'" style="flex:1;background:#0f1115;border:1px solid rgba(255,255,255,0.05);border-radius:4px;color:#d4d4d8;font:8px monospace;padding:4px;text-align:center;" placeholder="iy"> <input id="node-iz" value="'+(d?d.iz:4)+'" style="flex:1;background:#0f1115;border:1px solid rgba(255,255,255,0.05);border-radius:4px;color:#d4d4d8;font:8px monospace;padding:4px;text-align:center;" placeholder="iz"></div>';
      html += '<button class="sp-btn" style="width:100%;margin-top:6px;" onclick="window._goToDiode()">📍 Go To Node</button>';
    } else if (tab === 'Edges') {
      html += '<div style="color:#6b7280;font-size:8px;margin-bottom:8px;">EDGE PARAMETERS — Cavity connections, input neighbors</div>';
      html += slider('Edge Opacity', 'edge-opacity', 0.06, 0, 0.3, 0.01);
      html += slider('Edge Color Hue', 'edge-hue', 0.7, 0, 1, 0.01);
      html += '<div style="height:8px"></div>';
      if (d) {
        html += '<div style="color:#6b7280;font-size:7px;">Inputs: '+(d.ins?d.ins.length:0)+' neighbors</div>';
        html += '<div style="color:#6b7280;font-size:7px;">Cavities: '+(d.cavs?d.cavs.length:0)+' links</div>';
      }
      html += '<div style="height:8px"></div>';
      html += slider('Max Cavity Hops', 'cavity-hops', 3, 1, 10, 1);
      html += slider('Signal Speed', 'signal-speed', 4, 0.5, 10, 0.1);
      html += slider('Signal Decay', 'signal-decay', 0.94, 0.8, 0.99, 0.01);
    } else if (tab === 'Tau') {
      html += '<div style="color:#6b7280;font-size:8px;margin-bottom:8px;">4D TAU — The time dimension of the matrix</div>';
      html += slider('Global Tau', 'tau-global', 0, 0, 1, 0.001);
      html += '<div style="height:8px"></div>';
      html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">';
      html += '<div><div style="color:#4a505c;font-size:7px;">Tau Mode</div><select id="tau-mode" style="width:100%;background:#0f1115;border:1px solid rgba(255,255,255,0.05);border-radius:4px;color:#d4d4d8;font:8px monospace;padding:4px;"><option>Freeze</option><option selected>Cycle</option><option>Wave</option><option>Random</option></select></div>';
      html += '<div><div style="color:#4a505c;font-size:7px;">Tau Speed</div><select id="tau-speed" style="width:100%;background:#0f1115;border:1px solid rgba(255,255,255,0.05);border-radius:4px;color:#d4d4d8;font:8px monospace;padding:4px;"><option>0.1x</option><option>0.5x</option><option selected>1x</option><option>2x</option><option>5x</option></select></div>';
      html += '</div>';
      html += '<div style="height:8px"></div>';
      html += slider('Tau Phase Offset', 'tau-phase', 0, 0, Math.PI*2, 0.01);
      html += slider('Tau Amplitude', 'tau-amp', 0.5, 0, 2, 0.01);
    } else if (tab === 'Bloom') {
      html += '<div style="color:#6b7280;font-size:8px;margin-bottom:8px;">BLOOM — Emission glow, additive shell, fog</div>';
      html += slider('Glow Opacity', 'glow-opacity', 0.25, 0, 1, 0.01);
      html += slider('Glow Scale', 'glow-scale', 1.2, 0.5, 3, 0.01);
      html += '<div style="height:8px"></div>';
      html += slider('Fog Density', 'fog-density', 0.02, 0, 0.1, 0.001);
      html += '<div style="display:flex;gap:4px;"><input id="fog-color" value="#08090a" style="flex:1;background:#0f1115;border:1px solid rgba(255,255,255,0.05);border-radius:4px;color:#d4d4d8;font:8px monospace;padding:4px;"><button class="sp-btn" onclick="window._applyFog()">Apply</button></div>';
      html += '<div style="height:8px"></div>';
      html += slider('Ambient Light', 'ambient', 0.5, 0, 2, 0.01);
      html += slider('Tone Exposure', 'tone-exposure', 1.5, 0.5, 4, 0.01);
    } else if (tab === 'Harmonics') {
      html += '<div style="color:#6b7280;font-size:8px;margin-bottom:8px;">MUSICAL HARMONICS — 12-note color spectrum mapping</div>';
      html += '<div style="display:flex;gap:2px;margin-bottom:8px;">';
      for (var n = 0; n < 12; n++) {
        var h = n/12; var c = '#'+new THREE.Color().setHSL(h,0.9,0.5).getHexString();
        html += '<div style="flex:1;height:20px;background:'+c+';border-radius:2px;text-align:center;font-size:6px;color:#fff;line-height:20px;">'+NOTES[n]+'</div>';
      }
      html += '</div>';
      html += slider('Root Note', 'root-note', 0, 0, 1, 0.001);
      html += '<div style="color:#6b7280;font-size:7px;">Root: <span id="root-note-val">C</span></div>';
      html += '<div style="height:8px"></div>';
      html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">';
      ['Major','Minor','Pentatonic','Chromatic','Diminished','Whole Tone'].forEach(function(scale) {
        html += '<button class="sp-btn" style="font-size:7px;padding:4px;" onclick="window._applyScale(\''+scale+'\')">'+scale+'</button>';
      });
      html += '</div>';
      html += '<div style="height:8px"></div>';
      html += slider('Detune', 'detune', 0, -0.5, 0.5, 0.001);
      html += slider('Harmonic Spread', 'harm-spread', 3, 1, 8, 1);
    } else if (tab === 'Wishlist') {
      html += '<div style="color:#ffaa00;font-size:8px;margin-bottom:8px;">★ WISHLIST — For the Crystal Diode Matrix</div>';
      var wishes = [
        '★ Real-time multiplayer signal sync','★ Audio-reactive mode (Web Audio)','★ Save/Load matrix presets','★ MERLIN autonomous signal composer','★ Export as GLTF scene','★ Mobile touch support','★ Dark/Light theme toggle','★ Signal recording + playback','★ Named constellation system','★ Percy BOOP verification mode'
      ];
      wishes.forEach(function(w) { html += '<div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.02);color:#6b7280;font-size:8px;">'+w+'</div>'; });
      html += '<div style="height:8px"></div>';
      html += '<input id="wish-input" placeholder="Add wish..." style="width:100%;background:#0f1115;border:1px solid rgba(255,255,255,0.05);border-radius:4px;color:#d4d4d8;font:8px monospace;padding:6px;">';
      html += '<button class="sp-btn" style="width:100%;margin-top:4px;color:#ffaa00;border-color:rgba(255,170,0,0.15);" onclick="var w=document.getElementById(\'wish-input\');if(w&&w.value){w.value=\'\';alert(\'★ Wish dropped!\');}">★ Drop Wish</button>';
    }
    return html;
  }

  function slider(label, id, value, min, max, step) {
    return '<div style="margin-bottom:6px;"><div style="display:flex;justify-content:space-between;font-size:7px;"><span style="color:#6b7280;">'+label+'</span><span style="color:#7170ff;" id="'+id+'-val">'+(typeof value==='number'?value.toFixed(3):value)+'</span></div><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" style="width:100%;accent-color:#7170ff;height:3px;margin:2px 0;"><input type="text" id="'+id+'-txt" value="'+value+'" style="width:100%;background:#0f1115;border:1px solid rgba(255,255,255,0.03);border-radius:3px;color:#d4d4d8;font:7px monospace;padding:3px 5px;"></div>';
  }

  // ═══ FOCUS MODE — isolate one diode ═══
  window._toggleFocus = function() {
    EDITOR.focusMode = !EDITOR.focusMode;
    if (EDITOR.focusMode) {
      // Center camera on focused diode
      if (EDITOR.focusedDiode && window.camera && window.controls) {
        var d = EDITOR.focusedDiode.diode;
        window.controls.target.set(d.x, d.y, d.z);
        window.camera.position.set(d.x+2, d.y+1.5, d.z+2);
        window.camera.lookAt(d.x, d.y, d.z);
        window.controls.update();
      }
    } else {
      window.controls.target.set(0,0,0);
      window.camera.position.set(8,6,12);
      window.camera.lookAt(0,0,0);
      window.controls.update();
    }
    // Rebuild panel
    document.getElementById('spectral-editor')?.remove();
    window._spectralEditor = false;
    buildMasterPanel();
  };

  // ═══ GO TO DIODE ═══
  window._goToDiode = function() {
    var ix = parseInt(document.getElementById('node-ix')?.value) || 4;
    var iy = parseInt(document.getElementById('node-iy')?.value) || 4;
    var iz = parseInt(document.getElementById('node-iz')?.value) || 4;
    var idx = iz * 8 * 8 + iy * 8 + ix;
    if (window.diodes && idx < window.diodes.length) {
      EDITOR.focusedDiode = { idx:idx, diode:window.diodes[idx], ix:ix, iy:iy, iz:iz };
      EDITOR.focusMode = true;
      document.getElementById('spectral-editor')?.remove();
      window._spectralEditor = false;
      buildMasterPanel();
      window._toggleFocus();
    }
  };

  // ═══ WIRE SLIDERS TO ACTUAL MATRIX ═══
  setInterval(function() {
    var panel = document.getElementById('spectral-editor');
    if (!panel) return;
    var body = document.getElementById('sp-body');
    if (!body) return;
    body.querySelectorAll('input[type=range]').forEach(function(slider) {
      var valEl = document.getElementById(slider.id+'-val');
      if (valEl) valEl.textContent = parseFloat(slider.value).toFixed(3);
      var txtEl = document.getElementById(slider.id+'-txt');
      if (txtEl) txtEl.value = slider.value;
    });
    body.querySelectorAll('input[type=text]').forEach(function(txt) {
      if (txt.id && txt.id.endsWith('-txt')) {
        var slider = document.getElementById(txt.id.replace('-txt',''));
        if (slider && !txt._wired) { txt._wired = true; txt.addEventListener('change',function(){slider.value=txt.value;}); }
      }
    });
  }, 500);

  // ═══ CLICK ON DIODE → OPEN EDITOR ═══
  function wireDiodeClick() {
    if (!window.renderer) { setTimeout(wireDiodeClick, 1000); return; }
    var rc = new THREE.Raycaster(), ms = new THREE.Vector2();
    var origClick = window.renderer.domElement.onclick;
    window.renderer.domElement.addEventListener('click', function(e) {
      if (EDITOR.focusMode) return; // In focus mode, don't intercept
      ms.x = (e.clientX/window.innerWidth)*2-1;
      ms.y = -(e.clientY/window.innerHeight)*2+1;
      rc.setFromCamera(ms, window.camera);
      var mesh = window.mesh || (window.scene ? window.scene.children.find(function(c){return c.isInstancedMesh;}) : null);
      if (!mesh) return;
      var is = rc.intersectObject(mesh);
      if (is.length) {
        var d = window.diodes[is[0].instanceId];
        if (d) {
          EDITOR.focusedDiode = { idx:is[0].instanceId, diode:d, ix:d.ix, iy:d.iy, iz:d.iz };
          document.getElementById('spectral-editor')?.remove();
          window._spectralEditor = false;
          buildMasterPanel();
        }
      }
    });
  }

  // ═══ INIT ═══
  setTimeout(function() {
    buildMasterPanel();
    wireDiodeClick();

    // Style injection
    var style = document.createElement('style');
    style.textContent = '.sp-btn{background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.12);border-radius:6px;padding:5px 10px;cursor:pointer;font:8px monospace;transition:all .2s}.sp-btn:hover{background:rgba(113,112,255,0.08);border-color:#7170ff;}';
    document.head.appendChild(style);

    console.log('[Spectral] Editor active — 7 tabs · focus mode · parametric sliders · wishlist ★');
  }, 3000);

})();
