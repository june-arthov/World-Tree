/* splats-panel.js — the splat-objects control panel: lists every registered gaussian-splat
   object in the field (name, splat count, render mode) with an eye toggle + opacity slider.
   This is the user-facing half of the "world of splats" spine — see what's loaded, dim it,
   hide it. Percy shows up here automatically as the first object.
*/
(function () {
  'use strict';
  var panel = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function open() {
    if (panel) { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; refresh(); return; }
    panel = document.createElement('div');
    panel.id = 'df-splats';
    panel.style.cssText = 'position:fixed;top:12px;left:12px;z-index:2147483500;width:300px;max-height:72vh;overflow:auto;background:rgba(6,10,18,.94);border:1px solid #2a4a68;border-radius:12px;padding:12px;font:12px ui-monospace,monospace;color:#9fb8d0;';
    panel.innerHTML = '<div style="display:flex;align-items:center;gap:6px;margin-bottom:9px">' +
      '<span style="font-weight:700;color:#e8c77e;letter-spacing:.4px">🛸 splat objects</span>' +
      '<span data-close="1" style="margin-left:auto;color:#5a8a9a;cursor:pointer;padding:0 3px">✕</span></div>' +
      '<div id="sp-body">…</div>';
    document.body.appendChild(panel);
    panel.querySelector('[data-close]').addEventListener('click', function () { panel.style.display = 'none'; });
    refresh();
  }

  function refresh() {
    var body = panel && panel.querySelector('#sp-body');
    if (!body) return;
    if (!window.DreamfieldSplats) { body.innerHTML = '<div style="color:#9a9a9a">splat system offline</div>'; return; }
    var names = window.DreamfieldSplats.list();
    if (!names.length) { body.innerHTML = '<div style="color:#9a9a9a">no splat objects yet — Percy is loading…</div>'; return; }
    body.innerHTML = names.map(function (name) {
      var r = window.DreamfieldSplats.get(name);
      return '<div style="border:1px solid #24405c;border-radius:8px;padding:8px 9px;margin-bottom:6px">' +
        '<div style="display:flex;align-items:center;gap:6px">' +
        '<span data-eye="' + esc(name) + '" style="cursor:pointer;color:#8fd7a0">◉</span>' +
        '<span style="color:#d8b070;font-weight:700;flex:1">' + esc(name) + '</span>' +
        '</div>' +
        '<div style="color:#7fae8f;font-size:10px;margin:2px 0">' + (r.count ? r.count.toLocaleString() : '—') + ' splats · mode ' + (r.mode || '—') + '</div>' +
        '<input type="range" min="0" max="100" value="100" data-op="' + esc(name) + '" style="width:100%;accent-color:#58e6ff">' +
        '</div>';
    }).join('');
    Array.prototype.forEach.call(body.querySelectorAll('[data-eye]'), function (b) {
      b.addEventListener('click', function () {
        var r = window.DreamfieldSplats.get(b.getAttribute('data-eye'));
        if (r) { r.group.visible = !r.group.visible; b.style.color = r.group.visible ? '#8fd7a0' : '#5a6a7a'; b.textContent = r.group.visible ? '◉' : '○'; }
      });
    });
    Array.prototype.forEach.call(body.querySelectorAll('[data-op]'), function (b) {
      b.addEventListener('input', function () { window.DreamfieldSplats.setOpacity(b.getAttribute('data-op'), parseFloat(b.value) / 100); });
    });
  }

  window.DreamfieldSplatsPanel = { open: open, refresh: refresh };
})();
