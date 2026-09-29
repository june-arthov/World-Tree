/* gallery.js — Phase 3: the FINDER'S GALLERY. A panel listing the balls you OWN — the signed
   inventory you built by collecting. Your identity is your browser's IdentiKey; the gallery asks
   it for your name and reads GET /api/inventory/:name (the same shelf the collect loop writes to).
   The marketplace spine made visible: what you collect is what you own, cryptographically yours.
*/
(function () {
  'use strict';
  var panel = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function open() {
    if (panel) { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; refresh(); return; }
    panel = document.createElement('div');
    panel.id = 'df-gallery';
    panel.style.cssText = 'position:fixed;top:12px;left:12px;z-index:2147483500;width:300px;max-height:72vh;overflow:auto;background:rgba(6,10,18,.94);border:1px solid #2a4a68;border-radius:12px;padding:12px;font:12px ui-monospace,monospace;color:#9fb8d0;';
    panel.innerHTML = '<div style="display:flex;align-items:center;gap:6px;margin-bottom:9px">' +
      '<span style="font-weight:700;color:#e8c77e;letter-spacing:.4px">🛸 my gallery</span>' +
      '<span id="g-name" style="color:#5a8a9a"></span>' +
      '<span data-close="1" style="margin-left:auto;color:#5a8a9a;cursor:pointer;padding:0 3px">✕</span></div>' +
      '<div id="g-body">…</div>';
    document.body.appendChild(panel);
    panel.querySelector('[data-close]').addEventListener('click', function () { panel.style.display = 'none'; });
    refresh();
  }

  function refresh() {
    var body = panel && panel.querySelector('#g-body');
    if (!body) return;
    if (!window.Identikey || !window.Identikey.mine) { body.innerHTML = '<div style="color:#9a9a9a">no identity — collect a gift to mint your key</div>'; return; }
    window.Identikey.mine().then(function (id) {
      var nameEl = panel.querySelector('#g-name');
      if (nameEl) nameEl.textContent = id.short ? ('· ' + id.short) : '';
      fetch('/api/inventory/' + encodeURIComponent(id.name)).then(function (r) { return r.json(); }).then(function (j) {
        var balls = (j && j.balls) || [];
        if (!balls.length) { body.innerHTML = '<div style="color:#9a9a9a">empty — go collect a gift from the field</div>'; return; }
        body.innerHTML = balls.map(function (b) {
          var n = (b.ball && b.ball.layers && b.ball.layers.scene && b.ball.layers.scene.objects) ? b.ball.layers.scene.objects.length : 0;
          return '<div style="border:1px solid #24405c;border-radius:8px;padding:8px 9px;margin-bottom:6px">' +
            '<div style="color:#d8b070;font-weight:700">' + esc(b.name || b.id) + '</div>' +
            '<div style="color:#7fae8f;font-size:10px;margin-top:2px">' + (b.created ? new Date(b.created).toLocaleString() : '') + (n ? ' · ' + n + ' objects' : '') + '</div>' +
            '</div>';
        }).join('');
      }).catch(function () { body.innerHTML = '<div style="color:#9a9a9a">gallery offline</div>'; });
    }).catch(function () { body.innerHTML = '<div style="color:#9a9a9a">identity unavailable</div>'; });
  }

  window.DreamfieldGallery = { open: open };
})();
