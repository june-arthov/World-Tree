/* scape-shell.js — ONE consistent chrome for every scape (the UX unifier; state-of-the-system cure for
 * ~33 competing per-module panels). Gives a scape: a top bar (⌂ home + title), a status-chip host (for
 * scapecheck), a toast, and a themed collapsible panel factory — so scapes stop each rolling their own HUD.
 * Self-contained (inline styles, design-token vars w/ fallbacks). Browser lib + a pure sanitize() for node.
 *   var shell = ScapeShell.mount({ title:'Atrium', home:'/egg/' });
 *   shell.toast('hi'); shell.statusHost // append the scapecheck chip here; shell.panel('Tools') -> {el,body}
 */
(function (root) {
  'use strict';
  function sanitize(name) { return String(name || 'scape').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) || 'scape'; }

  // UX3 (2026-07-13) — pure overlap solver, the FORGE_PANELS auto-arrange concept folded
  // into the shell. rects=[{id,x,y,w,h}] in a W×H viewport → same objects, nudged apart
  // (pairwise repulsion along the smaller-overlap axis, clamped to bounds). Node-testable.
  function resolveOverlaps(rects, W, H, iters) {
    iters = iters || 30;
    for (var it = 0; it < iters; it++) {
      var moved = false;
      for (var i = 0; i < rects.length; i++) for (var j = i + 1; j < rects.length; j++) {
        var a = rects[i], b = rects[j];
        var ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        var oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (ox < oy) { var sx = (a.x < b.x ? -1 : 1) * (ox / 2 + 2); a.x += sx; b.x -= sx; }
        else { var sy = (a.y < b.y ? -1 : 1) * (oy / 2 + 2); a.y += sy; b.y -= sy; }
      }
      for (var k = 0; k < rects.length; k++) {
        var r = rects[k];
        r.x = Math.max(4, Math.min(W - r.w - 4, r.x));
        r.y = Math.max(4, Math.min(H - r.h - 4, r.y));
      }
      if (!moved) break;
    }
    return rects;
  }

  function mount(opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var title = opts.title || 'scape', home = opts.home || '/egg/';
    if (!document.getElementById('scape-shell-css')) {
      var st = document.createElement('style'); st.id = 'scape-shell-css';
      st.textContent = [
        '.scape-shell-bar{position:fixed;top:10px;left:10px;right:10px;z-index:var(--z-hud,40);display:flex;align-items:center;gap:10px;pointer-events:none;font-family:var(--font-mono,ui-monospace,monospace);}',
        '.scape-shell-bar>*{pointer-events:auto;}',
        '.scape-shell-home{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9px;background:rgba(10,17,30,.86);border:1px solid rgba(111,216,255,.28);color:#cfe2f5;text-decoration:none;font-size:16px;box-shadow:0 6px 20px rgba(0,0,0,.4);}',
        '.scape-shell-home:hover{border-color:rgba(111,216,255,.7);color:#fff;}',
        '.scape-shell-title{background:rgba(10,17,30,.86);border:1px solid rgba(111,216,255,.2);border-radius:9px;padding:8px 13px;font-size:.72rem;letter-spacing:2px;font-weight:800;color:#dff2ff;text-transform:uppercase;}',
        '.scape-shell-sp{flex:1;}',
        '.scape-shell-status{background:rgba(10,17,30,.8);border:1px solid rgba(111,216,255,.15);border-radius:9px;padding:6px 10px;font-size:.62rem;color:#8fb0cc;min-height:30px;display:flex;align-items:center;gap:8px;}',
        '.scape-shell-toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:var(--z-toast,4000);background:rgba(10,17,30,.92);border:1px solid rgba(111,216,255,.25);border-radius:11px;padding:9px 15px;font:13px var(--font-mono,monospace);color:#cfe2f5;opacity:0;transition:opacity .4s;pointer-events:none;max-width:88vw;text-align:center;}',
        '.scape-shell-toast.show{opacity:1;}',
        '.scape-shell-panel{position:fixed;z-index:var(--z-panel,200);background:linear-gradient(160deg,rgba(12,24,38,.92),rgba(6,12,20,.92));border:1px solid rgba(111,216,255,.2);border-radius:12px;padding:11px 13px;color:#cfe2f5;font-family:var(--font-mono,monospace);box-shadow:0 12px 40px rgba(0,0,0,.5);min-width:200px;}',
        '.scape-shell-panel .ph{display:flex;align-items:center;gap:8px;font-size:.7rem;letter-spacing:1.5px;font-weight:800;text-transform:uppercase;color:#dff2ff;margin-bottom:8px;cursor:pointer;}',
        '.scape-shell-panel.collapsed .pbody{display:none;}'
      ].join('\n');
      document.head.appendChild(st);
    }
    var bar = document.createElement('div'); bar.className = 'scape-ui scape-shell-bar';
    var homeA = document.createElement('a'); homeA.className = 'scape-shell-home'; homeA.href = home; homeA.title = 'home'; homeA.textContent = '⌂';
    var t = document.createElement('div'); t.className = 'scape-shell-title'; t.textContent = title;
    var sp = document.createElement('div'); sp.className = 'scape-shell-sp';
    var status = document.createElement('div'); status.className = 'scape-shell-status'; status.textContent = '…';
    bar.appendChild(homeA); bar.appendChild(t); bar.appendChild(sp); bar.appendChild(status);
    document.body.appendChild(bar);

    var toastEl = document.createElement('div'); toastEl.className = 'scape-ui scape-shell-toast'; document.body.appendChild(toastEl);
    var _tx = null;
    function toast(m) { toastEl.textContent = m; toastEl.classList.add('show'); clearTimeout(_tx); _tx = setTimeout(function () { toastEl.classList.remove('show'); }, 2600); }
    function setStatus(html) { status.innerHTML = html; }

    // ── UX3: the panel COMPOSER (FORGE_PANELS folded into the shell) ────────────
    // ONE registry knows every panel → drag by header, save/restore layout per scape,
    // overlap-free auto-arrange. registerPanel() adopts panels the shell didn't create
    // (the migration path for the ~84 self-mounted room panels).
    var REG = {};                                   // id -> {el, name}
    var LKEY = 'shell_layout_' + sanitize(title);
    function makeDraggable(el, handle) {
      if (!handle || handle._shDrag) return; handle._shDrag = true;
      var d = null;
      handle.addEventListener('pointerdown', function (e) {
        var r = el.getBoundingClientRect(); d = { dx: e.clientX - r.left, dy: e.clientY - r.top };
        try { handle.setPointerCapture(e.pointerId); } catch (x) {}
      });
      handle.addEventListener('pointermove', function (e) {
        if (!d) return;
        el.style.left = Math.max(0, Math.min(innerWidth - 60, e.clientX - d.dx)) + 'px';
        el.style.top = Math.max(0, Math.min(innerHeight - 30, e.clientY - d.dy)) + 'px';
        el.style.right = 'auto'; e.preventDefault();
      });
      handle.addEventListener('pointerup', function () { d = null; });
    }
    function registerPanel(id, el, o) {
      if (!id || !el) return null;
      REG[id] = { el: el, name: (o && o.name) || id };
      makeDraggable(el, (o && o.handle) || el.querySelector('.ph') || el);
      return REG[id];
    }
    // NB: offsetParent is ALWAYS null for position:fixed elements — don't use it here
    function visible(el) {
      if (!el || !el.isConnected) return false;
      try { if (getComputedStyle(el).display === 'none') return false; } catch (e) {}
      return el.getBoundingClientRect().width > 0;
    }
    function arrange() {
      var rects = [];
      for (var id in REG) { var el = REG[id].el; if (!visible(el)) continue;
        var r = el.getBoundingClientRect(); rects.push({ id: id, x: r.left, y: r.top, w: r.width, h: r.height }); }
      resolveOverlaps(rects, innerWidth, innerHeight);
      rects.forEach(function (r) { var el = REG[r.id].el; el.style.left = r.x + 'px'; el.style.top = r.y + 'px'; el.style.right = 'auto'; });
      return rects.length;
    }
    function saveLayout() {
      var out = {};
      for (var id in REG) { var el = REG[id].el; if (!visible(el)) continue;
        var r = el.getBoundingClientRect(); out[id] = { x: Math.round(r.left), y: Math.round(r.top), c: el.classList.contains('collapsed') ? 1 : 0 }; }
      try { localStorage.setItem(LKEY, JSON.stringify(out)); } catch (e) {}
      return Object.keys(out).length;
    }
    function restoreLayout() {
      var saved = null; try { saved = JSON.parse(localStorage.getItem(LKEY) || 'null'); } catch (e) {}
      if (!saved) return 0; var n = 0;
      for (var id in saved) { var p = REG[id]; if (!p) continue;
        p.el.style.left = saved[id].x + 'px'; p.el.style.top = saved[id].y + 'px'; p.el.style.right = 'auto';
        p.el.classList.toggle('collapsed', !!saved[id].c); n++; }
      return n;
    }
    function resetLayout() { try { localStorage.removeItem(LKEY); } catch (e) {} }

    // a themed, collapsible panel (so modules reuse ONE frame instead of inventing their own)
    var _pn = 0;
    function panel(name, pos) {
      var p = document.createElement('div'); p.className = 'scape-ui scape-shell-panel';
      pos = pos || {}; p.style.top = (pos.top != null ? pos.top : 56) + 'px';
      if (pos.right != null) p.style.right = pos.right + 'px'; else p.style.left = (pos.left != null ? pos.left : 10) + 'px';
      var h = document.createElement('div'); h.className = 'ph'; h.textContent = name;
      var body = document.createElement('div'); body.className = 'pbody';
      h.onclick = function () { p.classList.toggle('collapsed'); };
      p.appendChild(h); p.appendChild(body); document.body.appendChild(p);
      registerPanel((pos && pos.id) || 'p' + (++_pn) + '-' + sanitize(name), p, { name: name, handle: h });
      return { el: p, body: body, header: h };
    }
    var api = { toast: toast, setStatus: setStatus, statusHost: status, bar: bar, panel: panel,
      registerPanel: registerPanel, arrange: arrange, saveLayout: saveLayout,
      restoreLayout: restoreLayout, resetLayout: resetLayout, panels: REG };
    setTimeout(restoreLayout, 1200);   // restore the dreamer's saved layout once panels mount
    return api;
  }

  var API = { mount: mount, sanitize: sanitize, resolveOverlaps: resolveOverlaps };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ScapeShell = API;

  // ── self-test (node): `node scape-shell.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var a = require('assert');
    a.strictEqual(sanitize('My Cool Scape!'), 'mycoolscape');
    a.strictEqual(sanitize(''), 'scape');
    a.strictEqual(sanitize('a/../../etc'), 'aetc');
    a.strictEqual(mount(), null, 'no document -> null (server-safe)');
    // overlap solver: two stacked rects separate, stay in bounds; disjoint rects untouched
    var rr = resolveOverlaps([{ id: 'a', x: 10, y: 10, w: 100, h: 100 }, { id: 'b', x: 20, y: 20, w: 100, h: 100 }], 800, 600);
    var ax2 = rr[0], bx2 = rr[1];
    var ox = Math.min(ax2.x + ax2.w, bx2.x + bx2.w) - Math.max(ax2.x, bx2.x);
    var oy = Math.min(ax2.y + ax2.h, bx2.y + bx2.h) - Math.max(ax2.y, bx2.y);
    a.ok(ox <= 0 || oy <= 0, 'overlap resolved');
    rr.forEach(function (r) { a.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 800 && r.y + r.h <= 600, 'in bounds'); });
    var far = resolveOverlaps([{ id: 'c', x: 10, y: 10, w: 50, h: 50 }, { id: 'd', x: 500, y: 400, w: 50, h: 50 }], 800, 600);
    a.strictEqual(far[0].x, 10, 'disjoint untouched');
    console.log('scape-shell self-test: 8/8 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
