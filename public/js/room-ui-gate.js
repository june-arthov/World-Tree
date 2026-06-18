// room-ui-gate.js — STRUCTURAL catch-all for the room/builder UI leak.
// ~50 feature modules mount fixed/absolute panels onto <body> on page load,
// regardless of view. They leak onto landing + dashboard. Rather than chase
// each id in CSS forever, hide ANY body-level fixed/absolute element that is
// NOT inside a .view and NOT explicitly allowed, whenever we're NOT in a room.
// On room entry (body.room-open) everything is restored. Loaded LAST.
(function () {
  var ALLOW_ID = {
    'room-viewport-host': 1, 'room-hud-overlay': 1, 'rnd-toolbar': 1,
    'mobile-hamburger': 1, 'mobile-builder-toggle': 1,
    // legit dashboard modals/toasts (opened on user action — must NOT be gated)
    'task-detail-overlay': 1, 'create-room-modal': 1, 'save-toast': 1,
    // legit canvases: landing particle bg + the 3D renderer host
    'particle-canvas': 1, 'canvas-container': 1
  };
  // NOTE: CANVAS is NOT blanket-allowed — modules drop room minimap/PiP canvases
  // (navigator-canvas, percy-pip-canvas, etc) on body that must be gated.
  var ALLOW_TAG = { SCRIPT: 1, STYLE: 1, LINK: 1, NOSCRIPT: 1 };

  function allowed(el) {
    if (ALLOW_TAG[el.tagName]) return true;
    if (el.id && ALLOW_ID[el.id]) return true;
    if (el.classList && el.classList.contains('view')) return true;
    if (el.closest && el.closest('.view')) return true;   // dashboard/landing/login content
    if (el.closest && el.closest('#canvas-container')) return true; // the 3D renderer canvas
    return false;
  }

  function sweep() {
    var inRoom = document.body.classList.contains('room-open');
    if (inRoom) {
      // restore everything we hid so room tools work
      var hidden = document.querySelectorAll('[data-roomgated="1"]');
      for (var i = 0; i < hidden.length; i++) {
        hidden[i].style.removeProperty('display');
        hidden[i].removeAttribute('data-roomgated');
      }
      return;
    }
    var all = document.body.getElementsByTagName('*');
    for (var j = 0; j < all.length; j++) {
      var el = all[j];
      if (el.getAttribute('data-roomgated') === '1') continue;
      if (allowed(el)) continue;
      var s = window.getComputedStyle(el);
      // Gate fixed/absolute body-level UI even if currently display:none — modules
      // mount panels hidden then SHOW them after our sweep, leaking on login/dashboard.
      // Locking display:none !important means a later module .style.display='flex'
      // can't override it (no !important on their side). Restored on room-open.
      if (s.position === 'fixed' || s.position === 'absolute') {
        el.setAttribute('data-roomgated', '1');
        el.style.setProperty('display', 'none', 'important');
      }
    }
  }

  var _t = null;
  function run() { try { sweep(); } catch (e) {} }
  function runDebounced() { if (_t) return; _t = setTimeout(function () { _t = null; run(); }, 200); }

  document.addEventListener('DOMContentLoaded', run);
  window.addEventListener('load', run);
  window.addEventListener('hashchange', function () { setTimeout(run, 60); });
  // modules mount via staggered setTimeouts — re-sweep a few times to catch them
  [600, 1500, 3500, 7000, 12000].forEach(function (t) { setTimeout(run, t); });

  // Continuous catch: modules add/show panels long after load (esp. on dashboard).
  // Observe body for new nodes and re-gate (debounced). Legit modals are in
  // ALLOW_ID so they stay clickable. In a room (room-open) sweep() restores all.
  try {
    new MutationObserver(runDebounced).observe(document.body, { childList: true, subtree: true });
  } catch (e) {}

  window._roomUIGate = run;   // manual re-run / debug
})();
