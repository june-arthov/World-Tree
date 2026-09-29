/* hudl-sweep.js — 🧹 register EVERY panel with HUDL (drag + resize + minimise + ✦ wishlist).
 *
 * The field's panels mount at different times; HUDL.mount ran once at boot, so any panel mounted
 * later missed the drag/wishlist treatment. This sweeps the live DOM and registers every panel HUDL
 * hasn't seen yet — so every module panel gets the ✦ wishlist button and can be moved/resized/
 * minimised. Runs on a poll so late-mounted panels are caught too. This is the "clean up the ui ux"
 * baseline: no panel is left unmanaged.
 */
(function (root) {
  'use strict';

  function sweep() {
    var HUDL = root.HUDL;
    if (!HUDL || !HUDL.mount || !root.document) return;
    var els = root.document.querySelectorAll('.hudl-panel, .hudl-p, [data-hudl-title]');
    var fresh = [];
    Array.prototype.forEach.call(els, function (el) {
      if (!el.dataset.hudlMounted) fresh.push(el);
    });
    if (fresh.length) {
      try { HUDL.mount({ panels: fresh }); } catch (e) { console.warn('[hudl-sweep] mount failed', e); return; }
      console.log('[hudl-sweep] registered ' + fresh.length + ' panel(s)');
    }
  }

  root.HudlSweep = { sweep: sweep };
  if (typeof module !== 'undefined' && module.exports) module.exports = { sweep: sweep };

  if (typeof document !== 'undefined') {
    [2000, 5000, 9000].forEach(function (ms) { setTimeout(sweep, ms); });
    setInterval(sweep, 5000);
  }
})(typeof window !== 'undefined' ? window : globalThis);
