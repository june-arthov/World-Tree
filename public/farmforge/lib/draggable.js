/* draggable.js — make a floating module grabbable: a grip badge that highlights on hover, drag to
 * place it anywhere, position persisted per key (localStorage). Double-click the grip to reset.
 * Reusable on any surface (devterm HUD, scapes). Clamps to the viewport so nothing gets lost offscreen.
 *
 *   Draggable.make(el, { key:'unique-id', label?:'⠿' })
 *
 * Pure helper clamp(v,min,max) is node-testable: `node draggable.js`.
 */
(function (root) {
  'use strict';

  function clamp(v, min, max) { v = +v || 0; return v < min ? min : (v > max ? max : v); }

  if (typeof document === 'undefined') {
    var API0 = { clamp: clamp };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(clamp(5, 0, 10), 5);
      assert.strictEqual(clamp(-3, 0, 10), 0);
      assert.strictEqual(clamp(99, 0, 10), 10);
      assert.strictEqual(clamp('x', 0, 10), 0);
      console.log('draggable self-test: 4/4 OK');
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
      '.wt-grip{position:absolute;top:-11px;left:-11px;width:22px;height:22px;display:none;align-items:center;justify-content:center;',
        'cursor:grab;z-index:6;background:linear-gradient(#ff9a3c,#c86a1e);color:#241000;border-radius:7px;font:800 12px system-ui;',
        'box-shadow:0 2px 7px rgba(0,0,0,.55);touch-action:none;pointer-events:auto;user-select:none;}',
      '.wt-drag:hover>.wt-grip,.wt-grip.wt-dragging{display:flex;}',
      '.wt-grip:active{cursor:grabbing;}'
    ].join('');
    document.head.appendChild(s);
  }

  function make(el, opts) {
    opts = opts || {};
    if (!el || typeof document === 'undefined') return;
    ensureCss();
    if (getComputedStyle(el).position === 'static') el.style.position = 'fixed';
    el.classList.add('wt-drag');
    el.style.pointerEvents = 'auto';   // so modules that let clicks pass (e.g. head clusters) can be grabbed
    var key = opts.key ? 'wt-drag-' + opts.key : null;

    var grip = document.createElement('div');
    grip.className = 'wt-grip'; grip.textContent = opts.label || '⠿';   // ⠿
    grip.title = 'drag to move · double-click to reset';
    el.appendChild(grip);

    function place(x, y) {
      var w = el.offsetWidth || 40, h = el.offsetHeight || 40;
      el.style.left = clamp(x, 0, innerWidth - Math.min(w, 40)) + 'px';
      el.style.top = clamp(y, 0, innerHeight - Math.min(h, 40)) + 'px';
      el.style.right = 'auto'; el.style.bottom = 'auto';
    }
    // restore saved position
    if (key) { try { var p = JSON.parse(localStorage.getItem(key) || 'null'); if (p) place(p.x, p.y); } catch (e) {} }

    var dragging = false, ox = 0, oy = 0;
    grip.addEventListener('pointerdown', function (e) {
      dragging = true; var r = el.getBoundingClientRect(); ox = e.clientX - r.left; oy = e.clientY - r.top;
      el.classList.add('wt-dragging'); grip.classList.add('wt-dragging');
      try { grip.setPointerCapture(e.pointerId); } catch (x) {}
      e.preventDefault(); e.stopPropagation();
    });
    grip.addEventListener('pointermove', function (e) { if (dragging) { place(e.clientX - ox, e.clientY - oy); e.preventDefault(); } });
    function end() {
      if (!dragging) return; dragging = false; el.classList.remove('wt-dragging'); grip.classList.remove('wt-dragging');
      if (key) { var r = el.getBoundingClientRect(); try { localStorage.setItem(key, JSON.stringify({ x: r.left, y: r.top })); } catch (x) {} }
    }
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('dblclick', function (e) {   // reset to the CSS-default corner
      e.preventDefault(); e.stopPropagation();
      if (key) { try { localStorage.removeItem(key); } catch (x) {} }
      el.style.left = el.style.top = el.style.right = el.style.bottom = '';
    });
    return { el: el, grip: grip };
  }

  root.Draggable = { make: make, clamp: clamp };
})(typeof window !== 'undefined' ? window : globalThis);
