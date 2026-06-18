// ═══ PORTAL SYSTEM — 3D doorway objects + 2D transitions between scapes ═══
// Portal rings in 3D scene with particle effects, distance detection
// Transition manager: fade → leave → join → fade, multiplayer sync
// Dashboard buttons: per-room launch with player count

(function() {
  'use strict';

  var _portals = [];
  var _portalGroup = null;
  var _checkInterval = null;
  var _transitionOverlay = null;
  var TRANSITION_DURATION = 400;
  var PORTAL_RADIUS = 1.5; // walk within this to trigger

  // ═══════════════════════════════════════════
  //  CREATE PORTAL OBJECT (3D)
  // ═══════════════════════════════════════════
  function createPortal(data) {
    if (typeof THREE === 'undefined' || typeof builderScene === 'undefined') return null;

    if (!_portalGroup) {
      _portalGroup = new THREE.Group();
      _portalGroup.name = '__portal_system__';
      builderScene.add(_portalGroup);
    }

    // Ring
    var ringGeo = new THREE.TorusGeometry(1.0, 0.08, 16, 64);
    var ringMat = new THREE.MeshStandardMaterial({
      color: data.color || '#7170ff',
      emissive: data.color || '#7170ff',
      emissiveIntensity: 0.6,
      roughness: 0.3,
      metalness: 0.9,
    });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(data.x || 0, data.y || 1.5, data.z || 0);

    // Inner glow ring
    var innerGeo = new THREE.TorusGeometry(0.9, 0.03, 16, 64);
    var innerMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4 });
    var inner = new THREE.Mesh(innerGeo, innerMat);
    ring.add(inner);

    // Particles around portal
    var particleCount = 40;
    var pGeo = new THREE.BufferGeometry();
    var positions = new Float32Array(particleCount * 3);
    for (var i = 0; i < particleCount; i++) {
      var angle = (i / particleCount) * Math.PI * 2;
      positions[i*3] = Math.cos(angle) * 1.1;
      positions[i*3+1] = (Math.random() - 0.5) * 0.3;
      positions[i*3+2] = Math.sin(angle) * 1.1;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    var pMat = new THREE.PointsMaterial({
      color: data.color || '#7170ff',
      size: 0.05,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.8,
    });
    var particles = new THREE.Points(pGeo, pMat);
    ring.add(particles);

    // Label sprite
    if (data.label) {
      var canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 64;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = data.color || '#7170ff';
      ctx.font = 'bold 16px "JetBrains Mono",monospace';
      ctx.textAlign = 'center';
      ctx.fillText(data.label, 128, 36);
      var tex = new THREE.CanvasTexture(canvas);
      tex.minFilter = THREE.LinearFilter;
      var spriteMat = new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.8 });
      var sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(2, 0.5, 1);
      sprite.position.set(0, 1.5, 0);
      ring.add(sprite);
    }

    _portalGroup.add(ring);

    var portal = {
      mesh: ring,
      data: data,
      particles: particles,
      inner: inner,
    };
    _portals.push(portal);
    console.log('[Portal] Created: ' + (data.label || data.target) + ' at ' + data.x + ',' + data.y + ',' + data.z);
    return portal;
  }

  // ═══════════════════════════════════════════
  //  REMOVE ALL PORTALS
  // ═══════════════════════════════════════════
  function removeAllPortals() {
    _portals.forEach(function(p) {
      if (p.mesh) {
        if (p.mesh.geometry) p.mesh.geometry.dispose();
        if (p.mesh.material) p.mesh.material.dispose();
        if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
      }
    });
    _portals = [];
    if (_portalGroup && _portalGroup.parent) {
      _portalGroup.parent.remove(_portalGroup);
    }
    _portalGroup = null;
  }

  // ═══════════════════════════════════════════
  //  DISTANCE CHECK — detect player near portal
  // ═══════════════════════════════════════════
  function startDetection() {
    if (_checkInterval) return;
    _checkInterval = setInterval(function() {
      if (_portals.length === 0) return;
      var camera = typeof builderCamera !== 'undefined' ? builderCamera : null;
      if (!camera) return;

      _portals.forEach(function(portal) {
        var p = portal.mesh.position;
        var dx = camera.position.x - p.x;
        var dy = camera.position.y - p.y;
        var dz = camera.position.z - p.z;
        var dist = Math.sqrt(dx*dx + dy*dy + dz*dz);

        // Glow pulse based on distance
        var proximity = Math.max(0, 1 - dist / 5);
        portal.mesh.material.emissiveIntensity = 0.6 + proximity * 1.5;
        portal.inner.material.opacity = 0.1 + proximity * 0.8;
        portal.particles.material.opacity = 0.3 + proximity * 0.7;

        // Trigger transition
        if (dist < PORTAL_RADIUS && !portal._triggered) {
          portal._triggered = true;
          transitionToRoom(portal.data.target);
          setTimeout(function() { portal._triggered = false; }, 2000);
        }
      });
    }, 100); // 10Hz check
  }

  // ═══════════════════════════════════════════
  //  TRANSITION MANAGER
  // ═══════════════════════════════════════════
  function transitionToRoom(targetRoom, source) {
    if (_transitionOverlay) return; // already transitioning

    // Create overlay
    _transitionOverlay = document.createElement('div');
    _transitionOverlay.style.cssText = [
      'position:fixed;inset:0;z-index:100000;background:#08090a;',
      'opacity:0;transition:opacity ' + (TRANSITION_DURATION/1000) + 's;',
      'display:flex;align-items:center;justify-content:center;',
      'font-family:"JetBrains Mono",monospace;font-size:14px;color:#7170ff;',
    ].join('');
    _transitionOverlay.textContent = '◆ Entering ' + targetRoom + '...';
    document.body.appendChild(_transitionOverlay);

    // Fade in
    setTimeout(function() { _transitionOverlay.style.opacity = '1'; }, 20);

    // Leave current room
    var currentSlug = window._roomSlug || '';
    if (currentSlug && typeof window.leaveRoom === 'function') {
      try { window.leaveRoom(); } catch(e) {}
    }

    // Navigate to target room
    setTimeout(function() {
      var url;
      if (targetRoom.indexOf('dingdong') >= 0 || targetRoom.indexOf('localhost') >= 0) {
        // External app — open in new tab
        window.open('http://localhost:5175', '_blank');
        _transitionOverlay.style.opacity = '0';
        setTimeout(function() { if (_transitionOverlay) _transitionOverlay.remove(); _transitionOverlay = null; }, TRANSITION_DURATION);
        return;
      }

      // Same-site room
      if (targetRoom.indexOf('#') === 0 || targetRoom.indexOf('room/') >= 0) {
        window.location.hash = targetRoom.replace('#', '').replace('room/', '');
      } else if (targetRoom.indexOf('/') === 0) {
        window.location.pathname = targetRoom;
      } else {
        window.location.hash = 'room/' + targetRoom;
      }

      // Fade out handled by page reload
      setTimeout(function() {
        if (_transitionOverlay) { _transitionOverlay.style.opacity = '0'; }
        setTimeout(function() { if (_transitionOverlay) _transitionOverlay.remove(); _transitionOverlay = null; }, TRANSITION_DURATION + 100);
      }, 600);
    }, TRANSITION_DURATION);
  }

  // ═══════════════════════════════════════════
  //  SPAWN DEFAULT PORTALS
  // ═══════════════════════════════════════════
  function spawnDefaultPortals() {
    var slug = window._roomSlug || window.location.hash.replace('#', '').replace('room/', '') || '';

    if (slug.indexOf('sovrian') >= 0 || slug.indexOf('box') >= 0) {
      // Sovrian's Box Room → portals to DingDong and devroom
      createPortal({ target: 'dingdong', x: 8, y: 1.5, z: 0, color: '#7170ff', label: '🏛 DingDong' });
      createPortal({ target: 'devroom', x: -8, y: 1.5, z: 0, color: '#3fb950', label: '🏗 Dev Room' });
    } else if (slug.indexOf('dev') >= 0) {
      // Dev Room → portals to DingDong and sovrian
      createPortal({ target: 'dingdong', x: 5, y: 1.5, z: 0, color: '#7170ff', label: '🏛 DingDong' });
      createPortal({ target: 'sovrians-box-room', x: -5, y: 1.5, z: 0, color: '#7c3aed', label: '🌌 Sovrian Box' });
    } else if (slug.indexOf('my-awsome') >= 0) {
      createPortal({ target: 'dingdong', x: 0, y: 1.5, z: 5, color: '#7170ff', label: '🏛 DingDong' });
    }
  }

  // ═══════════════════════════════════════════
  //  TOGGLE PORTALS
  // ═══════════════════════════════════════════
  function togglePortals() {
    if (_portals.length > 0) {
      removeAllPortals();
      console.log('[Portal] All portals removed');
    } else {
      spawnDefaultPortals();
      console.log('[Portal] Default portals spawned');
    }
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(initCheck);
      setTimeout(function() {
        spawnDefaultPortals();
        startDetection();
        console.log('[Portal] System ready — ' + _portals.length + ' portals, detection active');
      }, 3000);
    }
  }, 500);

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.PortalSystem = {
    create: createPortal,
    removeAll: removeAllPortals,
    transition: transitionToRoom,
    toggle: togglePortals,
    spawn: spawnDefaultPortals,
    getPortals: function() { return _portals; },
  };

  console.log('[Portal] Portal system loaded — PortalSystem.create(), PortalSystem.transition(), PortalSystem.toggle()');
})();
