/* devterm-layout.js — the HUD layout manager (plan 43): keeps every floating panel SCREEN-AWARE so a
 * grip can never be dragged off-screen and lost, and adds a 🧭 Layout menu (also on right-click / long-press)
 * to Refresh (reset to defaults), Save, and Restore the whole arrangement. A seed for UI-composing: more
 * properties (compose / upgrade / wish) hang off this menu later. Injected HUD only — never the ttyd shell.
 *
 * Pure helpers clampPos / needsClamp / isLayoutKey are node-testable: `node devterm-layout.js`.
 */
(function (root) {
  'use strict';

  // panels whose top-left grip must stay reachable
  var SELECTORS = ['#wt-tabs', '#wt-tab-view', '#dt-mobile-bar', '#dt-gauges', '#dt-pod',
                   '#dt-wish-pop', '#dt-boop-pop', '#dt-diag-pop', '[id^="devterm-pal-"]', '.wt-panel'];
  // localStorage keys that hold saved positions (for Save / Restore / Reset)
  var EXACT = ['devterm-tabs-pos', 'dt_bar_pos', 'dt_gauges_pos', 'dt_pod'];
  var PREFIX = ['devterm-pal-'];
  function isLayoutKey(k) { k = String(k || ''); return EXACT.indexOf(k) >= 0 || /-pos$/.test(k) || PREFIX.some(function (p) { return k.indexOf(p) === 0; }); }

  // clamp a rect's top-left into the viewport so at least `keep` px stays reachable (grips live top-left)
  function clampPos(rect, vw, vh, keep) {
    keep = keep || 48;
    var left = Math.max(0, Math.min(rect.left, vw - keep));
    var top = Math.max(0, Math.min(rect.top, vh - keep));
    return { left: left, top: top };
  }
  function needsClamp(rect, vw, vh, keep) {
    keep = keep || 48;
    return rect.left < 0 || rect.top < 0 || rect.left > vw - keep || rect.top > vh - keep;
  }

  if (typeof document === 'undefined') {
    var API0 = { clampPos: clampPos, needsClamp: needsClamp, isLayoutKey: isLayoutKey };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.deepStrictEqual(clampPos({ left: -50, top: -20 }, 1000, 800), { left: 0, top: 0 });
      assert.deepStrictEqual(clampPos({ left: 2000, top: 900 }, 1000, 800, 48), { left: 952, top: 752 });
      assert.deepStrictEqual(clampPos({ left: 300, top: 200 }, 1000, 800), { left: 300, top: 200 });
      assert.strictEqual(needsClamp({ left: -1, top: 10 }, 1000, 800), true);
      assert.strictEqual(needsClamp({ left: 300, top: 200 }, 1000, 800), false);
      assert.strictEqual(needsClamp({ left: 990, top: 10 }, 1000, 800, 48), true);
      assert.strictEqual(isLayoutKey('devterm-tabs-pos'), true);
      assert.strictEqual(isLayoutKey('dt_bar_pos'), true);
      assert.strictEqual(isLayoutKey('devterm-pal-scroll'), true);
      assert.strictEqual(isLayoutKey('dt_font'), false);
      console.log('devterm-layout self-test: 10/10 OK');
    }
    return;
  }

  function vw() { return window.innerWidth || document.documentElement.clientWidth; }
  function vh() { return window.innerHeight || document.documentElement.clientHeight; }

  // pull any off-screen panel back into view (live DOM — format-agnostic across drag systems)
  function clampAll() {
    var W = vw(), H = vh(), fixed = 0;
    SELECTORS.forEach(function (sel) {
      var els; try { els = document.querySelectorAll(sel); } catch (e) { return; }
      Array.prototype.forEach.call(els, function (el) {
        if (!el || el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return;
        var r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;               // not shown
        if (!needsClamp(r, W, H)) return;
        var c = clampPos(r, W, H);
        el.style.left = c.left + 'px'; el.style.top = c.top + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto';
        el.style.transform = 'none';   // neutralize a centering transform (e.g. #wt-tabs translateX(-50%)) so left/top are absolute
        fixed++;
      });
    });
    return fixed;
  }

  function eachLayoutKey(fn) { for (var i = localStorage.length - 1; i >= 0; i--) { var k = localStorage.key(i); if (isLayoutKey(k)) fn(k); } }
  function resetLayout() {
    try { eachLayoutKey(function (k) { localStorage.removeItem(k); }); } catch (e) {}
    location.reload();
  }
  function saveLayout(name) {
    name = name || 'default'; var snap = {};
    try { eachLayoutKey(function (k) { snap[k] = localStorage.getItem(k); }); localStorage.setItem('devterm-layout-' + name, JSON.stringify(snap)); } catch (e) {}
    return snap;
  }
  function restoreLayout(name) {
    name = name || 'default';
    try { var snap = JSON.parse(localStorage.getItem('devterm-layout-' + name) || 'null'); if (!snap) return false; Object.keys(snap).forEach(function (k) { localStorage.setItem(k, snap[k]); }); } catch (e) { return false; }
    location.reload(); return true;
  }

  // ── the 🧭 Layout menu (always reachable, top-left) + right-click / long-press ──
  var menu = null;
  function ensureMenu() {
    if (menu) return menu;
    var css = document.createElement('style');
    css.textContent = [
      '#dt-layout-btn{position:fixed;left:4px;top:4px;z-index:2147483647;width:30px;height:30px;border-radius:8px;cursor:pointer;',
      '  background:rgba(18,18,26,.55);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(255,225,77,.4);',
      '  color:#ffe14d;font-size:15px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,.5);}',
      '#dt-layout-menu{position:fixed;z-index:2147483647;min-width:186px;display:none;flex-direction:column;padding:5px;',
      '  background:rgba(16,18,26,.94);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);',
      '  border:1px solid rgba(255,225,77,.35);border-radius:11px;box-shadow:0 10px 34px rgba(0,0,0,.6);font-family:system-ui,sans-serif;}',
      '#dt-layout-menu.on{display:flex;}',
      '#dt-layout-menu .hd{font-size:10px;letter-spacing:1px;color:#8a93a6;padding:4px 8px 6px;text-transform:uppercase;}',
      '#dt-layout-menu button{text-align:left;cursor:pointer;background:transparent;border:0;border-radius:7px;color:#ffe8d2;',
      '  font-size:13px;padding:9px 10px;}',
      '#dt-layout-menu button:hover{background:rgba(255,225,77,.14);color:#ffe14d;}',
      '#dt-layout-menu .sep{height:1px;background:rgba(255,255,255,.08);margin:4px 6px;}',
      '#dt-layout-menu .soon{color:#6a7385;font-size:11px;padding:5px 10px;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'dt-layout-btn'; btn.textContent = '🧭'; btn.title = 'Layout & UI options';
    menu = document.createElement('div'); menu.id = 'dt-layout-menu';
    menu.innerHTML =
      '<div class="hd">🧭 Layout</div>' +
      '<button data-a="fit">🧲 Fit all on-screen</button>' +
      '<button data-a="reset">🔄 Refresh layout (defaults)</button>' +
      '<button data-a="save">💾 Save layout</button>' +
      '<button data-a="restore">♻ Restore layout</button>' +
      '<div class="sep"></div>' +
      '<div class="hd">✎ Compose (soon)</div>' +
      '<button data-a="wish">🌱 Wish a UI change</button>' +
      '<div class="soon">upgrade · theme · properties — coming</div>';
    document.body.appendChild(btn); document.body.appendChild(menu);

    function showAt(x, y) { menu.classList.add('on'); var r = menu.getBoundingClientRect(); var c = clampPos({ left: x, top: y }, vw(), vh(), Math.max(r.width, r.height) + 8 || 60); menu.style.left = c.left + 'px'; menu.style.top = c.top + 'px'; }
    function hide() { menu.classList.remove('on'); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); menu.classList.contains('on') ? hide() : showAt(6, 40); });
    document.addEventListener('click', function (e) { if (!menu.contains(e.target) && e.target !== btn) hide(); });
    document.addEventListener('contextmenu', function (e) {
      // right-click on the HUD (or empty page) → the layout menu; leave the terminal's own menu alone
      if (e.target.closest && e.target.closest('#terminal, #terminal-container, .xterm')) return;
      e.preventDefault(); showAt(e.clientX, e.clientY);
    });
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; var a = b.dataset.a; hide();
      if (a === 'fit') { var n = clampAll(); toast(n ? ('🧲 pulled ' + n + ' panel(s) back') : '✓ all panels on-screen'); }
      else if (a === 'reset') { if (confirm('Refresh layout — reset every panel to its default position?')) resetLayout(); }
      else if (a === 'save') { var nm = prompt('Save this layout as:', 'default'); if (nm) { saveLayout(nm.trim() || 'default'); toast('💾 layout saved'); } }
      else if (a === 'restore') { var nm2 = prompt('Restore which saved layout?', 'default'); if (nm2) { if (!restoreLayout(nm2.trim() || 'default')) toast('no saved layout «' + nm2 + '»'); } }
      else if (a === 'wish') { wishUi(); }
    });
    return menu;
  }

  var toastEl = null, toastT = null;
  function toast(m) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.style.cssText = 'position:fixed;left:50%;top:44px;transform:translateX(-50%);z-index:2147483647;background:rgba(16,18,26,.94);color:#ffe14d;border:1px solid rgba(255,225,77,.4);border-radius:10px;padding:8px 14px;font:13px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.5);opacity:0;transition:opacity .2s;'; document.body.appendChild(toastEl); }
    toastEl.textContent = m; toastEl.style.opacity = '1'; clearTimeout(toastT); toastT = setTimeout(function () { toastEl.style.opacity = '0'; }, 2000);
  }
  function wishUi() {
    var t = prompt('Wish a UI change for the devterm (drops into the wishing tree):'); if (!t) return;
    var payload = { text: '[devterm-ui] ' + t, by: 'devterm', module: 'devterm-layout', why: 'UI composing wish', route: '/devterm/', origin: 'devterm' };
    fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function () { toast('🌱 UI wish planted'); }).catch(function () { toast('wish failed'); });
  }

  function mount() {
    ensureMenu();
    // clamp on load (panels mount async), on resize, and on orientation change
    [500, 1500, 3000].forEach(function (d) { setTimeout(clampAll, d); });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(clampAll, 150); });
    window.addEventListener('orientationchange', function () { setTimeout(clampAll, 300); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  root.DevtermLayout = { clampAll: clampAll, clampPos: clampPos, needsClamp: needsClamp, isLayoutKey: isLayoutKey, resetLayout: resetLayout, saveLayout: saveLayout, restoreLayout: restoreLayout };
})(typeof window !== 'undefined' ? window : globalThis);
