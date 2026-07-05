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
      '<div class="sep"></div>' +
      '<button data-a="compose">✎ Compose UI… (opacity · panels · layouts)</button>' +
      '<button data-a="wish">🌱 Wish a UI change</button>';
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
      else if (a === 'compose') { openComposer(); }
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

  // ── UI composer: HUD opacity · panel show/hide · saved layouts ──
  var PANELS = [['#wt-tabs', 'Tabs'], ['#dt-mobile-bar', 'Keys / paste bar'], ['#dt-gauges', 'SIGNALS'], ['#dt-pod', 'Tool pod']];
  function eachEl(sel, fn) { try { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); } catch (e) {} }
  function applyHudOpacity(v) {
    v = Math.max(0.35, Math.min(1, parseFloat(v) || 1));
    SELECTORS.forEach(function (sel) { eachEl(sel, function (el) { el.style.opacity = v < 1 ? v : ''; }); });
    try { localStorage.setItem('dt-hud-op', String(v)); } catch (e) {}
    return v;
  }
  function visKey(sel) { return 'dt-vis-' + sel.replace(/[^a-z0-9]/gi, ''); }
  function applyPanelVis(sel, on) { eachEl(sel, function (el) { el.style.display = on ? '' : 'none'; }); try { localStorage.setItem(visKey(sel), on ? '1' : '0'); } catch (e) {} }
  function isPanelOn(sel) { try { return localStorage.getItem(visKey(sel)) !== '0'; } catch (e) { return true; } }
  function savedLayoutNames() { var out = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('devterm-layout-') === 0) out.push(k.slice(15)); } return out; }

  var composer = null;
  function openComposer() {
    if (!composer) {
      var cs = document.createElement('style');
      cs.textContent = [
        '#dt-composer{position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:2147483647;width:min(320px,92vw);max-height:74vh;overflow:auto;',
        '  background:rgba(16,18,26,.96);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(255,225,77,.35);',
        '  border-radius:13px;box-shadow:0 16px 50px rgba(0,0,0,.65);color:#ffe8d2;font-family:system-ui,sans-serif;font-size:13px;}',
        '#dt-composer .ch{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;cursor:grab;border-bottom:1px solid rgba(255,255,255,.08);}',
        '#dt-composer .ch b{color:#ffe14d;letter-spacing:1px;} #dt-composer .cx{cursor:pointer;color:#8a93a6;}',
        '#dt-composer .cs{padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.06);}',
        '#dt-composer .cs h5{margin:0 0 7px;font-size:10px;letter-spacing:1px;color:#8a93a6;text-transform:uppercase;}',
        '#dt-composer .rw{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:5px 0;}',
        '#dt-composer input[type=range]{flex:1;accent-color:#ffe14d;}',
        '#dt-composer .lay{display:flex;gap:6px;align-items:center;margin:4px 0;}',
        '#dt-composer .lay .nm{flex:1;color:#cfe9ff;}',
        '#dt-composer button{cursor:pointer;background:rgba(255,225,77,.14);border:1px solid rgba(255,225,77,.4);color:#ffe14d;border-radius:7px;padding:5px 9px;font-size:12px;}',
        '#dt-composer button.del{background:rgba(255,90,133,.14);border-color:rgba(255,90,133,.5);color:#ff9ab0;}',
        '#dt-composer input[type=text]{flex:1;min-width:0;background:rgba(14,14,20,.6);border:1px solid rgba(255,225,77,.3);color:#ffe14d;border-radius:7px;padding:6px 8px;font-size:12px;}',
        '#dt-composer label.tg{display:flex;align-items:center;gap:7px;cursor:pointer;color:#cfe9ff;margin:5px 0;}'
      ].join('');
      document.head.appendChild(cs);
      composer = document.createElement('div'); composer.id = 'dt-composer';
      document.body.appendChild(composer);
    }
    var opNow = 1; try { opNow = parseFloat(localStorage.getItem('dt-hud-op')) || 1; } catch (e) {}
    var vis = PANELS.map(function (p) { return '<label class="tg"><input type="checkbox" data-vis="' + p[0] + '"' + (isPanelOn(p[0]) ? ' checked' : '') + '> ' + p[1] + '</label>'; }).join('');
    var lays = savedLayoutNames();
    var laysHtml = lays.length ? lays.map(function (n) { return '<div class="lay"><span class="nm">' + n.replace(/[<>]/g, '') + '</span><button data-load="' + n + '">load</button><button class="del" data-del="' + n + '">✕</button></div>'; }).join('') : '<div style="color:#6a7385;font-size:12px">no saved layouts yet</div>';
    composer.innerHTML =
      '<div class="ch"><b>✎ COMPOSE UI</b><span class="cx" title="close">✕</span></div>' +
      '<div class="cs"><h5>HUD opacity</h5><div class="rw"><span>👻</span><input id="dt-op" type="range" min="0.35" max="1" step="0.05" value="' + opNow + '"><span id="dt-opv">' + Math.round(opNow * 100) + '%</span></div></div>' +
      '<div class="cs"><h5>Show / hide panels</h5>' + vis + '</div>' +
      '<div class="cs"><h5>Layouts</h5>' + laysHtml + '<div class="lay" style="margin-top:8px"><input type="text" id="dt-lay-name" placeholder="name this layout" maxlength="24"><button id="dt-lay-save">💾 save</button></div></div>';
    composer.style.display = 'block';
    composer.querySelector('.cx').onclick = function () { composer.style.display = 'none'; };
    var op = composer.querySelector('#dt-op'), opv = composer.querySelector('#dt-opv');
    op.oninput = function () { applyHudOpacity(op.value); opv.textContent = Math.round(op.value * 100) + '%'; };
    Array.prototype.forEach.call(composer.querySelectorAll('[data-vis]'), function (cb) { cb.onchange = function () { applyPanelVis(cb.getAttribute('data-vis'), cb.checked); }; });
    Array.prototype.forEach.call(composer.querySelectorAll('[data-load]'), function (b) { b.onclick = function () { restoreLayout(b.getAttribute('data-load')); }; });
    Array.prototype.forEach.call(composer.querySelectorAll('[data-del]'), function (b) { b.onclick = function () { try { localStorage.removeItem('devterm-layout-' + b.getAttribute('data-del')); } catch (e) {} openComposer(); }; });
    composer.querySelector('#dt-lay-save').onclick = function () { var n = (composer.querySelector('#dt-lay-name').value || '').trim(); if (!n) { toast('name it first'); return; } saveLayout(n); toast('💾 saved «' + n + '»'); openComposer(); };
    var ch = composer.querySelector('.ch'); if (window.__dtDrag) window.__dtDrag(composer, ch, 'dt_composer_pos');
  }

  function mount() {
    ensureMenu();
    // apply saved HUD opacity + panel visibility once panels have mounted
    setTimeout(function () { try { var o = localStorage.getItem('dt-hud-op'); if (o) applyHudOpacity(o); } catch (e) {} PANELS.forEach(function (p) { if (!isPanelOn(p[0])) applyPanelVis(p[0], false); }); }, 1600);
    // clamp on load (panels mount async), on resize, and on orientation change
    [500, 1500, 3000].forEach(function (d) { setTimeout(clampAll, d); });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(clampAll, 150); });
    window.addEventListener('orientationchange', function () { setTimeout(clampAll, 300); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  root.DevtermLayout = { clampAll: clampAll, clampPos: clampPos, needsClamp: needsClamp, isLayoutKey: isLayoutKey, resetLayout: resetLayout, saveLayout: saveLayout, restoreLayout: restoreLayout, openComposer: openComposer, applyHudOpacity: applyHudOpacity };
})(typeof window !== 'undefined' ? window : globalThis);
