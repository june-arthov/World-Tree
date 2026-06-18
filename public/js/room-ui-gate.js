// room-ui-gate.js — STRUCTURAL catch-all for the room/builder UI leak.
// ~50 feature modules mount fixed/absolute panels onto <body> on page load,
// regardless of view. They leak onto landing + dashboard. Rather than chase
// each id in CSS forever, hide ANY body-level fixed/absolute element that is
// NOT inside a .view and NOT explicitly allowed, whenever we're NOT in a room.
// On room entry (body.room-open) everything is restored. Loaded LAST.
(function () {
  var ALLOW_ID = {
    'room-viewport-host': 1, 'room-hud-overlay': 1, 'rnd-toolbar': 1,
    'mobile-hamburger': 1, 'mobile-builder-toggle': 1
  };
  var ALLOW_TAG = { SCRIPT: 1, STYLE: 1, LINK: 1, NOSCRIPT: 1, CANVAS: 1 };

  function allowed(el) {
    if (ALLOW_TAG[el.tagName]) return true;
    if (el.id && ALLOW_ID[el.id]) return true;
    if (el.classList && el.classList.contains('view')) return true;
    if (el.closest && el.closest('.view')) return true;   // dashboard/landing/login content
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
      if ((s.position === 'fixed' || s.position === 'absolute') && s.display !== 'none') {
        el.setAttribute('data-roomgated', '1');
        el.style.setProperty('display', 'none', 'important');
      }
    }
  }

  function run() { try { sweep(); } catch (e) {} }

  document.addEventListener('DOMContentLoaded', run);
  window.addEventListener('load', run);
  window.addEventListener('hashchange', function () { setTimeout(run, 60); });
  // modules mount via staggered setTimeouts — re-sweep a few times to catch them
  [600, 1500, 3500, 7000, 12000].forEach(function (t) { setTimeout(run, t); });
  // expose for manual re-run / debugging
  window._roomUIGate = run;
})();
