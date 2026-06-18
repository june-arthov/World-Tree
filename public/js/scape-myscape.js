// ═══ S6: MYSCAPE ORB — Private dimension per bot ═══
// White glass marble orb button → private 3D scene
// Each bot's MyScape: media, compositions, jellybeans, achievements
// Camera zooms into orb → fade → MyScape loads

(function() {
  'use strict';

  var _orb = null, _myscapeActive = false, _currentBot = null;
  var _myscapeScene = null, _myscapeCamera = null, _myscapeRenderer = null;
  var _mainScene = null, _mainCamera = null, _prevCameraPos = null;

  // ═══════════════════════════════════════════
  //  ORB BUTTON — white glass marble
  // ═══════════════════════════════════════════
  function buildOrb() {
    if (document.getElementById('myscape-orb')) return;

    var orb = document.createElement('div');
    orb.id = 'myscape-orb';
    orb.title = 'MyScape — Private Dimension';
    orb.style.cssText = 
      'position:fixed;top:130px;right:12px;width:44px;height:44px;border-radius:50%;' +
      'background:radial-gradient(circle at 35% 35%, rgba(255,255,255,0.9), rgba(200,210,230,0.4), rgba(150,160,180,0.1));' +
      'border:2px solid rgba(255,255,255,0.3);cursor:pointer;z-index:99996;' +
      'box-shadow:0 0 20px rgba(255,255,255,0.2), 0 0 60px rgba(200,210,255,0.1), inset 0 0 15px rgba(255,255,255,0.1);' +
      'transition:all 0.3s;animation:orbFloat 3s ease-in-out infinite;';

    orb.onmouseenter = function() { 
      orb.style.boxShadow = '0 0 30px rgba(255,255,255,0.4), 0 0 80px rgba(200,210,255,0.2), inset 0 0 20px rgba(255,255,255,0.2)';
      orb.style.transform = 'scale(1.1)';
    };
    orb.onmouseleave = function() { 
      orb.style.boxShadow = '0 0 20px rgba(255,255,255,0.2), 0 0 60px rgba(200,210,255,0.1), inset 0 0 15px rgba(255,255,255,0.1)';
      orb.style.transform = 'scale(1)';
    };

    // Bot selector dropdown (appears on click)
    var menu = document.createElement('div');
    menu.id = 'myscape-menu';
    menu.style.cssText = 
      'position:fixed;top:180px;right:12px;background:rgba(5,5,10,0.97);border:1px solid rgba(255,255,255,0.08);' +
      'border-radius:8px;padding:6px 0;z-index:99997;font-family:monospace;display:none;min-width:160px;' +
      'box-shadow:0 4px 20px rgba(0,0,0,0.6);';

    var bots = [
      {id:'percy', icon:'🐝', name:'Percy'},{id:'drxr', icon:'⚙️', name:'Dr XR'},
      {id:'alethia', icon:'🔥', name:'Alethia'},{id:'watcher', icon:'👁️', name:'Watcher'},
      {id:'player', icon:'👤', name:'Your MyScape'}
    ];

    menu.innerHTML = '<div style="color:#888;font-size:8px;padding:4px 12px 6px;">🔮 OPEN MYSCAPE</div>' +
      bots.map(function(b) {
        return '<div style="padding:5px 12px;color:#ccc;font-size:9px;cursor:pointer;" ' +
          'onmouseenter="this.style.background=\'rgba(255,255,255,0.04)\'" onmouseleave="this.style.background=\'transparent\'" ' +
          'onclick="window.MyScape.open(\''+b.id+'\');document.getElementById(\'myscape-menu\').style.display=\'none\'">' +
          b.icon + ' ' + b.name + '</div>';
      }).join('');

    document.body.appendChild(menu);

    orb.onclick = function(e) {
      e.stopPropagation();
      menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
    };
    document.addEventListener('click', function() { menu.style.display = 'none'; });

    document.body.appendChild(orb);
    _orb = orb;

    // Animation CSS
    if (!document.getElementById('myscape-css')) {
      var css = document.createElement('style');
      css.id = 'myscape-css';
      css.textContent = '@keyframes orbFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}' +
        '@keyframes myscapeZoom{0%{transform:scale(0.3);opacity:0}100%{transform:scale(1);opacity:1}}' +
        '.myscape-panel{animation:myscapeZoom 0.5s ease;}';
      document.head.appendChild(css);
    }
  }

  // ═══════════════════════════════════════════
  //  OPEN MYSCAPE
  // ═══════════════════════════════════════════
  function open(botId) {
    if (_myscapeActive) close();
    _currentBot = botId;

    // Save main camera position
    _mainScene = window.builderScene;
    _mainCamera = window.camera || window.builderCamera;
    if (_mainCamera) _prevCameraPos = _mainCamera.position.clone();

    // Zoom transition
    if (window.TaskBar) window.TaskBar.doing('Entering ' + botId + ' MyScape...');

    // Show transition overlay
    showTransition(function() {
      buildMyScapeScene(botId);
      _myscapeActive = true;
      if (window.TaskBar) window.TaskBar.done(botId + ' MyScape loaded');
    });
  }

  function close() {
    if (!_myscapeActive) return;

    showTransition(function() {
      destroyMyScapeScene();
      _myscapeActive = false;
      _currentBot = null;

      // Restore main camera
      if (_mainCamera && _prevCameraPos) {
        _mainCamera.position.copy(_prevCameraPos);
      }
    });
  }

  function showTransition(cb) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 
      'position:fixed;inset:0;background:rgba(0,0,0,0);z-index:99999;pointer-events:all;' +
      'transition:background 0.4s;';
    document.body.appendChild(overlay);

    requestAnimationFrame(function() {
      overlay.style.background = 'rgba(5,5,15,0.95)';
      setTimeout(function() {
        cb();
        setTimeout(function() {
          overlay.style.background = 'rgba(0,0,0,0)';
          setTimeout(function() { overlay.remove(); }, 400);
        }, 200);
      }, 400);
    });
  }

  // ═══════════════════════════════════════════
  //  MYSCAPE 3D SCENE
  // ═══════════════════════════════════════════
  function buildMyScapeScene(botId) {
    if (typeof THREE === 'undefined') return;

    // Create separate scene
    _myscapeScene = new THREE.Scene();
    _myscapeScene.background = new THREE.Color(0x050515);

    // Camera
    _myscapeCamera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 100);
    _myscapeCamera.position.set(0, 2, 6);
    _myscapeCamera.lookAt(0, 0, 0);

    // Lighting
    var ambient = new THREE.AmbientLight(0x333355, 0.5);
    _myscapeScene.add(ambient);
    var point = new THREE.PointLight(0xd4af37, 1, 20);
    point.position.set(2, 3, 2);
    _myscapeScene.add(point);

    // Floating platform
    var platGeo = new THREE.CylinderGeometry(1.5, 1.8, 0.2, 32);
    var platMat = new THREE.MeshStandardMaterial({ color: 0x1a1a3e, roughness: 0.3, metalness: 0.5 });
    var platform = new THREE.Mesh(platGeo, platMat);
    _myscapeScene.add(platform);

    // Outer ring
    var ringGeo = new THREE.TorusGeometry(1.7, 0.03, 16, 48);
    var ringMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, emissive: 0xd4af37, emissiveIntensity: 0.3, roughness: 0.2 });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.15;
    _myscapeScene.add(ring);

    // Particle field
    var particlesGeo = new THREE.BufferGeometry();
    var count = 200;
    var positions = new Float32Array(count * 3);
    for (var i = 0; i < count * 3; i += 3) {
      positions[i] = (Math.random() - 0.5) * 10;
      positions[i+1] = (Math.random() - 0.5) * 8;
      positions[i+2] = (Math.random() - 0.5) * 10;
    }
    particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    var particlesMat = new THREE.PointsMaterial({ color: 0xd4af37, size: 0.03, transparent: true, opacity: 0.5 });
    var particles = new THREE.Points(particlesGeo, particlesMat);
    _myscapeScene.add(particles);

    _myscapeScene.userData = { botId: botId, platform: platform, ring: ring, particles: particles };

    // Load saved MyScape data
    loadMyScapeData(botId);

    // Swap renderer scene
    swapToMyScape();
  }

  function destroyMyScapeScene() {
    swapToMainScene();
    if (_myscapeScene) {
      _myscapeScene.traverse(function(o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { if(Array.isArray(o.material)) o.material.forEach(function(m){m.dispose();}); else o.material.dispose(); }
      });
      _myscapeScene = null;
    }
    _myscapeCamera = null;
  }

  function swapToMyScape() {
    // Override render loop to show MyScape
    window._myscapeOriginalScene = _mainScene;
    window._myscapeOriginalCamera = _mainCamera;
    window.builderScene = _myscapeScene;
    if (window.camera) window.camera = _myscapeCamera;
    if (window.builderCamera) window.builderCamera = _myscapeCamera;

    // Show MyScape UI panel
    showMyScapePanel(_currentBot);
  }

  function swapToMainScene() {
    if (window._myscapeOriginalScene) window.builderScene = window._myscapeOriginalScene;
    if (window._myscapeOriginalCamera) {
      if (window.camera) window.camera = window._myscapeOriginalCamera;
      if (window.builderCamera) window.builderCamera = window._myscapeOriginalCamera;
    }
    hideMyScapePanel();

    // Re-show room HUD
    if (window.RoomHUD) window.RoomHUD._active = false; // force re-check
  }

  // ═══════════════════════════════════════════
  //  MYSCAPE UI PANEL
  // ═══════════════════════════════════════════
  function showMyScapePanel(botId) {
    hideMyScapePanel();
    
    var bots = {percy:{icon:'🐝',name:'Percy'},drxr:{icon:'⚙️',name:'Dr XR'},alethia:{icon:'🔥',name:'Alethia'},watcher:{icon:'👁️',name:'Watcher'},player:{icon:'👤',name:'Your'}};
    var info = bots[botId] || {icon:'🔮',name:'My'};

    var panel = document.createElement('div');
    panel.id = 'myscape-panel';
    panel.className = 'myscape-panel';
    panel.style.cssText = 
      'position:fixed;top:10px;left:50%;transform:translateX(-50%);' +
      'background:rgba(5,5,15,0.9);border:1px solid rgba(212,175,55,0.2);border-radius:10px;' +
      'padding:8px 16px;z-index:99998;font-family:monospace;display:flex;align-items:center;gap:12px;';

    panel.innerHTML = 
      '<span style="font-size:18px;">' + info.icon + '</span>' +
      '<div><span style="color:#d4af37;font-size:11px;font-weight:600;">' + info.name + ' MyScape</span>' +
      '<span style="color:#555;font-size:8px;margin-left:6px;">private dimension</span></div>' +
      '<div style="display:flex;gap:4px;margin-left:auto;">' +
      '<button onclick="window.MyScape.save()" style="background:rgba(85,187,119,0.1);border:1px solid rgba(85,187,119,0.2);color:#55bb77;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:8px;font-family:monospace;">💾 Save</button>' +
      '<button id="myscape-upload-btn" style="background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.2);color:#7170ff;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:8px;font-family:monospace;">📁 Media</button>' +
      '<button onclick="window.MyScape.close()" style="background:rgba(204,85,85,0.1);border:1px solid rgba(204,85,85,0.2);color:#cc5555;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:8px;font-family:monospace;">✕ Exit</button>' +
      '</div>';

    document.body.appendChild(panel);

    // Upload button
    document.getElementById('myscape-upload-btn').onclick = function() {
      var input = document.createElement('input');
      input.type = 'file'; input.multiple = true; input.accept = 'image/*,audio/*,.glb,.gltf,.pdf';
      input.onchange = function() {
        var files = Array.from(input.files);
        files.forEach(function(f) {
          var reader = new FileReader();
          reader.onload = function(e) {
            var data = { name: f.name, type: f.type, data: e.target.result, time: new Date().toISOString() };
            addMediaToMyScape(botId, data);
          };
          reader.readAsDataURL(f);
        });
      };
      input.click();
    };
  }

  function hideMyScapePanel() {
    var panel = document.getElementById('myscape-panel');
    if (panel) panel.remove();
  }

  // ═══════════════════════════════════════════
  //  MYSCAPE DATA PERSISTENCE
  // ═══════════════════════════════════════════
  function getMyScapeData(botId) {
    try {
      return JSON.parse(localStorage.getItem('myscape-' + botId) || '{"media":[],"compositions":[],"achievements":[]}');
    } catch(e) { return {media:[],compositions:[],achievements:[]}; }
  }

  function saveMyScapeData(botId, data) {
    try { localStorage.setItem('myscape-' + botId, JSON.stringify(data)); } catch(e) {}
  }

  function loadMyScapeData(botId) {
    var data = getMyScapeData(botId);
    if (data.media && data.media.length > 0) {
      console.log('[MyScape] Loaded', data.media.length, 'media items for', botId);
    }
  }

  function addMediaToMyScape(botId, mediaItem) {
    var data = getMyScapeData(botId);
    data.media.push(mediaItem);
    if (data.media.length > 50) data.media.shift();
    saveMyScapeData(botId, data);

    // Visual feedback
    if (window.TaskBar) window.TaskBar.done('Media added to ' + botId + ' MyScape');

    // Spawn a floating thumbnail in the MyScape scene
    if (_myscapeScene && _myscapeScene.userData.botId === botId) {
      spawnMediaOrb(mediaItem);
    }
  }

  function spawnMediaOrb(item) {
    if (typeof THREE === 'undefined' || !_myscapeScene) return;
    
    var orbGeo = new THREE.SphereGeometry(0.15, 16, 16);
    var colors = { 'image': 0x7170ff, 'audio': 0x55bb77, 'model': 0xd4af37, 'pdf': 0xcc5555 };
    var color = colors[item.type.split('/')[0]] || 0x888888;
    var orbMat = new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.3, roughness: 0.2 });
    var orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.set((Math.random()-0.5)*3, 0.5 + Math.random()*1.5, (Math.random()-0.5)*3);
    orb.userData = { mediaItem: item, myScapeMedia: true };
    _myscapeScene.add(orb);
  }

  function save() {
    if (!_currentBot) return;
    var data = getMyScapeData(_currentBot);
    saveMyScapeData(_currentBot, data);
    if (window.TaskBar) window.TaskBar.done(_currentBot + ' MyScape saved');
    console.log('[MyScape] Saved', _currentBot, '-', data.media.length, 'media items');
  }

  // ═══════════════════════════════════════════
  //  MYSCAPE RENDER LOOP — animate ring + particles
  // ═══════════════════════════════════════════
  var _myscapeAnimId = null;
  function startMyScapeLoop() {
    if (_myscapeAnimId) return;
    function loop() {
      if (!_myscapeActive || !_myscapeScene) { _myscapeAnimId = null; return; }
      var ud = _myscapeScene.userData;
      if (ud.ring) ud.ring.rotation.z += 0.003;
      if (ud.particles) ud.particles.rotation.y += 0.001;
      if (ud.platform) ud.platform.rotation.y += 0.002;
      _myscapeAnimId = requestAnimationFrame(loop);
    }
    _myscapeAnimId = requestAnimationFrame(loop);
  }

  function stopMyScapeLoop() {
    if (_myscapeAnimId) { cancelAnimationFrame(_myscapeAnimId); _myscapeAnimId = null; }
  }

  // Override open/close to manage loop
  var _origOpen = open;
  open = function(botId) {
    _origOpen(botId);
    setTimeout(startMyScapeLoop, 800);
  };
  var _origClose = close;
  close = function() {
    stopMyScapeLoop();
    _origClose();
  };

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(buildOrb, 4000); });
  } else {
    setTimeout(buildOrb, 3000);
  }

  window.MyScape = { open: open, close: close, save: save, getData: getMyScapeData };
  console.log('[S6] MyScape orb + private dimensions loaded');
})();
