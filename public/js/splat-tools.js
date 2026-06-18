// === GAUSSIAN SPLAT TOOLS — Quality Controls + Wishlist ===
// Blur, particle size, billboard, hue/sat, scale, rotation
// Attaches to window.SplatTools
(function() {
  "use strict";

  var _panel = null;
  var _splatClouds = [];
  var _settings = {
    pointSize: 0.008,
    opacity: 0.85,
    blur: 0,
    billboard: false,
    hue: 0,
    saturation: 1.0,
    brightness: 1.0,
    scaleX: 1, scaleY: 1, scaleZ: 1,
    rotX: 0, rotY: 0, rotZ: 0,
    blending: 'additive',
    depthWrite: false,
    sizeAttenuation: true
  };

  // Load saved settings
  try {
    var saved = JSON.parse(localStorage.getItem('splat-settings'));
    if (saved) Object.assign(_settings, saved);
  } catch(e) {}

  function saveSettings() {
    try { localStorage.setItem('splat-settings', JSON.stringify(_settings)); } catch(e) {}
  }

  function applyToAll() {
    _splatClouds.forEach(function(cloud) {
      if (!cloud || !cloud.material) return;
      var m = cloud.material;
      m.size = _settings.pointSize;
      m.opacity = _settings.opacity;
      m.blending = _settings.blending === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending;
      m.depthWrite = _settings.depthWrite;
      m.sizeAttenuation = _settings.sizeAttenuation;

      // Hue/saturation via vertex colors
      if (cloud.geometry && cloud.geometry.attributes.color && (_settings.hue !== 0 || _settings.saturation !== 1.0 || _settings.brightness !== 1.0)) {
        var colors = cloud.geometry.attributes.color.array;
        for (var i = 0; i < colors.length; i += 3) {
          var col = new THREE.Color(colors[i], colors[i+1], colors[i+2]);
          // Apply HSL adjustments
          var hsl = {};
          col.getHSL(hsl);
          hsl.h = (hsl.h + _settings.hue / 360) % 1;
          if (hsl.h < 0) hsl.h += 1;
          hsl.s = Math.max(0, Math.min(1, hsl.s * _settings.saturation));
          hsl.l = Math.max(0, Math.min(1, hsl.l * _settings.brightness));
          col.setHSL(hsl.h, hsl.s, hsl.l);
          colors[i] = col.r;
          colors[i+1] = col.g;
          colors[i+2] = col.b;
        }
        cloud.geometry.attributes.color.needsUpdate = true;
      }

      // Scale
      if (cloud.scale) {
        cloud.scale.set(_settings.scaleX, _settings.scaleY, _settings.scaleZ);
      }

      // Rotation
      if (cloud.rotation) {
        cloud.rotation.set(_settings.rotX, _settings.rotY, _settings.rotZ);
      }
    });
  }

  // ── PANEL ────────────────────────────────────────────────
  function create() {
    if (_panel) return _panel;

    _panel = document.createElement('div');
    _panel.id = 'splat-tools-panel';
    _panel.style.cssText = [
      'position:fixed; right:8px; top:56px; width:260px; max-height:80vh;',
      'background:rgba(5,7,12,0.94); border:1px solid rgba(68,221,255,0.2);',
      'border-radius:8px; z-index:8010; padding:10px; overflow-y:auto;',
      'font-family:monospace; font-size:8px; color:#c8ccd0;',
      'display:none; pointer-events:auto;'
    ].join('');

    _panel.innerHTML = buildHTML();
    _panel.addEventListener('input', function(e) {
      var id = e.target.id;
      if (!id || !id.startsWith('splat-')) return;
      var key = id.replace('splat-', '');
      var val = e.target.type === 'checkbox' ? e.target.checked : parseFloat(e.target.value);
      _settings[key] = val;
      saveSettings();
      applyToAll();
      updateLabels();
    });

    // Wishlist button handler
    _panel.addEventListener('click', function(e) {
      if (e.target.id === 'splat-wish-btn' || e.target.closest('#splat-wish-btn')) {
        var wishes = [];
        try { wishes = JSON.parse(localStorage.getItem('jelly-unified-wishlist') || '[]'); } catch(e) {}
        wishes.push({
          panel: 'SPLAT',
          time: new Date().toISOString(),
          items: ['Splat settings: ' + JSON.stringify(_settings)]
        });
        localStorage.setItem('jelly-unified-wishlist', JSON.stringify(wishes));
        var btn = document.getElementById('splat-wish-btn');
        if (btn) { btn.textContent = '★'; btn.style.color = '#d4af37'; setTimeout(function(){btn.textContent='☆';btn.style.color='#555';},1500); }
      }
    });

    document.body.appendChild(_panel);
    return _panel;
  }

  function buildHTML() {
    var s = _settings;
    return '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid rgba(68,221,255,0.15);padding-bottom:6px;">' +
      '<span style="color:#44ddff;font-weight:600;font-size:10px;letter-spacing:1px;">◈ SPLAT TOOLS</span>' +
      '<div style="display:flex;gap:4px;">' +
      '<span id="splat-wish-btn" style="color:#555;cursor:pointer;font-size:12px;" title="Add to Wishlist">☆</span>' +
      '<span onclick="document.getElementById(\'splat-tools-panel\').style.display=\'none\'" style="color:#555;cursor:pointer;font-size:11px;">×</span>' +
      '</div></div>' +

      // Point size
      slider('Point Size', 'pointSize', 0.001, 0.1, 0.001) +
      slider('Opacity', 'opacity', 0, 1, 0.01) +
      slider('Blur (anisotropy)', 'blur', 0, 1, 0.01) +

      // Billboards
      '<div style="margin:6px 0;display:flex;justify-content:space-between;align-items:center;">' +
      '<span style="color:#888;">Billboard</span>' +
      '<input type="checkbox" id="splat-billboard" ' + (s.billboard?'checked':'') + ' style="accent-color:#44ddff;">' +
      '</div>' +

      // Hue/Sat/Brightness
      '<div style="border-top:1px solid rgba(255,255,255,0.04);margin:6px 0;padding-top:6px;color:#44ddff;font-size:8px;">COLOR</div>' +
      slider('Hue Shift', 'hue', -180, 180, 1) +
      slider('Saturation', 'saturation', 0, 2, 0.01) +
      slider('Brightness', 'brightness', 0, 2, 0.01) +

      // Scale
      '<div style="border-top:1px solid rgba(255,255,255,0.04);margin:6px 0;padding-top:6px;color:#44ddff;font-size:8px;">TRANSFORM</div>' +
      '<div style="display:flex;gap:4px;">' +
      '<div style="flex:1;">' + miniSlider('Scale X', 'scaleX', 0.1, 5, 0.1) + '</div>' +
      '<div style="flex:1;">' + miniSlider('Scale Y', 'scaleY', 0.1, 5, 0.1) + '</div>' +
      '<div style="flex:1;">' + miniSlider('Scale Z', 'scaleZ', 0.1, 5, 0.1) + '</div>' +
      '</div>' +
      '<div style="display:flex;gap:4px;margin-top:2px;">' +
      '<div style="flex:1;">' + miniSlider('Rot X', 'rotX', -Math.PI, Math.PI, 0.1) + '</div>' +
      '<div style="flex:1;">' + miniSlider('Rot Y', 'rotY', -Math.PI, Math.PI, 0.1) + '</div>' +
      '<div style="flex:1;">' + miniSlider('Rot Z', 'rotZ', -Math.PI, Math.PI, 0.1) + '</div>' +
      '</div>' +

      // Blending
      '<div style="border-top:1px solid rgba(255,255,255,0.04);margin:6px 0;padding-top:6px;color:#44ddff;font-size:8px;">RENDER</div>' +
      '<div style="display:flex;gap:4px;margin-bottom:4px;">' +
      '<button onclick="document.getElementById(\'splat-blending\').value=\'additive\';var e=new Event(\'input\');document.getElementById(\'splat-blending\').dispatchEvent(e);" style="flex:1;padding:4px;background:'+(s.blending==='additive'?'rgba(68,221,255,0.15)':'rgba(255,255,255,0.03)')+';border:1px solid '+(s.blending==='additive'?'rgba(68,221,255,0.3)':'rgba(255,255,255,0.06)')+';color:'+(s.blending==='additive'?'#44ddff':'#888')+';border-radius:3px;cursor:pointer;font-size:7px;">Additive</button>' +
      '<button onclick="document.getElementById(\'splat-blending\').value=\'normal\';var e=new Event(\'input\');document.getElementById(\'splat-blending\').dispatchEvent(e);" style="flex:1;padding:4px;background:'+(s.blending==='normal'?'rgba(255,255,255,0.08)':'rgba(255,255,255,0.03)')+';border:1px solid '+(s.blending==='normal'?'rgba(255,255,255,0.2)':'rgba(255,255,255,0.06)')+';color:'+(s.blending==='normal'?'#ccc':'#888')+';border-radius:3px;cursor:pointer;font-size:7px;">Normal</button>' +
      '</div>' +
      '<select id="splat-blending" style="display:none;"><option>'+s.blending+'</option></select>' +

      '<div style="display:flex;justify-content:space-between;align-items:center;margin:3px 0;">' +
      '<span style="color:#888;">Depth Write</span>' +
      '<input type="checkbox" id="splat-depthWrite" ' + (s.depthWrite?'checked':'') + ' style="accent-color:#44ddff;">' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin:3px 0;">' +
      '<span style="color:#888;">Size Attenuation</span>' +
      '<input type="checkbox" id="splat-sizeAttenuation" ' + (s.sizeAttenuation?'checked':'') + ' style="accent-color:#44ddff;">' +
      '</div>' +

      // Actions
      '<div style="border-top:1px solid rgba(255,255,255,0.04);margin-top:8px;padding-top:8px;display:flex;gap:4px;">' +
      '<button onclick="SplatTools.importFile()" style="flex:1;padding:6px;background:rgba(68,221,255,0.1);border:1px solid rgba(68,221,255,0.2);color:#44ddff;border-radius:3px;cursor:pointer;font-size:8px;">⬆ Import .ply</button>' +
      '<button onclick="SplatTools.resetAll()" style="padding:6px 10px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);color:#888;border-radius:3px;cursor:pointer;font-size:8px;">Reset</button>' +
      '</div>';
  }

  function slider(label, key, min, max, step) {
    var v = _settings[key] !== undefined ? _settings[key] : ((min+max)/2);
    return '<div style="margin:4px 0;">' +
      '<div style="display:flex;justify-content:space-between;">' +
      '<span style="color:#888;">' + label + '</span>' +
      '<span id="splat-val-' + key + '" style="color:#44ddff;">' + (typeof v === 'number' ? v.toFixed(3) : v) + '</span>' +
      '</div>' +
      '<input type="range" id="splat-' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" style="width:100%;height:3px;margin-top:1px;">' +
      '</div>';
  }

  function miniSlider(label, key, min, max, step) {
    var v = _settings[key] || 1;
    return '<div style="font-size:7px;color:#888;margin-bottom:1px;">' + label + '</div>' +
      '<input type="range" id="splat-' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" style="width:100%;height:2px;">';
  }

  function updateLabels() {
    ['pointSize','opacity','blur','hue','saturation','brightness','scaleX','scaleY','scaleZ','rotX','rotY','rotZ'].forEach(function(k) {
      var el = document.getElementById('splat-val-' + k);
      if (el) el.textContent = (_settings[k] || 0).toFixed(3);
    });
  }

  // ── PUBLIC API ──────────────────────────────────────────
  window.SplatTools = {
    show: function() {
      create();
      _panel.style.display = 'block';
      // Auto-discover splat clouds in the scene
      _splatClouds = [];
      if (window.builderScene) {
        window.builderScene.traverse(function(obj) {
          if (obj.isPoints && obj.material && obj.material.isPointsMaterial) {
            _splatClouds.push(obj);
          }
        });
      }
      // Also get from JellyEnvironment
      if (window.JellyEnvironment && window.JellyEnvironment.getSplatClouds) {
        var jc = window.JellyEnvironment.getSplatClouds();
        jc.forEach(function(c) { if (_splatClouds.indexOf(c) < 0) _splatClouds.push(c); });
      }
    },

    hide: function() { if (_panel) _panel.style.display = 'none'; },

    toggle: function() {
      if (!_panel || _panel.style.display === 'none') this.show(); else this.hide();
    },

    importFile: function() {
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = '.ply,.splat,.ksplat';
      input.onchange = function(e) {
        var file = e.target.files[0];
        if (!file || !window.GaussianSplatLoader || !window.builderScene) return;
        window.GaussianSplatLoader.loadFromFile(file).then(function(result) {
          window.builderScene.add(result.pointCloud);
          _splatClouds.push(result.pointCloud);
          applyToAll();
          console.log('[Splat] Imported ' + result.count + ' points');
        }).catch(function(err) {
          console.warn('[Splat] Import failed:', err);
        });
      };
      input.click();
    },

    resetAll: function() {
      _settings = {
        pointSize: 0.008, opacity: 0.85, blur: 0, billboard: false,
        hue: 0, saturation: 1.0, brightness: 1.0,
        scaleX: 1, scaleY: 1, scaleZ: 1,
        rotX: 0, rotY: 0, rotZ: 0,
        blending: 'additive', depthWrite: false, sizeAttenuation: true
      };
      saveSettings();
      applyToAll();
      if (_panel) _panel.innerHTML = buildHTML();
    },

    getClouds: function() { return _splatClouds; }
  };

  console.log('[SplatTools] Gaussian splat quality controls ready.');
})();
