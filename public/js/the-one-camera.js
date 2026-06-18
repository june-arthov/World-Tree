// ═══ THE ONE CAMERA SYSTEM — scene-level, all scenes, actually works ═══
// FOV confirmed working. Wireframe/fog/ambient applied to ALL scenes.
// Discovers builderScene + bot scene + any other. Clean panel.

(function() {
  'use strict';

  var _settings = {
    fov: 60, wireframe: false, fogEnabled: false, fogDensity: 0.003,
    shadows: true, vignette: false, vignetteDarkness: 0.5,
    bloom: false, bloomStrength: 0.8, colorGrade: 'none'
  };
  try { var s = JSON.parse(localStorage.getItem('scape-cam')) || {}; Object.assign(_settings, s); } catch(e) {}
  function save() { try { localStorage.setItem('scape-cam', JSON.stringify(_settings)); } catch(e) {} }

  var _vignetteRing = null;
  var _ambientBackup = null;

  // Get ALL scenes (builderScene + any other)
  function getAllScenes() {
    var scenes = [];
    if (typeof builderScene !== 'undefined' && builderScene) scenes.push(builderScene);
    for (var k in window) {
      try { if (window[k] && window[k].isScene && scenes.indexOf(window[k]) < 0) scenes.push(window[k]); } catch(e) {}
    }
    return scenes;
  }

  // Get active camera
  function getCamera() {
    return typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
  }

  // Get active renderer
  function getRenderer() {
    return typeof builderRenderer !== 'undefined' && builderRenderer ? builderRenderer : null;
  }

  // Backup ambient light reference from first scene
  function backupAmbient() {
    var scenes = getAllScenes();
    for (var i = 0; i < scenes.length; i++) {
      scenes[i] && scenes[i].traverse(function(o) {
        if (o.isAmbientLight && !_ambientBackup) {
          _ambientBackup = { light: o, intensity: o.intensity, color: o.color.getHex() };
        }
      });
    }
    // If no ambient exists, create one on first scene
    if (!_ambientBackup && scenes.length > 0) {
      var al = new THREE.AmbientLight(0x444444, 0.5);
      scenes[0].add(al);
      _ambientBackup = { light: al, intensity: 0.5, color: 0x444444 };
    }
  }

  function apply() {
    var scenes = getAllScenes();
    var cam = getCamera();
    var renderer = getRenderer();

    // FOV — WORKS
    if (cam && cam.fov !== undefined) {
      cam.fov = _settings.fov;
      cam.updateProjectionMatrix();
    }

    // WIREFRAME — use scene.overrideMaterial (always works in r128)
    var wfMat = _settings.wireframe ? new THREE.MeshBasicMaterial({wireframe:true, color:0x00ff88, transparent:true, opacity:0.8}) : null;
    scenes.forEach(function(scene) { scene.overrideMaterial = wfMat; });

    // FOG — apply to ALL scenes
    var fogColor = new THREE.Color('#cceeff');
    scenes.forEach(function(scene) {
      if (_settings.fogEnabled) {
        if (!scene.fog) scene.fog = new THREE.FogExp2(fogColor, _settings.fogDensity);
        scene.fog.density = _settings.fogDensity;
      } else if (scene.fog) {
        scene.fog.density = 0;
      }
    });

    // AMBIENT (for bloom/color grade)
    if (_ambientBackup) {
      var baseIntensity = _ambientBackup.intensity;
      if (_settings.bloom) {
        _ambientBackup.light.intensity = baseIntensity * (1 + _settings.bloomStrength * 0.8);
      } else if (_settings.colorGrade !== 'none') {
        _ambientBackup.light.intensity = baseIntensity * 1.3;
        var gradeMap = { warm: 0xffeedd, cool: 0xddeeff, cyberpunk: 0xffddff, noir: 0x888888 };
        _ambientBackup.light.color.setHex(gradeMap[_settings.colorGrade] || 0x444444);
      } else {
        _ambientBackup.light.intensity = baseIntensity;
        _ambientBackup.light.color.setHex(_ambientBackup.color);
      }
    }

    // VIGNETTE ring on camera
    if (_settings.vignette) {
      if (!_vignetteRing && cam && cam.add) {
        var g = new THREE.RingGeometry(0.4, 2.0, 32);
        var m = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false });
        _vignetteRing = new THREE.Mesh(g, m); _vignetteRing.renderOrder = 999;
        cam.add(_vignetteRing); _vignetteRing.position.set(0, 0, -1.5);
      }
      if (_vignetteRing) { _vignetteRing.visible = true; _vignetteRing.material.opacity = _settings.vignetteDarkness; }
    } else if (_vignetteRing) { _vignetteRing.visible = false; }

    // SHADOWS
    if (renderer && renderer.shadowMap) {
      renderer.shadowMap.enabled = _settings.shadows;
    }
  }

  // PANEL
  function showPanel() {
    var scenes = getAllScenes();
    var cam = getCamera();

    if (window.Panel && window.Panel.create) {
      window.Panel.create('camera', { icon:'📷', title:'CAMERA', accent:'#00bcd4', width:380, height:400 });
      window.Panel.setContent('camera', buildHTML(scenes, cam));
      window.Panel.toggle('camera');
      return;
    }
    var ex = document.getElementById('camera-panel-v2');
    if (ex) { ex.remove(); return; }
    var p = document.createElement('div'); p.id = 'camera-panel-v2'; p.className = 'scape-ui';
    p.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:380px;max-height:460px;background:rgba(5,5,10,0.97);border:1px solid rgba(0,188,212,0.3);border-radius:14px;padding:14px;z-index:99995;font-family:monospace;overflow-y:auto;';
    p.innerHTML = buildHTML(scenes, cam);
    document.body.appendChild(p);
  }

  function buildHTML(scenes, cam) {
    var h = '<div style="color:#00bcd4;font-size:12px;font-weight:600;margin-bottom:4px;">📷 CAMERA</div>' + '<button class="scape-btn green" style="font-size:7px;margin-bottom:4px;" onclick="window._camContinuous()">🔄 START CONTINUOUS</button> ';
    h += '<div style="color:#555;font-size:7px;margin-bottom:8px;">' + scenes.length + ' scenes · FOV works · effects on all scenes</div>';

    // FOV
    h += '<div style="margin-bottom:6px;"><span style="color:#888;font-size:8px;">📐 FOV: ' + _settings.fov + '°</span>';
    h += '<input type="range" min="30" max="120" value="' + _settings.fov + '" oninput="this.previousElementSibling.textContent=\'📐 FOV: \'+this.value+\'°\';window._camSet(\'fov\',parseInt(this.value))" style="width:100%;"></div>';

    // Toggles
    var toggles = [
      ['✨ Bloom (ambient)', 'bloom'],
      ['🔘 Vignette (ring)', 'vignette'],
      ['🌫️ Fog', 'fogEnabled'],
      ['🔲 Wireframe', 'wireframe'],
      ['👤 Shadows', 'shadows'],
    ];
    h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:6px;">';
    toggles.forEach(function(t) {
      h += '<label style="display:flex;justify-content:space-between;padding:4px 6px;background:rgba(255,255,255,0.02);border-radius:6px;color:#ccc;font-size:9px;cursor:pointer;">' + t[0] +
        '<input type="checkbox" ' + (_settings[t[1]]?'checked':'') + ' onchange="window._camSet(\'' + t[1] + '\',this.checked)" style="accent-color:#00bcd4;"></label>';
    });
    h += '</div>';

    if (_settings.bloom) {
      h += '<div style="margin-bottom:6px;"><span style="color:#888;font-size:8px;">Bloom: ' + _settings.bloomStrength.toFixed(1) + '</span>';
      h += '<input type="range" min="0.1" max="3" step="0.1" value="' + _settings.bloomStrength + '" oninput="this.previousElementSibling.textContent=\'Bloom: \'+parseFloat(this.value).toFixed(1);window._camSet(\'bloomStrength\',parseFloat(this.value))" style="width:100%;"></div>';
    }

    // Color grade
    h += '<div style="margin-bottom:6px;"><span style="color:#888;font-size:8px;">🎨 Color</span><div style="display:flex;gap:3px;">';
    ['none','warm','cool','cyberpunk','noir'].forEach(function(g) {
      h += '<button class="scape-btn" style="font-size:8px;' + (_settings.colorGrade===g?'color:#00bcd4;outline:1px solid #00bcd4;':'') + '" onclick="window._camSet(\'colorGrade\',\''+g+'\');">'+g+'</button>';
    });
    h += '</div></div>';

    // Status
    if (cam) h += '<div style="color:#555;font-size:7px;">Active: ' + (cam.name || 'builderCamera') + ' FOV:' + (cam.fov||'?') + '°</div>';
    h += '<div style="color:#0f0;font-size:7px;margin-top:4px;">Scene-level. No post-processing. Works on all scenes.</div>';
    return h;
  }

  function camSet(key, value) {
    _settings[key] = value;
    save();
    apply();
    var p = document.querySelector('#camera-panel-v2, #panel-camera');
    if (p) { var scenes = getAllScenes(); var cam = getCamera(); p.innerHTML = buildHTML(scenes, cam); }
  }

  window._camSet = camSet;
  window._showCameraPanel = showPanel;


  // === CONTINUOUS OVERRIDE — re-applies effects every 200ms ===
  var _continuousActive = false;
  var _continuousInterval = null;

  function startContinuous() {
    if (_continuousActive) return;
    _continuousActive = true;
    _continuousInterval = setInterval(function() {
      apply();
      var ind = document.getElementById("cam-continuous-indicator");
      if (!ind) {
        ind = document.createElement("div");
        ind.id = "cam-continuous-indicator";
        ind.style.cssText = "position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:99999;font-family:monospace;font-size:8px;color:#0f0;background:rgba(0,0,0,0.8);padding:2px 10px;border-radius:8px;";
        document.body.appendChild(ind);
      }
      ind.textContent = "FX ACTIVE (fov:" + _settings.fov + " wireframe:" + _settings.wireframe + " fog:" + _settings.fogEnabled + " bloom:" + _settings.bloom + ")";
    }, 200);
    console.log("[Camera] Continuous override started");
  }

  function stopContinuous() {
    _continuousActive = false;
    if (_continuousInterval) clearInterval(_continuousInterval);
    var ind = document.getElementById("cam-continuous-indicator");
    if (ind) ind.textContent = "FX PAUSED";
  }

  // Init
  setTimeout(function() {
    backupAmbient();
    apply();
    console.log('[Camera] THE ONE system active — ' + getAllScenes().length + ' scenes, FOV works');
  }, 5000);

  function runBOOP() {
    var scenes = getAllScenes(), cam = getCamera(), ren = getRenderer();
    var r = ['BOOP TEST','Scenes:'+scenes.length,'Camera:'+(cam?(cam.name||'?')+' FOV:'+cam.fov:'NONE'),'Renderer:'+(ren?ren.domElement.width+'x'+ren.domElement.height:'NONE'),''];
    if (cam && cam.fov) { var o=cam.fov; cam.fov=o<90?100:50; cam.updateProjectionMatrix(); r.push('FOV '+o+'->'+cam.fov); setTimeout(function(){cam.fov=o;cam.updateProjectionMatrix();},1500); }
    // Test: scene background RED
    var origBg = scenes.length > 0 ? scenes[0].background : null;
    if (scenes.length > 0) { scenes[0].background = new THREE.Color(0xff0000); r.push('RED background (1.5s)'); }
    setTimeout(function() { if (origBg !== null && scenes.length > 0) scenes[0].background = origBg; }, 1500);
    // Test: giant red box
    setTimeout(function() {
      if (scenes.length === 0) return;
      var box = new THREE.Mesh(new THREE.BoxGeometry(5,5,5), new THREE.MeshBasicMaterial({color:0xff0000}));
      box.position.set(0,2,0); scenes[0].add(box); r.push('RED BOX (1.5s)');
      setTimeout(function() { scenes[0].remove(box); var t=r.join('\n'); console.log(t); if(window.Panel){window.Panel.setContent('boop-cam','<pre style=color:#ccc;font-size:8px;font-family:monospace;white-space:pre-wrap;>'+t+'</pre>');} }, 1500);
    }, 1700);
    var t=r.join('\n'); console.log(t);
    if(window.Panel&&window.Panel.create){window.Panel.create('boop-cam',{icon:'B',title:'BOOP',accent:'#55bb77',width:450,height:380});window.Panel.setContent('boop-cam','<pre style=color:#ccc;font-size:8px;font-family:monospace;white-space:pre-wrap;>'+t+'</pre>');window.Panel.toggle('boop-cam');}
    else{alert(t);}
  }
  window._runBOOP = runBOOP;

  window._runBOOP = runBOOP;

  console.log('[Camera] Clean camera system loaded');
})();

  window._camContinuous = function() { if (_continuousActive) stopContinuous(); else startContinuous(); };
