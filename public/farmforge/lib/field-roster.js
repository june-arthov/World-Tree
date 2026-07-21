/* field-roster.js — the crew roster (dev-layer bridge, social layer capstone). A live list of everyone
 * in the field: name, distance, a 🎙 pulse when they're speaking, and click-to-rally. Reads the
 * presence rigs + the voice layer's per-peer level — no new network. THREE injected.
 *
 *   FieldRoster.mount(THREE, { getCamera, getPeers:()=>[{id,name,x,y,z}], getLevel:(id)=>0..1,
 *                              onRally:(peer)=>{}, unitsPerKm })  -> { dispose }
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.FieldRoster = { mount: function () { return { dispose: function () {} }; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldRoster;
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var getCam = opts.getCamera || function () { return opts.camera; };
    var getPeers = opts.getPeers || function () { return []; };
    var getLevel = opts.getLevel || function () { return 0; };
    var onRally = opts.onRally || function () {};
    var unitsPerKm = opts.unitsPerKm || (100 / 6371);
    if (!THREE) return { dispose: function () {} };

    var el = document.createElement('div');
    el.id = 'field-roster'; el.className = 'scape-ui';
    el.style.cssText = 'position:fixed;left:12px;top:72px;z-index:8;min-width:150px;max-width:210px;background:rgba(6,10,18,.82);border:1px solid #23405588;border-radius:11px;padding:8px 9px;font:11px system-ui;color:#bfe9f5;backdrop-filter:blur(6px);pointer-events:auto;user-select:none';
    document.body.appendChild(el);

    function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }); }
    function fmt(u) { var km = u / unitsPerKm; return km >= 1e6 ? (km / 1e6).toFixed(2) + 'M km' : km >= 1000 ? (km / 1000).toFixed(0) + 'k km' : km.toFixed(0) + ' km'; }

    var rows = {};   // id -> {row, peer}
    el.addEventListener('click', function (e) {
      var r = e.target.closest ? e.target.closest('[data-pid]') : null; if (!r) return;
      var rec = rows[r.getAttribute('data-pid')]; if (rec) try { onRally(rec.peer); } catch (x) {}
    });

    var raf = 0, last = 0;
    function tick(t) {
      raf = requestAnimationFrame(tick);
      if (t - last < 150) return; last = t;   // 6-7 Hz is plenty for a text panel
      var cam = getCam(); if (!cam) return;
      var cp = new THREE.Vector3(); cam.getWorldPosition(cp);
      var peers = getPeers() || [];
      var seen = {};
      var head = '<div style="font-size:9px;letter-spacing:.6px;color:#5a8a9a;text-transform:uppercase;margin-bottom:5px">🧭 crew · ' + (peers.length + 1) + '</div>';
      if (el.firstChild && el.firstChild.id !== '__stamp') { /* rebuild once */ }
      var html = head + '<div style="font-size:10px;color:#7fd7c0;padding:2px 3px">● you</div>';
      for (var i = 0; i < peers.length; i++) {
        var pr = peers[i]; if (!pr) continue; seen[pr.id] = 1;
        var d = cp.distanceTo(new THREE.Vector3(pr.x, pr.y, pr.z));
        var lvl = 0; try { lvl = getLevel(pr.id) || 0; } catch (x) {}
        var speaking = lvl > 0.06;
        html += '<div data-pid="' + esc(pr.id) + '" style="display:flex;align-items:center;gap:6px;padding:3px;border-radius:6px;cursor:pointer;' + (speaking ? 'background:#1f6feb22;' : '') + '" '
          + 'onmouseover="this.style.background=\'#1f6feb33\'" onmouseout="this.style.background=\'' + (speaking ? '#1f6feb22' : 'transparent') + '\'">'
          + '<span style="width:8px;height:8px;border-radius:50%;flex:none;background:' + (speaking ? '#3fb950' : '#58e6ff') + ';box-shadow:0 0 ' + (speaking ? (4 + lvl * 10).toFixed(0) : '4') + 'px ' + (speaking ? '#3fb950' : '#58e6ff') + '"></span>'
          + '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (speaking ? '🎙 ' : '') + esc(pr.name || 'voyager') + '</span>'
          + '<span style="font-size:9px;color:#5a8a9a">' + fmt(d) + '</span></div>';
      }
      el.innerHTML = html;
      for (var id in rows) if (!seen[id]) delete rows[id];
      peers.forEach(function (pr) { rows[pr.id] = { peer: pr }; });
    }
    raf = requestAnimationFrame(tick);

    var api = { dispose: function () { try { cancelAnimationFrame(raf); el.remove(); } catch (x) {} } };
    root.__fieldRoster = api; return api;
  }

  root.FieldRoster = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldRoster;
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/field-roster.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  assert.ok(module.exports.mount(null, {}).dispose, 'headless stub');
  console.log('field-roster self-test: 2/2 OK');
}
