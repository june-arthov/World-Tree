/* quest-panel.js — PHASE 5 client: the quest tracker. A 🗺 panel listing the seeded quests
   (name, lore, step count) with a 🌱 seed button that plants the chain. The finder follows the
   gold trail; each reveal is a clue, the last drop is the reward. Reads /api/dreamfield/quest.
*/
(function () {
  'use strict';
  var panel = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function open() {
    if (panel) { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; refresh(); return; }
    panel = document.createElement('div');
    panel.id = 'df-quest';
    panel.style.cssText = 'position:fixed;top:12px;left:324px;z-index:2147483500;width:300px;max-height:72vh;overflow:auto;background:rgba(6,10,18,.94);border:1px solid #2a4a68;border-radius:12px;padding:12px;font:12px ui-monospace,monospace;color:#9fb8d0;';
    panel.innerHTML = '<div style="display:flex;align-items:center;gap:6px;margin-bottom:9px">' +
      '<span style="font-weight:700;color:#e8c77e;letter-spacing:.4px">🗺 quests</span>' +
      '<span data-close="1" style="margin-left:auto;color:#5a8a9a;cursor:pointer;padding:0 3px">✕</span></div>' +
      '<div id="q-body">…</div>';
    document.body.appendChild(panel);
    panel.querySelector('[data-close]').addEventListener('click', function () { panel.style.display = 'none'; });
    refresh();
  }

  function refresh() {
    var body = panel && panel.querySelector('#q-body');
    if (!body) return;
    fetch('/api/dreamfield/quest').then(function (r) { return r.json(); }).then(function (j) {
      var quests = (j && j.quests) || [];
      if (!quests.length) { body.innerHTML = '<div style="color:#9a9a9a">no quests seeded yet</div>'; return; }
      body.innerHTML = quests.map(function (q) {
        return '<div style="border:1px solid #24405c;border-radius:8px;padding:9px;margin-bottom:8px">' +
          '<div style="color:#d8b070;font-weight:700">' + esc(q.name) + '</div>' +
          '<div style="color:#9fb8d0;font-size:11px;margin:4px 0">' + esc(q.lore) + '</div>' +
          '<div style="color:#7fae8f;font-size:10px">follow the gold trail · ' + q.steps + ' steps · last step is the reward</div>' +
          '<button data-seed="' + esc(q.id) + '" style="margin-top:7px;background:#16304a;border:1px solid #2a4a68;border-radius:6px;color:#9fd0e8;cursor:pointer;padding:5px 9px;font:11px ui-monospace,monospace">🌱 seed this quest</button>' +
          '</div>';
      }).join('');
      Array.prototype.forEach.call(body.querySelectorAll('[data-seed]'), function (b) {
        b.addEventListener('click', function () {
          b.textContent = 'seeding…';
          fetch('/api/dreamfield/quest/seed', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: b.getAttribute('data-seed') }) })
            .then(function (r) { return r.json(); }).then(function (res) {
              b.textContent = res && res.success ? '🌱 seeded · ' + res.steps + ' steps' : '🌱 seed failed';
              setTimeout(refresh, 2500);
            });
        });
      });
    }).catch(function () { body.innerHTML = '<div style="color:#9a9a9a">quests offline</div>'; });
  }

  window.DreamfieldQuest = { open: open };
})();
