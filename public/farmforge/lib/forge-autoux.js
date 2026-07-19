/* forge-autoux.js — auto-arrange the forge UI by context (roadmap D; kin to dock.js).
 *
 * The forge grew ~33 floating panels/buttons, each mounting to a corner — clutter on a
 * laptop, chaos on a phone. This coordinator DETECTS the context (phone | tablet | desktop
 * | vr) and ARRANGES what's already there:
 *   • COMPOSE  — gathers the scattered round FABs into one collapsible ✦ dock on small screens
 *                (re-parented, handlers ride along; restored to their corners on desktop).
 *   • SCALE    — one --forge-ux-scale CSS var sized to the viewport, so controls resize together.
 *   • MINIMISE — idle-hide: chrome fades after a few seconds of no input, returns on move/tap/key.
 *
 * It ARRANGES, never removes; every step is try/caught so a layout hiccup can't break the forge.
 * Auto-discovers FABs (fixed + round + small) so it stays correct as new buttons appear.
 * Kill switch: window.__forgeAutoUX.enabled = false; then .apply().
 *   ForgeAutoUX.mount({ idleMs })  ->  { apply, setVR, enabled }
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || typeof window === 'undefined') { root.ForgeAutoUX = { mount: function () { return null; } }; if (typeof module !== 'undefined' && module.exports) module.exports = root.ForgeAutoUX; return; }

  function mount(opts) {
    if (root.__forgeAutoUX) return root.__forgeAutoUX;   // idempotent — safe to call + self-mount both
    opts = opts || {};
    var IDLE_MS = opts.idleMs || 4500;
    var api = { enabled: true };
    // if a dock.js dock already owns the corner buttons on this page, DON'T also gather them —
    // just add device-class + scale + idle-hide on top (no double-compose, no fight).
    var extDock = !!root.Dock;
    var _vr = false;
    var _docked = [];   // {el, parent, next} — origin bookmarks so we can restore to the corner

    // ── the ✦ dock (created once, lazily) ──────────────────────────────────────
    var dock = null, tray = null, dockOpen = false;
    function ensureDock() {
      if (dock) return;
      dock = document.createElement('div'); dock.id = 'forge-ux-dock';
      dock.style.cssText = 'position:fixed;left:10px;bottom:12px;z-index:60;display:none;flex-direction:column-reverse;align-items:flex-start;gap:8px;pointer-events:none';
      tray = document.createElement('div'); tray.id = 'forge-ux-tray';
      tray.style.cssText = 'display:none;flex-direction:column-reverse;gap:8px;pointer-events:auto;max-height:60vh;overflow:auto;padding:2px';
      var btn = document.createElement('div'); btn.id = 'forge-ux-dockbtn'; btn.textContent = '✦';
      btn.title = 'Your tools — tap to open or close the dock';
      btn.style.cssText = 'pointer-events:auto;width:52px;height:52px;border-radius:50%;background:rgba(20,17,10,.92);border:2px solid #f5b301;color:#ffd34d;display:flex;align-items:center;justify-content:center;font-size:26px;cursor:pointer;box-shadow:0 0 12px 2px rgba(245,179,1,.35),0 6px 22px rgba(0,0,0,.5)';
      btn.onclick = function () { dockOpen = !dockOpen; tray.style.display = dockOpen ? 'flex' : 'none'; btn.textContent = dockOpen ? '✕' : '✦'; };
      dock.appendChild(tray); dock.appendChild(btn); document.body.appendChild(dock);
    }
    function gather() {   // move discovered FABs into the tray (once)
      ensureDock();
      discoverFabs().forEach(function (el) {
        if (el._uxDocked || el === dock) return;
        _docked.push({ el: el, parent: el.parentNode, next: el.nextSibling });
        el._uxDocked = true;
        el.style.position = 'static'; el.style.left = el.style.right = el.style.top = el.style.bottom = '';
        tray.appendChild(el);
      });
      dock.style.display = 'flex';
    }
    function scatter() {   // restore FABs to their original corners
      _docked.forEach(function (b) { try { if (b.next && b.next.parentNode === b.parent) b.parent.insertBefore(b.el, b.next); else b.parent.appendChild(b.el); b.el.style.position = 'fixed'; b.el._uxDocked = false; } catch (e) {} });
      _docked = [];
      if (dock) { dock.style.display = 'none'; dockOpen = false; if (tray) tray.style.display = 'none'; var db = document.getElementById('forge-ux-dockbtn'); if (db) db.textContent = '✦'; }
    }
    // a PANEL = fixed, sizeable, not full-width (so not the menubar/toolbar). On small screens
    // these idle-fade too; on desktop they never fade (untagged in apply()).
    function discoverPanels() {
      var out = [];
      try {
        var els = document.querySelectorAll('body > div[id]'), vw = window.innerWidth || 1280;
        for (var i = 0; i < els.length; i++) {
          var el = els[i]; if (el.id === 'forge-ux-dock' || el.id === 'forge-ux-tray') continue;
          var cs = getComputedStyle(el);
          if (cs.position !== 'fixed' || cs.display === 'none' || cs.pointerEvents === 'none') continue;
          var w = el.offsetWidth, h = el.offsetHeight;
          if (w >= 180 && w < vw * 0.9 && h >= 120) out.push(el);   // a real side panel, not the top bar
        }
      } catch (e) {}
      return out;
    }
    // a FAB = fixed, round, small, square-ish — and not the dock button itself
    function discoverFabs() {
      var out = [];
      try {
        var els = document.querySelectorAll('body > div[id], body > button[id]');
        for (var i = 0; i < els.length; i++) {
          var el = els[i]; if (el.id === 'forge-ux-dock') continue;
          var cs = getComputedStyle(el);
          if (cs.position !== 'fixed' || cs.display === 'none') continue;
          var w = el.offsetWidth, h = el.offsetHeight, br = parseFloat(cs.borderRadius) || 0;
          if (w >= 30 && w <= 74 && Math.abs(w - h) <= 12 && br >= w * 0.3) out.push(el);   // round + small = a FAB
        }
      } catch (e) {}
      return out;
    }

    // ── context detection ──────────────────────────────────────────────────────
    function profile() {
      if (_vr) return 'vr';
      var coarse = false; try { coarse = window.matchMedia && window.matchMedia('(pointer:coarse)').matches; } catch (e) {}
      var w = window.innerWidth || 1280;
      if (coarse && w < 820) return 'phone';
      if (coarse && w < 1200) return 'tablet';
      if (w < 720) return 'phone';   // tiny window, even with a mouse
      return 'desktop';
    }

    // ── idle-hide ────────────────────────────────────────────────────────────
    var idleT = null;
    function wake() { document.body.classList.remove('forge-ux-idle'); if (idleT) clearTimeout(idleT); idleT = setTimeout(function () { if (api.enabled) document.body.classList.add('forge-ux-idle'); }, IDLE_MS); }

    // ── apply a profile ────────────────────────────────────────────────────────
    var cur = null;
    function apply() {
      try {
        var p = api.enabled ? profile() : 'desktop';
        var root = document.documentElement, body = document.body;
        body.classList.remove('forge-ux-phone', 'forge-ux-tablet', 'forge-ux-desktop', 'forge-ux-vr');
        body.classList.add('forge-ux-' + p);
        root.style.setProperty('--forge-ux-scale', p === 'phone' ? '0.82' : (p === 'tablet' ? '0.92' : '1'));
        discoverFabs().forEach(function (el) { el.classList.add('forge-ux-fadeable'); });   // idle-hide reaches scattered FABs too (desktop), not just the dock
        var small = (p === 'phone' || p === 'tablet');
        discoverPanels().forEach(function (el) { el.classList.toggle('forge-ux-fadeable', small); });   // side-panels idle-fade on small screens only; never on desktop
        if (!extDock) { if (small) gather(); else scatter(); }   // dock.js scapes compose their own; we only scale + idle-hide there
        if (p === 'vr') body.classList.add('forge-ux-idle'); else wake();   // in VR the flat DOM stays out of the way (wrist palette owns it)
        cur = p;
      } catch (e) { /* layout must never break the forge */ }
    }

    // ── the CSS the profiles drive (scoped; scales the dock + fades hideables) ──
    var st = document.createElement('style'); st.textContent =
      '#forge-ux-dock,#forge-ux-tray > *{transition:opacity .35s ease}'
      + 'body.forge-ux-idle #forge-ux-dock,body.forge-ux-idle .forge-ux-fadeable{opacity:0;pointer-events:none}'
      + 'body.forge-ux-phone #forge-ux-tray > *{transform:scale(calc(var(--forge-ux-scale,1)*1.1));transform-origin:left bottom}'
      + '@media (max-width:820px){#toolbar{transform:scale(var(--forge-ux-scale,1));transform-origin:center bottom}}';
    document.head.appendChild(st);

    // inputs reset the idle timer
    ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) { window.addEventListener(ev, wake, { passive: true }); });
    // re-evaluate on viewport change (debounced)
    var rz = null; window.addEventListener('resize', function () { if (rz) clearTimeout(rz); rz = setTimeout(apply, 200); });
    window.addEventListener('orientationchange', function () { setTimeout(apply, 300); });

    api.apply = apply;
    api.setVR = function (on) { _vr = !!on; apply(); };
    api.profile = profile;
    root.__forgeAutoUX = api;
    apply();
    return api;
  }

  root.ForgeAutoUX = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ForgeAutoUX;
  // SELF-MOUNT — any page that just includes this <script> gets auto-UX free (no per-page JS).
  // Idempotent, so an explicit mount() (e.g. the forge's, which also passes a VR hook) still wins.
  if (typeof document !== 'undefined') {
    var _selfMount = function () { try { if (!root.__forgeAutoUX) mount({}); } catch (e) {} };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _selfMount);
    else setTimeout(_selfMount, 0);
  }
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/forge-autoux.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  assert.strictEqual(module.exports.mount(), null, 'headless (no document) → null, no throw');
  console.log('forge-autoux self-test: 2/2 OK');
}
