// ═══ UX2: FOCUS MODE — dim everything except active panel ═══
// Double-click header or Shift+F to toggle
// Dims non-focused panels to 30% opacity + blur

(function() {
  'use strict';

  var _focusTarget = null;
  var _focusOverlay = null;
  var _active = false;

  function enterFocus(panel) {
    if (_active && _focusTarget === panel) { exitFocus(); return; }
    
    _focusTarget = panel;
    _active = true;

    // Create overlay
    if (!_focusOverlay) {
      _focusOverlay = document.createElement('div');
      _focusOverlay.id = 'focus-overlay';
      _focusOverlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0);z-index:99997;pointer-events:none;transition:background 0.3s;';
      document.body.appendChild(_focusOverlay);
    }
    _focusOverlay.style.background = 'rgba(0,0,5,0.4)';
    _focusOverlay.style.backdropFilter = 'blur(2px)';

    // Dim all other panels
    document.querySelectorAll('.scape-ui').forEach(function(el) {
      if (el === panel) {
        el.style.zIndex = '99998';
        el.style.filter = 'none';
        el.style.opacity = '1';
        el.style.boxShadow = '0 0 30px rgba(113,112,255,0.3), 0 0 60px rgba(113,112,255,0.1)';
      } else {
        el.style.opacity = '0.3';
        el.style.filter = 'blur(1px)';
        el.style.boxShadow = 'none';
        el.style.pointerEvents = 'none';
      }
    });

    document.body.classList.add('focus-mode');
    console.log('[UX2] Focus:', panel.id || 'panel');
  }

  function exitFocus() {
    _active = false;
    _focusTarget = null;
    if (_focusOverlay) _focusOverlay.style.background = 'rgba(0,0,0,0)';

    document.querySelectorAll('.scape-ui').forEach(function(el) {
      el.style.opacity = '';
      el.style.filter = '';
      el.style.boxShadow = '';
      el.style.pointerEvents = '';
      el.style.zIndex = '';
    });

    document.body.classList.remove('focus-mode');
    console.log('[UX2] Focus cleared');
  }

  function toggleFocus(panel) {
    if (_active) exitFocus(); else enterFocus(panel);
  }

  // Wire: double-click header to focus/unfocus
  setInterval(function() {
    document.querySelectorAll('.scape-ui').forEach(function(panel) {
      if (panel._focusWired) return;
      panel._focusWired = true;

      panel.addEventListener('dblclick', function(e) {
        if (e.target.closest('button,input,select,textarea,.scape-star')) return;
        if (!document.body.classList.contains('edit-mode') && !document.body.classList.contains('lucid-mode')) return;
        toggleFocus(panel);
      });
    });
  }, 2000);

  // Keyboard: Shift+F
  document.addEventListener('keydown', function(e) {
    if (e.key === 'F' && e.shiftKey && !e.target.closest('input,textarea')) {
      e.preventDefault();
      if (_active) exitFocus();
    }
  });

  // Click overlay to exit
  document.addEventListener('click', function(e) {
    if (_active && _focusOverlay && e.target === _focusOverlay) exitFocus();
  });

  window.FocusMode = { enter: enterFocus, exit: exitFocus, toggle: toggleFocus, isActive: function() { return _active; } };
  console.log('[UX2] Focus mode loaded — double-click panel header');
})();
