// ═══ QUICK UPGRADES — Floor deduplication + camera fly-to + panel polish ═══
// Deployed 2026-06-18 — xibudojo dashboard v3

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  1. REMOVE DUPLICATE FLOOR BUTTON
  // ═══════════════════════════════════════════
  setTimeout(function() {
    var oldBtn = document.getElementById('floor-btn');
    if (oldBtn && document.getElementById('floor-controls-btn')) {
      oldBtn.remove();
      console.log('[Upgrade] Removed duplicate ⬜ Floor button (consolidated into ◆ Floor)');
    }
  }, 2500);

  // ═══════════════════════════════════════════
  //  2. FLOOR DOT → CAMERA FLY-TO ON CLICK
  // ═══════════════════════════════════════════
  var _raycaster = null;
  var _mouse = null;

  function setupClickToFocus() {
    if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) {
      setTimeout(setupClickToFocus, 1000);
      return;
    }

    _raycaster = new THREE.Raycaster();
    _mouse = new THREE.Vector2();
    
    // Use builderCamera if available, else find a camera
    function getCamera() {
      if (typeof builderCamera !== 'undefined' && builderCamera) return builderCamera;
      if (typeof camera !== 'undefined' && camera) return camera;
      if (window._camera) return window._camera;
      return null;
    }

    window.addEventListener('dblclick', function(e) {
      if (!window.FloorMap || !window.FloorMap._markers || window.FloorMap._markers.length === 0) return;
      var cam = getCamera();
      if (!cam || !_raycaster) return;

      // Ignore if clicking on UI panels
      if (e.target.closest('.scape-ui') || e.target.closest('button') || 
          e.target.closest('input') || e.target.closest('select')) return;

      // Convert mouse to NDC
      _mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      _mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

      _raycaster.setFromCamera(_mouse, cam);

      var uuid = window.FloorMap.raycast(_raycaster);
      if (!uuid) return;

      // Find the object
      var obj = builderScene.getObjectByProperty('uuid', uuid);
      if (!obj) return;

      // Highlight on floor map
      window.FloorMap.highlightObject(uuid);

      // Fly camera to object position
      var worldPos = new THREE.Vector3();
      obj.getWorldPosition(worldPos);

      // Smooth camera animation
      var startPos = cam.position.clone();
      var targetPos = new THREE.Vector3(
        worldPos.x + 3,
        worldPos.y + 4,
        worldPos.z + 5
      );
      var startTime = performance.now();
      var duration = 800;

      function flyTo(now) {
        var elapsed = now - startTime;
        var t = Math.min(1, elapsed / duration);
        // Ease out cubic
        t = 1 - Math.pow(1 - t, 3);

        cam.position.lerpVectors(startPos, targetPos, t);
        if (cam.lookAt && cam.isCamera) cam.lookAt(worldPos);
        else if (cam.lookAt) cam.lookAt(worldPos);

        if (t < 1) {
          requestAnimationFrame(flyTo);
        }
      }
      requestAnimationFrame(flyTo);

      console.log('[FloorMap] Flying to:', obj.name || obj.uuid, 'at', worldPos.toArray().map(function(v){return v.toFixed(1)}));
    });

    console.log('[Upgrade] Floor dot double-click → camera fly-to enabled');
  }

  // ═══════════════════════════════════════════
  //  3. PANEL POSITION FIX + POLISH
  // ═══════════════════════════════════════════
  setTimeout(function() {
    var panel = document.getElementById('floor-controls-panel');
    if (panel && !panel.style.left) {
      panel.style.position = 'fixed';
      panel.style.top = '50%';
      panel.style.left = '50%';
      panel.style.transform = 'translate(-50%,-50%)';
      panel.style.background = 'rgba(8,9,10,0.97)';
      panel.style.border = '1px solid rgba(255,255,255,0.06)';
      panel.style.borderRadius = '8px';
      panel.style.zIndex = '99995';
      panel.style.boxShadow = '0 4px 32px rgba(0,0,0,0.6)';
      panel.style.fontFamily = '"JetBrains Mono",monospace';
    }
  }, 3000);

  // ═══════════════════════════════════════════
  //  4. FLOOR MAP AUTO-SHOW ON ROOM JOIN
  // ═══════════════════════════════════════════
  var mapAutoShow = localStorage.getItem('scape-floormap-autoshow') === 'true';
  
  setTimeout(function() {
    if (mapAutoShow && window.FloorMap && window.FloorMap._markers.length === 0) {
      window.FloorMap.build();
      window.FloorMap.show();
      console.log('[Upgrade] Auto-showed floor object map');
    }
  }, 4000);

  // Expose toggle for console
  window.toggleFloorMapAutoShow = function() {
    mapAutoShow = !mapAutoShow;
    localStorage.setItem('scape-floormap-autoshow', mapAutoShow.toString());
    console.log('[FloorMap] Auto-show on room join:', mapAutoShow ? 'ON' : 'OFF');
    return mapAutoShow;
  };

  // ═══════════════════════════════════════════
  //  5. QUICK CONSOLE HELPERS
  // ═══════════════════════════════════════════
  window._help = function() {
    console.log([
      '═══════════════════════════════════════',
      '  XIBUDOJO DASHBOARD — Quick Commands',
      '═══════════════════════════════════════',
      '',
      '  _floorControls.toggle()   — Floor panel',
      '  FloorMap.toggle()         — Object stack map',
      '  FloorMap.stats()          — Object breakdown',
      '  FloorSystem.showPanel()   — Legacy floor panel',
      '  toggleFloorMapAutoShow()  — Auto-show map on join',
      '',
      '  Double-click floor dot    — Fly camera to object',
      '  _help()                   — This menu',
      '═══════════════════════════════════════',
    ].join('\n'));
  };

  console.log('[Upgrade] Quick-help: type _help() in console');

  // ═══════════════════════════════════════════
  //  INIT ALL
  // ═══════════════════════════════════════════
  setupClickToFocus();

})();
