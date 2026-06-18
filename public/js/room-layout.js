// room-layout.js — in-room layout coordinator (Step D, v4: collapse-only, light).
// v3 used a MutationObserver + forced button repositioning -> caused jank (these
// modules mutate the DOM constantly) and broke button theming. v4 is deliberately
// MINIMAL and low-cost:
//   - collapse big auto-opened panels ONCE (display:none, NOT !important, so each
//     module's own toggle button still re-opens it) -> room has breathing room
//   - lift the room HUD bar so Leave/players stay reachable
//   - NO MutationObserver, NO button repositioning (those caused the jank + theme mismatch)
// A few timed passes only. Reversible: leave room -> restore; window._roomLayout.off().
(function () {
  var enabled = true;

  function inRoom() { return document.body.classList.contains('room-open'); }

  function skip(el) {
    if (!el || !el.tagName) return true;
    var T = el.tagName;
    if (T === 'SCRIPT' || T === 'STYLE' || T === 'LINK' || T === 'NOSCRIPT' || T === 'CANVAS') return true;
    if (el.closest('.view')) return true;
    if (el.closest('#room-viewport-host')) return true;
    if (el.closest('#room-hud-overlay')) return true;
    if (el.closest('#room-hud-bar')) return true;
    if (el.closest('#canvas-container')) return true;
    return false;
  }

  function save(el) {
    if (el.getAttribute('data-rl') === '1') return;
    el.setAttribute('data-rl', '1');
    el.setAttribute('data-rl-style', el.getAttribute('style') || '');
  }
  function restoreAll() {
    var done = document.querySelectorAll('[data-rl="1"]');
    for (var k = 0; k < done.length; k++) {
      var el = done[k], orig = el.getAttribute('data-rl-style');
      if (orig !== null) { if (orig) el.setAttribute('style', orig); else el.removeAttribute('style'); }
      el.removeAttribute('data-rl'); el.removeAttribute('data-rl-style'); el.removeAttribute('data-rl-collapsed');
    }
  }

  function run() {
    if (!enabled) return;
    if (!inRoom()) { restoreAll(); return; }
    // lift HUD
    ['room-hud-bar', 'hud-player-list-panel', 'hud-leave-menu'].forEach(function (id) {
      var h = document.getElementById(id);
      if (h) { save(h); h.style.setProperty('z-index', '9500', 'important'); }
    });
    // collapse big auto-opened panels ONCE (so they're not all blasting at once)
    var all = document.body.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (skip(el)) continue;
      if (el.getAttribute('data-rl-collapsed') === '1') continue;
      var s = window.getComputedStyle(el);
      if (s.position !== 'fixed' && s.position !== 'absolute') continue;
      if (s.display === 'none') continue;
      var r = el.getBoundingClientRect();
      var big = (r.height >= 150 && r.width >= 200);     // a real panel, not a chip
      if (!big) continue;
      save(el);
      el.setAttribute('data-rl-collapsed', '1');
      el.style.setProperty('display', 'none');           // NOT important: module toggle can re-open
    }
  }

  function go() { try { run(); } catch (e) {} }
  // a FEW timed passes only — no continuous observer (that was the jank source)
  [1200, 3000, 6000, 11000].forEach(function (t) { setTimeout(go, t); });
  window.addEventListener('hashchange', function () { setTimeout(go, 120); });

  window._roomLayout = { on: function () { enabled = true; go(); }, off: function () { enabled = false; restoreAll(); }, run: go };
})();
