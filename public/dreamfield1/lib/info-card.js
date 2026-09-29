/* info-card.js — a small dismissible DETAIL CARD for the mouse layer.
   When you click a data marker or a scene object, the overlay shows this card with a title +
   detail lines instead of just a transient tooltip. Self-dismisses on the ✕ (or the next
   clear). Shared by spatial-markers (marker select) and scene-picker (object highlight).
*/
(function (root) {
  'use strict';
  var card = null;

  function ensure() {
    if (card) return card;
    card = document.createElement('div');
    card.id = 'info-card';
    card.style.cssText = 'position:fixed;z-index:2147483600;background:rgba(6,10,18,.95);border:1px solid #2a4a68;border-radius:10px;padding:10px 12px;color:#c8d8e8;font:11px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace;pointer-events:auto;min-width:180px;max-width:280px;box-shadow:0 10px 30px rgba(0,0,0,.55);display:none;';
    document.body.appendChild(card);
    return card;
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) { return c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;'; }); }

  function show(title, lines, x, y, opts) {
    var c = ensure();
    opts = opts || {};
    var html = '<div style="display:flex;align-items:center;gap:6px;margin-bottom:7px">' +
      '<span style="font-weight:700;color:#e8c77e;letter-spacing:.4px">' + esc(title) + '</span>' +
      '<span data-close="1" style="margin-left:auto;color:#5a8a9a;cursor:pointer;padding:0 3px">✕</span></div>';
    (lines || []).forEach(function (ln) { html += '<div style="color:#9fb8d0">' + esc(ln) + '</div>'; });
    if (opts.action) {
      html += '<button data-act="1" style="margin-top:8px;width:100%;background:#16304a;border:1px solid #2a4a68;border-radius:6px;color:#9fd0e8;cursor:pointer;padding:6px 10px;font:11px ui-monospace,monospace">' + esc(opts.action.label) + '</button>';
    }
    c.innerHTML = html;
    c.style.display = 'block';
    // position beside the click, clamped to the viewport
    var w = c.offsetWidth, h = c.offsetHeight;
    var px = Math.min((x || 0) + 18, innerWidth - w - 10);
    var py = Math.min((y || 0) + 18, innerHeight - h - 10);
    c.style.left = Math.max(10, px) + 'px';
    c.style.top = Math.max(10, py) + 'px';
    var xb = c.querySelector('[data-close]');
    if (xb) xb.addEventListener('click', hide);
    var act = c.querySelector('[data-act]');
    if (act && opts.action.onClick) act.addEventListener('click', function () { hide(); opts.action.onClick(); });
  }

  function hide() { if (card) card.style.display = 'none'; }

  root.InfoCard = { show: show, hide: hide };
  if (typeof module !== 'undefined' && module.exports) module.exports = { show: show, hide: hide };
})(typeof window !== 'undefined' ? window : globalThis);
