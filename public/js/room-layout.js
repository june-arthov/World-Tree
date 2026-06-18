// room-layout.js — in-room layout COORDINATOR (Step D, v3: collapse + rail).
// ~40 modules each auto-open a panel/toolbar in-room -> no screen space -> chaos.
// We DON'T delete anything (respect the teammate's features). Instead, while in a room:
//   1) collapse big auto-opened panels ONCE (display:none, NOT !important) so the
//      module's own toggle button can still re-open them (inline display wins).
//   2) dock the short toggle buttons into one tidy right-edge rail.
//   3) lift the room HUD bar so Leave/players stay reachable.
// Fully reversible: leaves room -> restore; window._roomLayout.off() disables live.
(function () {
  var RAIL_TOP = 96, RAIL_STEP = 30, RAIL_RIGHT = 6;
  var enabled = true, _t = null;

  function inRoom() { return document.body.classList.contains('room-open'); }

  function skip(el) {
    if (!el || !el.tagName) return true;
    var T = el.tagName;
    if (T === 'SCRIPT' || T === 'STYLE' || T === 'LINK' || T === 'NOSCRIPT') return true;
    if (el.closest('.view')) return true;
    if (el.closest('#room-viewport-host')) return true;
    if (el.closest('#room-hud-overlay')) return true;
    if (el.closest('#room-hud-bar')) return true;            // top HUD stays
    if (el.id === 'particle-canvas' || el.closest('#canvas-container')) return true;
    if (el.id === '_room-rail') return true;
    return false;
  }

  function save(el) {
    if (el.getAttribute('data-rl') === '1') return;
    el.setAttribute('data-rl', '1');
    el.setAttribute('data-rl-style', el.getAttribute('style') || '');
  }
  function restore(el) {
    var orig = el.getAttribute('data-rl-style');
    if (orig !== null) { if (orig) el.setAttribute('style', orig); else el.removeAttribute('style'); }
    el.removeAttribute('data-rl'); el.removeAttribute('data-rl-style'); el.removeAttribute('data-rl-collapsed');
  }
  function restoreAll() {
    var done = document.querySelectorAll('[data-rl="1"]');
    for (var k = 0; k < done.length; k++) restore(done[k]);
  }

  function arrange() {
    if (!enabled) return;
    if (!inRoom()) { restoreAll(); return; }

    // 1) HUD on top (just under fullscreen overlays)
    ['room-hud-bar', 'hud-player-list-panel', 'hud-leave-menu'].forEach(function (id) {
      var h = document.getElementById(id);
      if (h) { save(h); h.style.setProperty('z-index', '9500', 'important'); }
    });

    var all = document.body.getElementsByTagName('*');
    var buttons = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (skip(el)) continue;
      var s = window.getComputedStyle(el);
      if (s.position !== 'fixed' && s.position !== 'absolute') continue;
      var r = el.getBoundingClientRect();
      if (r.width < 14 || r.height < 12) continue;

      var isButton = (r.height <= 46 && r.width <= 200);
      var isBigPanel = (r.height >= 130 || (r.width >= 240 && r.height >= 90));

      if (isButton) {
        buttons.push(el);                              // collected -> rail below
      } else if (isBigPanel) {
        // collapse ONCE; never re-touch (so user can re-open via the module's button)
        if (el.getAttribute('data-rl-collapsed') !== '1') {
          save(el);
          el.setAttribute('data-rl-collapsed', '1');
          el.style.setProperty('display', 'none');     // NOT important: module's toggle can override
        }
      }
    }

    // 3) dock buttons into a right-edge rail (stable order by id)
    buttons.sort(function (a, b) { return (a.id || a.className || '').toString().localeCompare((b.id || b.className || '').toString()); });
    for (var j = 0; j < buttons.length; j++) {
      var b = buttons[j];
      save(b);
      b.style.setProperty('position', 'fixed', 'important');
      b.style.setProperty('right', RAIL_RIGHT + 'px', 'important');
      b.style.setProperty('left', 'auto', 'important');
      b.style.setProperty('top', (RAIL_TOP + j * RAIL_STEP) + 'px', 'important');
      b.style.setProperty('bottom', 'auto', 'important');
      b.style.setProperty('margin', '0', 'important');
      b.style.setProperty('z-index', '9300', 'important');
      b.style.setProperty('max-width', '150px', 'important');
    }
  }

  function run() { try { arrange(); } catch (e) {} }
  function runDebounced() { if (_t) return; _t = setTimeout(function () { _t = null; run(); }, 250); }

  window.addEventListener('hashchange', function () { setTimeout(run, 80); });
  [1000, 2500, 5000, 9000, 14000].forEach(function (t) { setTimeout(run, t); });
  try { new MutationObserver(runDebounced).observe(document.body, { childList: true, subtree: true }); } catch (e) {}

  window._roomLayout = { on: function () { enabled = true; run(); }, off: function () { enabled = false; restoreAll(); }, run: run };
})();
