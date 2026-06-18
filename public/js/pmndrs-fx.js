// ═══ PMNDRS POST-PROCESSING INTEGRATION — modern effects for the active camera ═══
// Uses pmndrs/postprocessing (github.com/pmndrs/postprocessing)
// Loaded from CDN. Applied to currently active camera from cam-switcher.

(function() {
  'use strict';

  var _ready = false;
  var _composer = null;
  var _bloomEffect = null;
  var _vignetteEffect = null;
  var _glitchEffect = null;
  var _toneMapEffect = null;
  var _outputPass = null;

  var _settings = {
    bloom: false, bloomIntensity: 0.3,
    vignette: false, vignetteDarkness: 0.5,
    glitch: false, colorGrade: 'none',
    fov: 60, wireframe: false
  };
  try { var s = JSON.parse(localStorage.getItem('scape-pmndrs-fx')); if (s) Object.assign(_settings, s); } catch(e) {}
  function save() { try { localStorage.setItem('scape-pmndrs-fx', JSON.stringify(_settings)); } catch(e) {} }

  // ═══════════════════════════════════════════
  //  LOAD PMNDRS FROM CDN
  // ═══════════════════════════════════════════
  function loadPMNDRS(cb) {
    // Check if already loaded via global
    if (typeof window.PostProcessing !== 'undefined' || (typeof window.EffectComposer !== 'undefined' && typeof window.BloomEffect !== 'undefined')) {
      console.log('[PMNDRS] Already loaded');
      cb(); return;
    }

    // Try UMD build from jsdelivr
    var scripts = [
      'https://cdn.jsdelivr.net/npm/postprocessing@6.35.5/build/postprocessing.min.js'
    ];

    var loaded = 0;
    scripts.forEach(function(src) {
      var s = document.createElement('script');
      s.src = src; s.async = false;
      s.onload = function() { loaded++; checkDone(); };
      s.onerror = function() { loaded++; console.warn('[PMNDRS] CDN failed:', src); checkDone(); };
      document.head.appendChild(s);
    });

    function checkDone() {
      if (loaded >= scripts.length) {
        // Check what's available
        console.log('[PMNDRS] CDN loaded. Available:', 
          typeof window.PostProcessing !== 'undefined' ? 'PostProcessing global' : 
          typeof window.EffectComposer !== 'undefined' ? 'EffectComposer global' : 'Unknown namespace');
        cb();
      }
    }
  }

  // ═══════════════════════════════════════════
  //  FIND AVAILABLE EFFECTS (works with any namespace)
  // ═══════════════════════════════════════════
  function getEffectClasses() {
    // pmndrs/postprocessing exports to window.PostProcessing in UMD
    // or individual globals like EffectComposer, BloomEffect, etc.
    var PP = window.PostProcessing || window;
    return {
      EffectComposer: PP.EffectComposer || window.EffectComposer,
      RenderPass: PP.RenderPass || window.RenderPass,
      EffectPass: PP.EffectPass || window.EffectPass,
      BloomEffect: PP.BloomEffect || window.BloomEffect,
      VignetteEffect: PP.VignetteEffect || window.VignetteEffect,
      GlitchEffect: PP.GlitchEffect || window.GlitchEffect,
      ToneMappingEffect: PP.ToneMappingEffect || window.ToneMappingEffect,
      SMAAEffect: PP.SMAAEffect || window.SMAAEffect,
    };
  }

  // ═══════════════════════════════════════════
  //  BUILD COMPOSER
  // ═══════════════════════════════════════════
  function buildComposer() {
    var EC = getEffectClasses();
    if (!EC.EffectComposer) { console.log('[PMNDRS] No EffectComposer available'); return false; }

    var cam = (window._camGetActive && window._camGetActive()) || 
              (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);
    var scene = typeof builderScene !== 'undefined' && builderScene ? builderScene : null;
    var renderer = typeof builderRenderer !== 'undefined' && builderRenderer ? builderRenderer : null;

    if (!cam || !scene || !renderer) { console.log('[PMNDRS] Missing cam/scene/renderer'); return false; }

    try {
      _composer = new EC.EffectComposer(renderer);
      _composer.addPass(new EC.RenderPass(scene, cam));

      // Bloom
      if (EC.BloomEffect) {
        _bloomEffect = new EC.BloomEffect({ intensity: 0 });
        _composer.addPass(new EC.EffectPass(cam, _bloomEffect));
      }

      // Vignette
      if (EC.VignetteEffect) {
        _vignetteEffect = new EC.VignetteEffect({ darkness: 0, offset: 0.3 });
        _composer.addPass(new EC.EffectPass(cam, _vignetteEffect));
      }

      // Glitch
      if (EC.GlitchEffect) {
        _glitchEffect = new EC.GlitchEffect({ delay: new THREE.Vector2(1, 3), duration: new THREE.Vector2(0.1, 0.3), strength: new THREE.Vector2(0, 0) });
        _composer.addPass(new EC.EffectPass(cam, _glitchEffect));
      }

      _ready = true;
      console.log('[PMNDRS] Composer built — bloom, vignette, glitch ready');
      return true;
    } catch(e) {
      console.log('[PMNDRS] Composer build error:', e.message);
      return false;
    }
  }

  // ═══════════════════════════════════════════
  //  HOOK RENDER LOOP
  // ═══════════════════════════════════════════
  function hookRender() {
    if (!_composer) return;
    if (typeof builderRenderer === 'undefined' || !builderRenderer) return;

    // Only hook if not already hooked
    if (builderRenderer._pmndrsHooked) return;

    var origRender = builderRenderer.render;
    builderRenderer.render = function(scene, camera) {
      if (_ready && _composer && _settings.bloom || _settings.vignette || _settings.glitch) {
        try { _composer.render(); } catch(e) { origRender.call(builderRenderer, scene, camera); }
      } else {
        origRender.call(builderRenderer, scene, camera);
      }
    };
    builderRenderer._pmndrsHooked = true;
    console.log('[PMNDRS] Render loop hooked');
  }

  // ═══════════════════════════════════════════
  //  APPLY SETTINGS
  // ═══════════════════════════════════════════
  function apply() {
    // Bloom
    if (_bloomEffect) {
      _bloomEffect.intensity = _settings.bloom ? _settings.bloomIntensity : 0;
    }
    // Vignette
    if (_vignetteEffect) {
      _vignetteEffect.darkness = _settings.vignette ? _settings.vignetteDarkness : 0;
    }
    // Glitch
    if (_glitchEffect) {
      _glitchEffect.strength.x = _settings.glitch ? 0.02 : 0;
      _glitchEffect.strength.y = _settings.glitch ? 0.04 : 0;
    }
    // FOV
    var cam = (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);
    if (cam && cam.fov) { cam.fov = _settings.fov; cam.updateProjectionMatrix(); }
    // Wireframe
    if (typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) { if (o.material && o.material.wireframe !== undefined) o.material.wireframe = _settings.wireframe; });
    }
    console.log('[PMNDRS] Applied: bloom=' + _settings.bloom + ' vignette=' + _settings.vignette + ' glitch=' + _settings.glitch);
  }

  // ═══════════════════════════════════════════
  //  PANEL
  // ═══════════════════════════════════════════
  function showPanel() {
    if (window.Panel && window.Panel.create) {
      window.Panel.create('pmndrsfx', { icon:'✨', title:'POST FX (pmndrs)', accent:'#b388ff', width:380, height:420 });
      window.Panel.setContent('pmndrsfx', buildHTML());
      window.Panel.toggle('pmndrsfx');
      return;
    }
    var ex = document.getElementById('pmndrs-panel');
    if (ex) { ex.remove(); return; }
    var p = document.createElement('div'); p.id = 'pmndrs-panel'; p.className = 'scape-ui';
    p.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:380px;max-height:460px;background:rgba(5,5,10,0.97);border:1px solid rgba(176,136,255,0.3);border-radius:14px;padding:14px;z-index:99995;font-family:monospace;overflow-y:auto;';
    p.innerHTML = buildHTML();
    document.body.appendChild(p);
  }

  function buildHTML() {
    var h = '<div style="color:#b388ff;font-size:12px;font-weight:600;margin-bottom:4px;">✨ POST FX (pmndrs/postprocessing)</div>';
    h += '<div style="color:#555;font-size:7px;margin-bottom:8px;">' + (_ready ? '✅ Pipeline active' : '⏳ Loading...') + '</div>';

    // Toggles
    var toggles = [['✨ Bloom', 'bloom'], ['🔘 Vignette', 'vignette'], ['📺 Glitch', 'glitch'], ['🔲 Wireframe', 'wireframe']];
    h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:6px;">';
    toggles.forEach(function(t) {
      h += '<label style="display:flex;justify-content:space-between;align-items:center;padding:4px 6px;background:rgba(255,255,255,0.02);border-radius:6px;color:#ccc;font-size:9px;cursor:pointer;">' + t[0] +
        '<input type="checkbox" ' + (_settings[t[1]]?'checked':'') + ' onchange="window._pmndrsSet(\'' + t[1] + '\',this.checked)" style="accent-color:#b388ff;"></label>';
    });
    h += '</div>';

    // FOV
    h += '<div style="margin-bottom:6px;"><span style="color:#888;font-size:8px;">📐 FOV: ' + _settings.fov + '°</span>';
    h += '<input type="range" min="30" max="120" value="' + _settings.fov + '" oninput="this.previousElementSibling.textContent=\'📐 FOV: \'+this.value+\'°\';window._pmndrsSet(\'fov\',parseInt(this.value))" style="width:100%;"></div>';

    if (_settings.bloom) {
      h += '<div style="margin-bottom:6px;"><span style="color:#888;font-size:8px;">Bloom: ' + _settings.bloomIntensity.toFixed(2) + '</span>';
      h += '<input type="range" min="0.05" max="2" step="0.05" value="' + _settings.bloomIntensity + '" oninput="this.previousElementSibling.textContent=\'Bloom: \'+parseFloat(this.value).toFixed(2);window._pmndrsSet(\'bloomIntensity\',parseFloat(this.value))" style="width:100%;"></div>';
    }

    h += '<div style="margin-top:4px;display:flex;gap:4px;">';
    h += '<button class="scape-btn green" style="font-size:8px;flex:1;" onclick="window._pmndrsRebuild();">🔄 Rebuild Pipeline</button>';
    h += '<button class="scape-btn" style="font-size:8px;flex:1;" onclick="console.log(\'Globals:\',Object.keys(window).filter(k=>k.includes(\'Effect\')||k.includes(\'Composer\')||k.includes(\'Pass\')||k.includes(\'Bloom\')||k.includes(\'Glitch\')).join(\', \'))">🔍 Debug</button>';
    h += '</div>';

    h += '<div style="color:#555;font-size:7px;margin-top:4px;">pmndrs/postprocessing v6 — modern GPU effects</div>';
    return h;
  }

  function pmndrsSet(key, value) {
    _settings[key] = value; save(); apply();
    var p = document.querySelector('#pmndrs-panel, #panel-pmndrsfx');
    if (p) p.innerHTML = buildHTML();
  }

  window._pmndrsSet = pmndrsSet;
  window._pmndrsRebuild = function() { _ready = false; loadPMNDRS(function() { buildComposer(); hookRender(); apply(); }); };
  window._showCameraPanel = showPanel;

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  loadPMNDRS(function() {
    var attempts = 0;
    function tryBuild() {
      attempts++;
      if (buildComposer()) { hookRender(); apply(); }
      else if (attempts < 15) { setTimeout(tryBuild, 2000); }
      else { console.log('[PMNDRS] Failed to build after ' + attempts + ' attempts'); }
    }
    setTimeout(tryBuild, 2000);
  });

  console.log('[PMNDRS] Loading pmndrs/postprocessing from CDN...');
})();
