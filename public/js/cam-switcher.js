// ═══ CAMERA SWITCHER — enumerate ALL cameras, switch between them, test each ═══
// The user may be seeing through a different camera than builderCamera.
// This module finds every camera, names them, and lets you switch.

(function() {
  'use strict';

  var _allCameras = [];
  var _currentCameraIdx = 0;
  var _currentCamera = null;
  var _overlay = null;
  var _effectsActive = false;

  // ═══════════════════════════════════════════
  //  FIND EVERY CAMERA IN THE SCENE
  // ═══════════════════════════════════════════
  function findAllCameras() {
    _allCameras = [];
    if (typeof THREE === 'undefined') return [];

    // 1. Check known globals
    var knownGlobals = ['builderCamera', 'camera', 'activeCamera', 'mainCamera', 'viewCamera', 'userCamera', 'roomCamera', 'playerCamera', 'orbitCamera', 'editCamera'];
    knownGlobals.forEach(function(name) {
      if (typeof window[name] !== 'undefined' && window[name] && window[name].isCamera) {
        _allCameras.push({ name: name, cam: window[name], source: 'global' });
      }
    });

    // 2. Scan ALL window properties for cameras
    for (var key in window) {
      try {
        var val = window[key];
        if (val && val.isCamera && !_allCameras.find(function(c) { return c.cam === val; })) {
          _allCameras.push({ name: key, cam: val, source: 'discovered' });
        }
      } catch(e) {}
    }

    // 3. Scan builderScene for cameras
    if (typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) {
        if (o.isCamera && !_allCameras.find(function(c) { return c.cam === o; })) {
          var name = o.name || ('SceneCamera_' + _allCameras.length);
          _allCameras.push({ name: name, cam: o, source: 'scene' });
        }
      });
    }

    console.log('[CamSwitch] Found ' + _allCameras.length + ' cameras:');
    _allCameras.forEach(function(c, i) {
      console.log('  ' + i + '. ' + c.name + ' [' + c.source + '] FOV:' + (c.cam.fov || '?') + ' pos:' + (c.cam.position ? c.cam.position.x.toFixed(1)+','+c.cam.position.y.toFixed(1)+','+c.cam.position.z.toFixed(1) : '?'));
    });

    return _allCameras;
  }

  // ═══════════════════════════════════════════
  //  SWITCH TO A SPECIFIC CAMERA
  // ═══════════════════════════════════════════
  function switchToCamera(idx) {
    if (idx < 0 || idx >= _allCameras.length) return;
    _currentCameraIdx = idx;
    _currentCamera = _allCameras[idx].cam;

    // Try to set the main render target camera
    // Try known patterns for OrbitControls target
    if (typeof builderControls !== 'undefined' && builderControls && builderControls.object) {
      builderControls.object = _currentCamera;
      console.log('[CamSwitch] Set OrbitControls.object to', _allCameras[idx].name);
    }
    if (typeof OrbitControls !== 'undefined' && window.controls && window.controls.object) {
      window.controls.object = _currentCamera;
    }

    // Show status
    showStatus('📷 Active: ' + _allCameras[idx].name + ' (FOV:' + (_currentCamera.fov || '?') + '°)');
    
    // Apply effects to this camera
    if (_effectsActive) applyCurrentEffects();
    
    return _allCameras[idx];
  }

  function switchNext() {
    _currentCameraIdx = (_currentCameraIdx + 1) % _allCameras.length;
    return switchToCamera(_currentCameraIdx);
  }

  function switchPrev() {
    _currentCameraIdx = (_currentCameraIdx - 1 + _allCameras.length) % _allCameras.length;
    return switchToCamera(_currentCameraIdx);
  }

  // ═══════════════════════════════════════════
  //  TEST: does modifying this camera change what we see?
  // ═══════════════════════════════════════════
  function testCurrentCamera() {
    if (!_currentCamera || !_currentCamera.fov) {
      console.log('[CamSwitch] Current camera has no FOV control');
      return false;
    }

    // Find visible canvas
    var canvas = null;
    document.querySelectorAll('canvas').forEach(function(c) {
      if (c.width > 100 && c.height > 100 && c.style.display !== 'none' && !c.id.includes('gaussian') && !c.id.includes('navigator')) {
        canvas = c;
      }
    });

    if (!canvas) { console.log('[CamSwitch] No visible canvas found'); return false; }

    // Toggle FOV drastically and watch for visual change
    var origFov = _currentCamera.fov;
    var testFov = origFov < 90 ? 120 : 30;
    
    _currentCamera.fov = testFov;
    _currentCamera.updateProjectionMatrix();
    
    console.log('[CamSwitch] TEST: ' + _allCameras[_currentCameraIdx].name + ' FOV ' + origFov + ' → ' + testFov + ' — Does the view change?');
    showStatus('🧪 Testing: FOV ' + origFov + '° → ' + testFov + '° — See any change? (reverting in 2s)');

    setTimeout(function() {
      _currentCamera.fov = origFov;
      _currentCamera.updateProjectionMatrix();
      showStatus('📷 ' + _allCameras[_currentCameraIdx].name + ' (FOV:' + origFov + '°)');
    }, 2000);

    return true;
  }

  // ═══════════════════════════════════════════
  //  APPLY EFFECTS TO CURRENT CAMERA
  // ═══════════════════════════════════════════
  function applyCurrentEffects() {
    if (!_currentCamera) return;

    // Toggle wireframe on all meshes as a visible test
    if (typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) {
        if (o.material && o.material.wireframe !== undefined) {
          o.material.wireframe = !o.material.wireframe;
        }
      });
      setTimeout(function() {
        builderScene.traverse(function(o) {
          if (o.material && o.material.wireframe !== undefined) {
            o.material.wireframe = !o.material.wireframe;
          }
        });
      }, 2000);
      console.log('[CamSwitch] Wireframe flash — did you see it? This tests if builderScene is the active scene.');
    }

    // FOV pulse
    if (_currentCamera.fov) {
      var orig = _currentCamera.fov;
      _currentCamera.fov = orig < 90 ? 100 : 50;
      _currentCamera.updateProjectionMatrix();
      setTimeout(function() {
        _currentCamera.fov = orig;
        _currentCamera.updateProjectionMatrix();
      }, 1500);
      console.log('[CamSwitch] FOV pulse on ' + _allCameras[_currentCameraIdx].name + ' — did the view zoom?');
    }
  }

  // ═══════════════════════════════════════════
  //  STATUS OVERLAY
  // ═══════════════════════════════════════════
  function showStatus(msg) {
    if (!_overlay) {
      _overlay = document.createElement('div');
      _overlay.id = 'camswitch-status';
      _overlay.style.cssText = 'position:fixed;top:36px;left:50%;transform:translateX(-50%);z-index:99999;padding:6px 16px;background:rgba(0,188,212,0.9);color:#fff;border-radius:14px;font-family:monospace;font-size:10px;pointer-events:none;transition:all 0.3s;';
      document.body.appendChild(_overlay);
    }
    _overlay.textContent = msg;
    _overlay.style.opacity = '1';
    clearTimeout(_overlay._timer);
    _overlay._timer = setTimeout(function() { _overlay.style.opacity = '0'; }, 3000);
  }

  // ═══════════════════════════════════════════
  //  PANEL — camera browser
  // ═══════════════════════════════════════════
  function showPanel() {
    findAllCameras();

    if (window.Panel && window.Panel.create) {
      window.Panel.create('camswitch', { icon:'📷', title:'CAMERA SWITCHER', accent:'#00bcd4', width:400, height:440 });
      window.Panel.setContent('camswitch', buildHTML());
      window.Panel.toggle('camswitch');
      return;
    }
    var ex = document.getElementById('camswitch-panel');
    if (ex) { ex.remove(); return; }
    var p = document.createElement('div'); p.id = 'camswitch-panel'; p.className = 'scape-ui';
    p.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:400px;max-height:500px;background:rgba(5,5,10,0.97);border:1px solid rgba(0,188,212,0.3);border-radius:14px;padding:14px;z-index:99995;font-family:monospace;overflow-y:auto;';
    p.innerHTML = buildHTML();
    document.body.appendChild(p);
  }

  function buildHTML() {
    var h = '<div style="color:#00bcd4;font-size:12px;font-weight:600;margin-bottom:8px;">📷 CAMERA SWITCHER (' + _allCameras.length + ' found)</div>';

    // Camera list
    if (_allCameras.length === 0) {
      h += '<div style="color:#cc5555;padding:10px;">No cameras found. THREE.js may not be loaded yet.</div>';
    } else {
      h += '<div style="margin-bottom:8px;">';
      _allCameras.forEach(function(c, i) {
        var active = _currentCamera === c.cam;
        h += '<div style="padding:6px 8px;margin-bottom:2px;background:' + (active ? 'rgba(0,188,212,0.1)' : 'rgba(255,255,255,0.02)') + ';border-radius:6px;border:1px solid ' + (active ? 'rgba(0,188,212,0.3)' : 'rgba(255,255,255,0.03)') + ';display:flex;justify-content:space-between;align-items:center;cursor:pointer;" ' +
          'onclick="window._camSwitchTo(' + i + ');">' +
          '<div><span style="color:' + (active ? '#00bcd4' : '#ccc') + ';font-size:9px;">' + (active ? '→ ' : '') + c.name + '</span><span style="color:#555;font-size:7px;margin-left:4px;">[' + c.source + ']</span></div>' +
          '<div style="font-size:8px;color:#888;">FOV:' + (c.cam.fov || '?') + '</div></div>';
      });
      h += '</div>';

      // Action buttons
      h += '<div style="display:flex;gap:4px;margin-bottom:8px;">';
      h += '<button class="scape-btn" style="font-size:8px;flex:1;" onclick="window._camSwitchPrev();">◀ Prev</button>';
      h += '<button class="scape-btn" style="font-size:8px;flex:1;" onclick="window._camSwitchNext();">Next ▶</button>';
      h += '<button class="scape-btn green" style="font-size:8px;flex:1;" onclick="window._camTest();">🧪 Test FOV</button>';
      h += '<button class="scape-btn" style="font-size:8px;flex:1;" onclick="window._camFlashWireframe();">🔲 Flash Wireframe</button>';
      h += '</div>';

      if (_currentCamera) {
        h += '<div style="padding:8px;background:rgba(0,188,212,0.05);border-radius:8px;font-size:8px;">';
        h += '<span style="color:#00bcd4;">ACTIVE:</span> ' + _allCameras[_currentCameraIdx].name + '<br>';
        h += 'FOV: ' + (_currentCamera.fov || '?') + '° | Type: ' + (_currentCamera.isPerspectiveCamera ? 'Perspective' : 'Orthographic') + '<br>';
        if (_currentCamera.position) {
          h += 'Pos: ' + _currentCamera.position.x.toFixed(1) + ', ' + _currentCamera.position.y.toFixed(1) + ', ' + _currentCamera.position.z.toFixed(1);
        }
        h += '</div>';
      }
    }

    h += '<div style="color:#555;font-size:7px;margin-top:8px;">Switch cameras to find which one controls your view. Test FOV to verify. Flash wireframe to verify scene.</div>';
    return h;
  }

  // ═══════════════════════════════════════════
  //  EXPORT + INIT
  // ═══════════════════════════════════════════
  window._camSwitchTo = function(idx) { switchToCamera(idx); var p = document.querySelector('#camswitch-panel, #panel-camswitch'); if (p) p.innerHTML = buildHTML(); };
  window._camSwitchNext = function() { switchNext(); var p = document.querySelector('#camswitch-panel, #panel-camswitch'); if (p) p.innerHTML = buildHTML(); };
  window._camSwitchPrev = function() { switchPrev(); var p = document.querySelector('#camswitch-panel, #panel-camswitch'); if (p) p.innerHTML = buildHTML(); };
  window._camTest = function() { testCurrentCamera(); };
  window._camFlashWireframe = function() { applyCurrentEffects(); };
  window._showCameraPanel = showPanel;

  // Auto-discover after scene loads
  setTimeout(function() {
    findAllCameras();
    if (_allCameras.length > 0) {
      // Start with builderCamera if available
      var builderIdx = _allCameras.findIndex(function(c) { return c.name === 'builderCamera'; });
      if (builderIdx >= 0) switchToCamera(builderIdx);
      else switchToCamera(0);
      
      // Run initial test
      setTimeout(function() { testCurrentCamera(); }, 2000);
    }
  }, 6000);

  // Re-scan periodically for new cameras
  setInterval(function() { findAllCameras(); }, 30000);

  console.log('[CamSwitch] Camera switcher loaded — finds ALL cameras, lets you switch');
})();
