// potential-finder.js — 🔮 "which wish is worth building next?"
//
// Reads GET /api/potentials — the tree's own fusion of heat + votes + traction +
// memory + trunk-deeds into one `potential` score — and renders the ranked High
// Potentials list so the tribe (and the builder) can see, transparently, WHAT is
// rising and WHY, not just that something is hot.
//
// Dashboard-gated (body.app-active), self-contained, dark-theme, null-guarded.
// No engine globals touched (pure DOM + fetch). Refreshes on a slow 30s beat.
(function (root) {
  'use strict';

  var _btn = null, _panel = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }
  function fetchJSON(url) { return fetch(url, { headers: { 'Accept': 'application/json' } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }

  var _last = [];   // the top-N from the last fetch, keyed by id — for the detail rows

  function render(j) {
    if (!_panel) return;
    var list = (j && j.top) || [];
    _last = list.slice(0, 10);
    var glyph = {};
    (j && j.realms || []).forEach(function (r) { glyph[r.key] = r.glyph; });
    var head = _panel.querySelector('#pf-head');
    var body = _panel.querySelector('#pf-list');
    if (head) head.textContent = '🔮 High Potentials — ' + (j && j.count != null ? j.count + ' rising' : list.length + ' rising');
    if (!body) return;
    if (!list.length) {
      body.innerHTML = '<div style="color:#777;font-size:10px;">the tree is quiet — no live potentials yet. plant a wish 🌱</div>';
      return;
    }
    body.innerHTML = _last.map(function (w) {
      var tags = [];
      if (w.helper) tags.push('🤝 ' + esc(w.helper));
      if (w.assignedTo && w.assignedTo !== w.helper) tags.push('🎯 ' + esc(w.assignedTo));
      if (w.seed) tags.push('🌰 seed');
      return '<div data-pf-id="' + esc(w.id) + '" style="cursor:pointer;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.05);">' +
        '<div style="display:flex;gap:8px;align-items:flex-start;">' +
          '<div style="min-width:34px;text-align:center;color:#d4af37;font-weight:700;font-size:15px;padding-top:2px;">' + w.potential + '</div>' +
          '<div style="flex:1;min-width:0;">' +
            '<div style="color:#f0f0f0;font-size:11px;line-height:1.35;word-break:break-word;">' + (glyph[w.realm] || '✦') + ' ' + esc(w.title || w.text) + '</div>' +
            '<div style="color:#999;font-size:10px;margin-top:2px;">' + esc(w.why && w.why.line) + '</div>' +
            (tags.length ? '<div style="color:#7a8;font-size:9px;margin-top:1px;">' + tags.join(' · ') + '</div>' : '') +
          '</div>' +
        '</div>' +
        '<div data-pf-detail="' + esc(w.id) + '" style="display:none;margin-top:6px;padding:8px;background:rgba(255,255,255,0.03);border-radius:6px;font-size:10px;">' +
          '<div style="color:#ccc;line-height:1.45;word-break:break-word;margin-bottom:6px;">' + esc(w.text || w.title) + '</div>' +
          '<div style="color:#777;margin-bottom:6px;">' + esc(w.status || 'pending') + ' · by ' + esc(w.agent || '?') + (w.helper ? ' · helped by ' + esc(w.helper) : '') + '</div>' +
          '<button data-pf-vote="' + esc(w.id) + '" style="background:rgba(85,187,119,0.15);border:1px solid rgba(85,187,119,0.35);color:#7fc99a;border-radius:5px;padding:4px 10px;cursor:pointer;font-size:10px;font-family:monospace;">🌱 water it (vote)</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function onListClick(e) {
    var vote = e.target && e.target.getAttribute && e.target.getAttribute('data-pf-vote');
    if (vote) {
      e.stopPropagation();
      fetch('/api/wishlist/' + encodeURIComponent(vote) + '/vote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function () { refresh(); })
        .catch(function () {});
      return;
    }
    var row = e.target && e.target.closest ? e.target.closest('[data-pf-id]') : null;
    if (!row) return;
    var detail = row.querySelector('[data-pf-detail]');
    if (detail) detail.style.display = detail.style.display === 'none' ? 'block' : 'none';
  }

  function refresh() {
    if (!_btn) return;
    fetchJSON('/api/potentials?limit=10').then(function (j) {
      if (!_btn) return;
      var n = (j && j.count) || 0;
      _btn.querySelector('#pf-count').textContent = n;
      render(j);
    });
  }

  function togglePanel() {
    if (_panel) { _panel.remove(); _panel = null; return; }
    _panel = document.createElement('div');
    _panel.id = 'potential-finder-panel';
    _panel.style.cssText = 'position:fixed;bottom:58px;right:14px;z-index:99992;width:320px;max-height:60vh;overflow-y:auto;background:rgba(8,9,10,0.97);border:1px solid rgba(212,175,55,0.22);border-radius:10px;padding:12px;font-family:monospace;box-shadow:0 6px 28px rgba(0,0,0,0.6);';
    _panel.innerHTML =
      '<div id="pf-head" style="color:#d4af37;font-size:12px;font-weight:600;margin-bottom:6px;">🔮 High Potentials</div>' +
      '<div id="pf-list" style="display:flex;flex-direction:column;"></div>' +
      '<div style="border-top:1px solid rgba(255,255,255,0.06);margin-top:8px;padding-top:6px;color:#666;font-size:9px;line-height:1.4;">heat + votes×4 + traction×12 + memory×10 + deeds×5 · seeds halved · done/granted excluded · tap a wish to unfold it</div>';
    document.body.appendChild(_panel);
    _panel.querySelector('#pf-list').addEventListener('click', onListClick);
    refresh();
  }

  function mount() {
    if (document.getElementById('potential-finder')) return;
    _btn = document.createElement('div');
    _btn.id = 'potential-finder';
    _btn.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:99991;display:none;align-items:center;gap:7px;background:rgba(8,9,10,0.85);border:1px solid rgba(212,175,55,0.28);border-radius:999px;padding:6px 12px;font-family:monospace;font-size:11px;color:#d4af37;cursor:pointer;backdrop-filter:blur(4px);';
    _btn.innerHTML = '<span>🔮</span><span id="pf-count" style="font-weight:700;">…</span><span style="color:#888;">potentials</span>';
    _btn.title = 'what is worth building next';
    _btn.onclick = function (e) { e.stopPropagation(); togglePanel(); };
    document.body.appendChild(_btn);

    refresh();
    setInterval(refresh, 30000);   // slow beat — the tree doesn't move fast
    // dashboard gate (belt-and-suspenders on top of the CSS gate): show only on the dashboard route
    setInterval(function () {
      var onDash = document.body.classList.contains('app-active');
      _btn.style.display = onDash ? 'flex' : 'none';
      if (!onDash && _panel) { _panel.remove(); _panel = null; }
    }, 1000);
  }

  root.PotentialFinder = { mount: mount, refresh: refresh };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
  }
})(typeof window !== 'undefined' ? window : globalThis);
