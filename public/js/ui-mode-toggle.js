// ═══ UI/3D MODE TOGGLE — Escape to interact with panels ═══
// Press Esc or click toggle → mouse controls UI instead of 3D orbit
// Blender-style: 3D navigation mode ↔ UI interaction mode

(function() {
  'use strict';

  var _uiMode = false;
  var _originalOrbitEnabled = true;
  var _indicator = null;
  var _dragTarget = null;
  var _dragOffset = { x: 0, y: 0 };
  var _resizeTarget = null;
  var _resizeStart = {};

  // ═══════════════════════════════════════════
  //  MODE TOGGLE
  // ═══════════════════════════════════════════
  function setUIMode(enabled) {
    _uiMode = enabled;

    // Disable/enable OrbitControls
    if (typeof controls !== 'undefined') {
      if (enabled) {
        _originalOrbitEnabled = controls.enabled;
        controls.enabled = false;
      } else {
        controls.enabled = _originalOrbitEnabled;
      }
    }

    // Visual indicator
    if (!_indicator) {
      _indicator = document.createElement('div');
      _indicator.id = 'ui-mode-indicator';
      _indicator.style.cssText = 
        'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);pointer-events:none;z-index:99999;' +
        'font-size:40px;opacity:0;transition:opacity 0.3s;font-family:monospace;';
      document.body.appendChild(_indicator);
    }

    if (enabled) {
      _indicator.textContent = '🖱️';
      _indicator.style.opacity = '0.8';
      document.body.style.cursor = 'default';
      document.body.classList.add('ui-mode');
      // Show panel drag handles
      document.querySelectorAll('.scape-ui').forEach(function(el) {
        el.style.pointerEvents = 'auto';
        el.style.userSelect = 'none';
      });
      setTimeout(function() { _indicator.style.opacity = '0'; }, 800);
    } else {
      _indicator.textContent = '🎯';
      _indicator.style.opacity = '0.8';
      document.body.style.cursor = '';
      document.body.classList.remove('ui-mode');
      setTimeout(function() { _indicator.style.opacity = '0'; }, 800);
    }

    console.log('[UI Mode]', enabled ? 'UI interaction ON — drag panels, click buttons' : '3D navigation ON — orbit/pan/zoom');
  }

  function toggleUIMode() {
    setUIMode(!_uiMode);
  }

  // ═══════════════════════════════════════════
  //  KEYBOARD: Esc to toggle
  // ═══════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && !e.target.closest('input,textarea')) {
      e.preventDefault();
      toggleUIMode();
    }
    // Tab also toggles
    if (e.key === 'Tab' && e.ctrlKey && !e.target.closest('input,textarea')) {
      e.preventDefault();
      toggleUIMode();
    }
  });

  // ═══════════════════════════════════════════
  //  DRAGGABLE PANELS (when in UI mode)
  // ═══════════════════════════════════════════
  function makeDraggable(panelId) {
    var panel = document.getElementById(panelId);
    if (!panel) return;

    // Add drag handle if none exists
    var handle = panel.querySelector('[data-drag-handle]');
    if (!handle) {
      var header = panel.querySelector('div:first-child');
      if (header && header.style.display === 'flex') {
        header.setAttribute('data-drag-handle', 'true');
        header.style.cursor = 'grab';
        handle = header;
      }
    }
    if (!handle) return;

    handle.addEventListener('mousedown', function(e) {
      if (!_uiMode) return;
      if (e.target.closest('button,input,select,textarea,.scape-star')) return;
      
      _dragTarget = panel;
      _dragOffset.x = e.clientX - panel.offsetLeft;
      _dragOffset.y = e.clientY - panel.offsetTop;
      handle.style.cursor = 'grabbing';
      e.preventDefault();
    });

    // Resize handle — bottom-right corner
    var resizeHandle = panel.querySelector('[data-resize-handle]');
    if (!resizeHandle) {
      resizeHandle = document.createElement('div');
      resizeHandle.setAttribute('data-resize-handle', 'true');
      resizeHandle.style.cssText = 
        'position:absolute;bottom:0;right:0;width:16px;height:16px;cursor:nwse-resize;' +
        'background:linear-gradient(135deg, transparent 50%, rgba(255,255,255,0.06) 50%);' +
        'border-radius:0 0 8px 0;z-index:10;';
      resizeHandle.title = 'Resize (UI mode only)';
      panel.style.position = 'fixed';
      panel.appendChild(resizeHandle);
    }

    resizeHandle.addEventListener('mousedown', function(e) {
      if (!_uiMode) return;
      _resizeTarget = panel;
      _resizeStart = {
        x: e.clientX, y: e.clientY,
        w: panel.offsetWidth, h: panel.offsetHeight
      };
      e.preventDefault();
      e.stopPropagation();
    });
  }

  // ═══════════════════════════════════════════
  //  GLOBAL MOUSE HANDLERS — drag + resize
  // ═══════════════════════════════════════════
  document.addEventListener('mousemove', function(e) {
    if (_dragTarget) {
      _dragTarget.style.left = (e.clientX - _dragOffset.x) + 'px';
      _dragTarget.style.top = (e.clientY - _dragOffset.y) + 'px';
      _dragTarget.style.right = 'auto';
      _dragTarget.style.bottom = 'auto';
      _dragTarget.style.transform = 'none';
    }
    if (_resizeTarget) {
      var dw = e.clientX - _resizeStart.x;
      var dh = e.clientY - _resizeStart.y;
      _resizeTarget.style.width = Math.max(200, _resizeStart.w + dw) + 'px';
      _resizeTarget.style.height = Math.max(150, _resizeStart.h + dh) + 'px';
    }
  });

  document.addEventListener('mouseup', function() {
    if (_dragTarget) {
      var handle = _dragTarget.querySelector('[data-drag-handle]');
      if (handle) handle.style.cursor = 'grab';
      _dragTarget = null;
    }
    _resizeTarget = null;
  });

  // ═══════════════════════════════════════════
  //  TOGGLE BUTTON
  // ═══════════════════════════════════════════
  function addToggleButton() {
    if (document.getElementById('ui-mode-toggle')) return;
    var btn = document.createElement('button');
    btn.id = 'ui-mode-toggle';
    btn.className = 'scape-btn';
    btn.textContent = '🖱️ UI';
    btn.title = 'Toggle UI interaction mode (Esc) — drag panels, click buttons without moving 3D view';
    btn.style.cssText += 'position:fixed;top:50px;right:340px;z-index:99996;';

    btn.onclick = function() {
      toggleUIMode();
      btn.textContent = _uiMode ? '🎯 3D' : '🖱️ UI';
      btn.style.color = _uiMode ? '#7170ff' : '#ccc';
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  MAKE ALL PANELS DRAGGABLE
  // ═══════════════════════════════════════════
  function upgradeAllPanels() {
    var panels = [
      'room-chat-v3', 'bot-props-panel', 'coms-panel', 'grants-panel',
      'library-panel', 'dreamseed-panel', 'axiohm-panel', 'deepai-panel',
      'quest-log-panel', 'wishlist-pipeline-panel', 'agent-terminal-panel',
      'bot-quick-settings', 'hud-player-list-panel', 'hud-leave-menu',
      'myscape-panel', 'token-modal'
    ];

    panels.forEach(function(id) {
      makeDraggable(id);
    });
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  addToggleButton();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      setTimeout(upgradeAllPanels, 3000);
    });
  } else {
    setTimeout(upgradeAllPanels, 2500);
  }

  // Re-upgrade periodically for dynamically created panels
  setInterval(upgradeAllPanels, 10000);

  window.setUIMode = setUIMode;
  window.toggleUIMode = toggleUIMode;
  window.isUIMode = function() { return _uiMode; };
  console.log('[UI Mode] Panel drag + resize system loaded — press Esc to toggle');
})();
