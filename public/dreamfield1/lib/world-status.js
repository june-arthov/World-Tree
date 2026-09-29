/* world-status.js — the COCKPIT readout: one glance at the living world. A top-centre bar that
   aggregates the fleet, Percy, the gifts, the wishes, and the quest into live counts, polled from
   the same endpoints the panels read. The "aliveness" is now legible at a look.
*/
(function () {
  'use strict';
  var bar = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function build() {
    if (document.getElementById('df-world')) return;
    bar = document.createElement('div');
    bar.id = 'df-world';
    bar.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483490;display:flex;gap:12px;align-items:center;background:rgba(6,10,18,.9);border:1px solid #24405c;border-radius:20px;padding:6px 16px;font:11px ui-monospace,monospace;color:#9fb8d0;white-space:nowrap;';
    bar.innerHTML = '<span id="w-scouts">⭐ …</span><span id="w-percy">🐝 …</span><span id="w-gifts">🎁 …</span><span id="w-wishes">🕯 …</span><span id="w-quest">🗺 …</span>';
    document.body.appendChild(bar);
  }

  function set(id, text) { var e = document.getElementById(id); if (e) e.textContent = text; }

  function refresh() {
    fetch('/api/field/state').then(function (r) { return r.json(); }).then(function (j) {
      var scouts = (j.scouts || []).length;
      var active = (j.presence || []).length;
      set('w-scouts', '⭐ ' + scouts + (active ? ' (' + active + ' live)' : ''));
    }).catch(function () {});
    fetch('/api/percy/npc').then(function (r) { return r.json(); }).then(function (j) {
      var bag = j.bag ? j.bag.length : 0;
      set('w-percy', '🐝 Percy · ' + bag);
    }).catch(function () { set('w-percy', '🐝 Percy'); });
    fetch('/api/dreamfield/at?anchor=earth').then(function (r) { return r.json(); }).then(function (j) {
      var gifts = (j.places || []).filter(function (p) { return p._drop && p._drop.gift; }).length;
      set('w-gifts', '🎁 ' + gifts + ' gifts');
    }).catch(function () {});
    fetch('/api/wishlist').then(function (r) { return r.json(); }).then(function (j) {
      var w = Array.isArray(j) ? j.length : (j.wishes ? j.wishes.length : (j.count || 0));
      set('w-wishes', '🕯 ' + w + ' wishes');
    }).catch(function () {});
    fetch('/api/dreamfield/quest').then(function (r) { return r.json(); }).then(function (j) {
      var q = (j.quests || [])[0];
      set('w-quest', '🗺 ' + (q ? q.name + ' · ' + q.steps : '—'));
    }).catch(function () {});
  }

  function poll() {
    if (!document.getElementById('df-world')) build();
    refresh();
    setInterval(refresh, 8000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poll);
  else poll();
})();
