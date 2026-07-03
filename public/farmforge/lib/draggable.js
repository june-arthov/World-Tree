/* draggable.js — make a floating module a first-class HUD citizen: grab, resize, collapse, snap-to-edge,
 * and remember it all. A grip badge (⠿) + gold outline appear on hover; drag to place; a resize handle
 * scales it; a ▾ toggle collapses it to a nub; near an edge it snaps flush. State (pos/size/collapsed)
 * persists per key in localStorage. Double-click the grip to reset just that module.
 * Reusable on any surface. Pure helpers clamp / snap1 are node-testable: `node draggable.js`.
 *
 *   Draggable.make(el, { key:'id', resize?:true, collapse?:true, label?:'⠿' })
 *   Draggable.reset(['id1','id2', ...])   // clears saved layout for those keys
 */
(function (root) {
  'use strict';

  function clamp(v, min, max) { v = +v || 0; return v < min ? min : (v > max ? max : v); }
  // snap a 1-D position flush to 0 or (extent-size) when within margin; else leave it
  function snap1(pos, size, extent, margin) {
    if (pos < margin) return 0;
    if (extent - (pos + size) < margin) return Math.max(0, extent - size);
    return pos;
  }

  if (typeof document === 'undefined') {
    var API0 = { clamp: clamp, snap1: snap1 };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(clamp(5, 0, 10), 5);
      assert.strictEqual(clamp(-3, 0, 10), 0);
      assert.strictEqual(clamp(99, 0, 10), 10);
      assert.strictEqual(clamp('x', 0, 10), 0);
      assert.strictEqual(snap1(8, 100, 1000, 16), 0);       // near left → flush
      assert.strictEqual(snap1(895, 100, 1000, 16), 900);   // near right → flush
      assert.strictEqual(snap1(400, 100, 1000, 16), 400);   // middle → unchanged
      console.log('draggable self-test: 7/7 OK');
    }
    return;
  }

  var _css = false;
  function ensureCss() {
    if (_css) return; _css = true;
    var s = document.createElement('style');
    s.textContent = [
      '.wt-drag{transition:outline-color .15s ease;outline:2px dashed transparent;outline-offset:4px;}',
      '.wt-drag:hover{outline-color:rgba(255,154,60,.65);}',
      '.wt-drag.wt-dragging{outline-color:#ffcf4d;outline-style:solid;}',
      '.wt-ctl{position:absolute;width:22px;height:22px;display:none;align-items:center;justify-content:center;z-index:6;',
        'background:linear-gradient(#ff9a3c,#c86a1e);color:#241000;border-radius:7px;font:800 12px system-ui;',
        'box-shadow:0 2px 7px rgba(0,0,0,.55);touch-action:none;pointer-events:auto;user-select:none;cursor:pointer;}',
      '.wt-grip{top:-11px;left:-11px;cursor:grab;}',
      '.wt-min{top:-11px;left:15px;}',
      '.wt-drag:hover>.wt-ctl,.wt-ctl.wt-dragging{display:flex;}',
      '.wt-grip:active{cursor:grabbing;}',
      '.wt-resize{position:absolute;right:-2px;bottom:-2px;width:16px;height:16px;display:none;z-index:6;cursor:nwse-resize;',
        'touch-action:none;pointer-events:auto;background:linear-gradient(135deg,transparent 46%,#ff9a3c 46% 54%,transparent 54%,transparent 62%,#ff9a3c 62% 70%,transparent 70%);}',
      '.wt-drag:hover>.wt-resize{display:block;}',
      '.wt-collapsed{width:auto!important;height:auto!important;min-width:0!important;overflow:hidden;}',
      '.wt-collapsed>*:not(.wt-ctl){display:none!important;}'
    ].join('');
    document.head.appendChild(s);
  }

  function make(el, opts) {
    opts = opts || {};
    if (!el || typeof document === 'undefined') return;
    ensureCss();
    if (getComputedStyle(el).position === 'static') el.style.position = 'fixed';
    el.classList.add('wt-drag');
    el.style.pointerEvents = 'auto';
    var key = opts.key ? 'wt-drag-' + opts.key : null;
    var state = { collapsed: false };

    var grip = ctl('wt-grip', opts.label || '⠿', 'drag to move · double-click to reset');
    var minb = opts.collapse ? ctl('wt-min', '▾', 'collapse') : null;
    var rz = null;
    if (opts.resize) { rz = document.createElement('div'); rz.className = 'wt-resize'; el.appendChild(rz); }
    function ctl(cls, txt, title) { var d = document.createElement('div'); d.className = 'wt-ctl ' + cls; d.textContent = txt; d.title = title; el.appendChild(d); return d; }

    function place(x, y) {
      var w = el.offsetWidth || 40, h = el.offsetHeight || 40;
      el.style.left = clamp(x, 0, Math.max(0, innerWidth - Math.min(w, 40))) + 'px';
      el.style.top = clamp(y, 0, Math.max(0, innerHeight - Math.min(h, 40))) + 'px';
      el.style.right = 'auto'; el.style.bottom = 'auto';
    }
    function setCollapsed(v) { state.collapsed = v; el.classList.toggle('wt-collapsed', v); if (minb) minb.textContent = v ? '▸' : '▾'; }
    function save() {
      if (!key) return; var r = el.getBoundingClientRect();
      try { localStorage.setItem(key, JSON.stringify({ x: r.left, y: r.top, w: el.style.width || '', h: el.style.height || '', c: state.collapsed })); } catch (e) {}
    }
    // restore
    if (key) { try { var p = JSON.parse(localStorage.getItem(key) || 'null'); if (p) { if (p.w) el.style.width = p.w; if (p.h) el.style.height = p.h; place(p.x, p.y); if (p.c) setCollapsed(true); } } catch (e) {} }

    // ── drag ──
    var dg = false, ox = 0, oy = 0;
    grip.addEventListener('pointerdown', function (e) { dg = true; var r = el.getBoundingClientRect(); ox = e.clientX - r.left; oy = e.clientY - r.top; el.classList.add('wt-dragging'); grip.classList.add('wt-dragging'); try { grip.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); e.stopPropagation(); });
    grip.addEventListener('pointermove', function (e) { if (dg) { place(e.clientX - ox, e.clientY - oy); e.preventDefault(); } });
    function dend() {
      if (!dg) return; dg = false; el.classList.remove('wt-dragging'); grip.classList.remove('wt-dragging');
      var r = el.getBoundingClientRect();                 // snap-to-edge
      el.style.left = snap1(r.left, r.width, innerWidth, 18) + 'px';
      el.style.top = snap1(r.top, r.height, innerHeight, 18) + 'px';
      save();
    }
    grip.addEventListener('pointerup', dend); grip.addEventListener('pointercancel', dend);
    grip.addEventListener('dblclick', function (e) { e.preventDefault(); e.stopPropagation(); if (key) { try { localStorage.removeItem(key); } catch (x) {} } el.style.left = el.style.top = el.style.right = el.style.bottom = el.style.width = el.style.height = ''; setCollapsed(false); });

    // ── collapse ──
    if (minb) minb.addEventListener('click', function (e) { e.stopPropagation(); setCollapsed(!state.collapsed); save(); });

    // ── resize ──
    if (rz) {
      var rzg = false, sw = 0, sh = 0, sx = 0, sy = 0;
      rz.addEventListener('pointerdown', function (e) { rzg = true; var r = el.getBoundingClientRect(); sw = r.width; sh = r.height; sx = e.clientX; sy = e.clientY; try { rz.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); e.stopPropagation(); });
      rz.addEventListener('pointermove', function (e) { if (!rzg) return; el.style.width = clamp(sw + (e.clientX - sx), 120, innerWidth) + 'px'; el.style.height = clamp(sh + (e.clientY - sy), 60, innerHeight) + 'px'; e.preventDefault(); });
      rz.addEventListener('pointerup', function () { if (rzg) { rzg = false; save(); } });
    }
    return { el: el, key: opts.key, reset: function () { if (key) { try { localStorage.removeItem(key); } catch (x) {} } el.style.left = el.style.top = el.style.right = el.style.bottom = el.style.width = el.style.height = ''; setCollapsed(false); } };
  }

  function reset(keys) { (keys || []).forEach(function (k) { try { localStorage.removeItem('wt-drag-' + k); } catch (e) {} }); }

  root.Draggable = { make: make, reset: reset, clamp: clamp, snap1: snap1 };
})(typeof window !== 'undefined' ? window : globalThis);
