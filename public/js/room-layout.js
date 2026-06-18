// room-layout.js — in-room layout COORDINATOR (Step D, v1).
// The ~43 feature modules each hardcode their own fixed position + z-index, so
// in-room the UI is chaos (buttons piled in corners, z-index war burying the HUD).
// This does NOT edit those modules. While in a room it:
//   1) collects small floating buttons/badges into one tidy right-edge dock
//   2) lifts the room HUD bar (Leave / players) above the clutter
// Fully reversible: leaves room -> restores; window._roomLayout.off() to disable live.
(function () {
  var DOCK_ID = '_room-dock-anchor';
  var DOCK_TOP = 120, DOCK_STEP = 46, DOCK_RIGHT = 8;
  var enabled = true;
  var _t = null;

  function inRoom() { return document.body.classList.contains('room-open'); }

  function skip(el) {
    if (!el || !el.tagName) return true;
    if (el.closest('.view')) return true;                       // dashboard/landing content
    if (el.closest('#room-viewport-host')) return true;         // the 3D canvas
    if (el.closest('#room-hud-overlay')) return true;           // room HUD lives here — leave it
    if (el.closest('#room-hud-bar')) return true;               // top HUD bar group
    if (el.id === 'particle-canvas' || el.closest('#canvas-container')) return true;
    return false;
  }

  // candidate = small (<=56px) floating clickable thing => goes to the dock
  function isDockable(el) {
    if (skip(el)) return false;
    var s = window.getComputedStyle(el);
    if (s.position !== 'fixed' && s.position !== 'absolute') return false;
    if (s.display === 'none' || s.visibility === 'hidden') return false;
    var r = el.getBoundingClientRect();
    if (r.width < 14 || r.height < 14) return false;
    return r.width <= 56 && r.height <= 56;
  }

  function save(el) {
    if (el.getAttribute('data-rl') === '1') return;
    el.setAttribute('data-rl', '1');
    el.setAttribute('data-rl-style', el.getAttribute('style') || '');
  }
  function restore(el) {
    if (el.getAttribute('data-rl') !== '1') return;
    var orig = el.getAttribute('data-rl-style');
    if (orig) el.setAttribute('style', orig); else el.removeAttribute('style');
    el.removeAttribute('data-rl'); el.removeAttribute('data-rl-style');
  }

  function arrange() {
    if (!enabled) return;
    if (!inRoom()) {                       // not in a room -> undo everything
      var done = document.querySelectorAll('[data-rl="1"]');
      for (var k = 0; k < done.length; k++) restore(done[k]);
      return;
    }
    // 1) lift the room HUD bar group above the clutter so Leave is always reachable
    ['room-hud-bar', 'hud-player-list-panel', 'hud-leave-menu'].forEach(function (id) {
      var h = document.getElementById(id);
      if (h) h.style.setProperty('z-index', '99000', 'important');
    });
    // 2) dock the small floating buttons into a right-edge column
    var all = document.body.getElementsByTagName('*');
    var items = [];
    for (var i = 0; i < all.length; i++) { if (isDockable(all[i])) items.push(all[i]); }
    // stable order by id so they don't reshuffle each pass
    items.sort(function (a, b) { return (a.id || '').localeCompare(b.id || ''); });
    for (var j = 0; j < items.length; j++) {
      var el = items[j];
      save(el);
      el.style.setProperty('position', 'fixed', 'important');
      el.style.setProperty('right', DOCK_RIGHT + 'px', 'important');
      el.style.setProperty('left', 'auto', 'important');
      el.style.setProperty('top', (DOCK_TOP + j * DOCK_STEP) + 'px', 'important');
      el.style.setProperty('bottom', 'auto', 'important');
      el.style.setProperty('margin', '0', 'important');
      el.style.setProperty('z-index', '8000', 'important');
    }
  }

  function run() { try { arrange(); } catch (e) {} }
  function runDebounced() { if (_t) return; _t = setTimeout(function () { _t = null; run(); }, 250); }

  window.addEventListener('hashchange', function () { setTimeout(run, 80); });
  [1000, 2500, 5000, 9000].forEach(function (t) { setTimeout(run, t); });
  try { new MutationObserver(runDebounced).observe(document.body, { childList: true, subtree: true }); } catch (e) {}

  // live escape hatch: _roomLayout.off() restores everything, _roomLayout.on() re-applies
  window._roomLayout = {
    on: function () { enabled = true; run(); },
    off: function () {
      enabled = false;
      var done = document.querySelectorAll('[data-rl="1"]');
      for (var k = 0; k < done.length; k++) restore(done[k]);
    },
    run: run
  };
})();
