// ═══ X3: WIREFRAME SELECT — viewport raycast → outliner highlight ═══
// Click any object in 3D viewport → outliner scrolls to and highlights it
// Gold wireframe outline on selected object
// Deployed: Ultrawork Rush, Phase X3

(function() {
  'use strict';

  var WSEL = window.WireframeSelect = {
    _raycaster: null,
    _selectedObject: null,
    _outlineHelper: null,
    _enabled: true,
    _mouseDown: false,
    _mouseMoved: false,

    init: function() {
      if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) {
        setTimeout(WSEL.init, 500);
        return;
      }
      WSEL._raycaster = new THREE.Raycaster();
      WSEL._raycaster.far = 1000;
      
      // Bind to the renderer's canvas
      var canvas = document.querySelector('canvas');
      if (!canvas) { 
        console.warn('[X3] No canvas found, retrying...');
        setTimeout(WSEL.init, 1000);
        return;
      }

      canvas.addEventListener('mousedown', WSEL._onMouseDown, { passive: true });
      canvas.addEventListener('mousemove', WSEL._onMouseMove, { passive: true });
      canvas.addEventListener('mouseup', WSEL._onMouseUp);
      
      // Also bind to document for when OrbitControls consumes events
      document.addEventListener('mouseup', function(e) {
        // If target is a UI panel, skip
        if (e.target.closest('#jelly-panels-container, #wishlist-pipeline-panel, .jelly-panel, #forge-tools, #env-grid-toggle')) return;
        WSEL._onDocMouseUp(e);
      });

      console.log('[X3] WireframeSelect initialized');
    },

    _onMouseDown: function(e) {
      WSEL._mouseDown = true;
      WSEL._mouseMoved = false;
      WSEL._mouseStart = { x: e.clientX, y: e.clientY };
    },

    _onMouseMove: function(e) {
      if (!WSEL._mouseDown) return;
      if (WSEL._mouseStart) {
        var dx = e.clientX - WSEL._mouseStart.x;
        var dy = e.clientY - WSEL._mouseStart.y;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) WSEL._mouseMoved = true;
      }
    },

    _onMouseUp: function(e) {
      WSEL._mouseDown = false;
    },

    _onDocMouseUp: function(e) {
      // Only select if mouse didn't move (not orbit-drag)
      if (WSEL._mouseMoved || !WSEL._enabled) return;
      if (typeof builderScene === 'undefined' || !builderScene) return;
      if (!WSEL._raycaster) return;

      var canvas = document.querySelector('canvas');
      if (!canvas) return;
      var rect = canvas.getBoundingClientRect();
      var mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );

      WSEL._raycaster.setFromCamera(mouse, typeof camera !== 'undefined' ? camera : (window.camera || window.builderCamera));
      var intersects = WSEL._raycaster.intersectObjects(builderScene.children, true);
      
      if (intersects.length > 0) {
        // Find the root named object
        var obj = intersects[0].object;
        var root = obj;
        while (root.parent && root.parent !== builderScene) {
          root = root.parent;
        }
        WSEL.select(root);
      } else {
        WSEL.deselect();
      }
    },

    select: function(obj) {
      if (WSEL._selectedObject === obj) return;
      WSEL.deselect();
      
      WSEL._selectedObject = obj;
      
      // Gold wireframe outline
      try {
        var box = new THREE.BoxHelper(obj, 0xd4af37);
        box.name = '__x3_outline__';
        box.material.depthTest = false;
        box.material.depthWrite = false;
        box.material.transparent = true;
        box.material.opacity = 0.7;
        builderScene.add(box);
        WSEL._outlineHelper = box;
      } catch(e) {}

      // Highlight in outliner
      var id = obj.name || (obj.userData && obj.userData.id) || null;
      if (id && window.JellyOutliner && window.JellyOutliner.highlightById) {
        window.JellyOutliner.highlightById(id);
      }

      // Show name label
      WSEL._showLabel(obj);

      console.log('[X3] Selected:', obj.name || '(unnamed)', '|', obj.type || obj.constructor.name);
    },

    deselect: function() {
      if (WSEL._outlineHelper) {
        builderScene.remove(WSEL._outlineHelper);
        if (WSEL._outlineHelper.geometry) WSEL._outlineHelper.geometry.dispose();
        if (WSEL._outlineHelper.material) WSEL._outlineHelper.material.dispose();
        WSEL._outlineHelper = null;
      }
      WSEL._selectedObject = null;
      WSEL._hideLabel();

      // Clear outliner highlight
      if (window.JellyOutliner && window.JellyOutliner.clearHighlight) {
        window.JellyOutliner.clearHighlight();
      }
    },

    _showLabel: function(obj) {
      WSEL._hideLabel();
      var label = document.createElement('div');
      label.id = '__x3_label__';
      label.textContent = obj.name || '(unnamed)';
      label.style.cssText = 'position:fixed;pointer-events:none;color:#d4af37;font-size:10px;font-family:monospace;background:rgba(8,9,10,0.85);border:1px solid rgba(212,175,55,0.3);border-radius:4px;padding:4px 8px;z-index:99999;opacity:0;transition:opacity 0.2s;';
      document.body.appendChild(label);
      requestAnimationFrame(function() { label.style.opacity = '1'; });
      
      // Position via screen projection
      var updatePos = function() {
        if (!WSEL._selectedObject) return;
        var pos = new THREE.Vector3();
        WSEL._selectedObject.getWorldPosition(pos);
        if (typeof camera !== 'undefined') pos.project(camera);
        else if (window.camera) pos.project(window.camera);
        else if (window.builderCamera) pos.project(window.builderCamera);
        else return;
        label.style.left = ((pos.x * 0.5 + 0.5) * window.innerWidth + 10) + 'px';
        label.style.top = ((-pos.y * 0.5 + 0.5) * window.innerHeight - 20) + 'px';
      };
      updatePos();
      // Refresh position periodically
      WSEL._labelInterval = setInterval(updatePos, 100);
    },

    _hideLabel: function() {
      var label = document.getElementById('__x3_label__');
      if (label) label.remove();
      if (WSEL._labelInterval) { clearInterval(WSEL._labelInterval); WSEL._labelInterval = null; }
    },

    toggle: function() {
      WSEL._enabled = !WSEL._enabled;
      console.log('[X3] Selection ' + (WSEL._enabled ? 'enabled' : 'disabled'));
    }
  };

  // Auto-init when scene is ready
  var checkScene = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(checkScene);
      WSEL.init();
    }
  }, 500);

  // Expose globally
  window.WireframeSelect = WSEL;

  console.log('[X3] WireframeSelect module loaded');
})();
