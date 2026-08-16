/* field-roster.js — the crew roster (dev-layer bridge, social layer capstone). A live list of everyone
 * in the field: name, distance, a 🎙 pulse when they're speaking, and click-to-rally. Reads the
 * presence rigs + the voice layer's per-peer level — no new network. THREE injected.
 *
 *   FieldRoster.mount(THREE, { getCamera, getPeers:()=>[{id,name,x,y,z,wt1?}], getLevel:(id)=>0..1,
 *                              onRally:(peer)=>{}, toast:(msg)=>{}, unitsPerKm })  -> { dispose }
 *
 * dreamfield-comms x10 (2026-08-16): `wt1` is optional and additive — a peer's REAL sovereign
 * IdentiKey name, if the room relayed one (bd dashboard_v3-cijd's server-side verification; a
 * bare display name is never trusted as an identity claim). When present, a 🪪 badge opens their
 * real signed Passport card (window.Passport, reused unchanged — same card, same request/accept/
 * dissolve alliance UI as the main app's rooms). No wt1 -> no badge, exactly today's behavior.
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
    var toast = opts.toast || function () {};
    var unitsPerKm = opts.unitsPerKm || (100 / 6371);
    if (!THREE) return { dispose: function () {} };

    var el = document.createElement('div');
    el.id = 'field-roster'; el.className = 'scape-ui hudl-panel';
    el.style.cssText = 'position:fixed;left:12px;top:72px;z-index:8;min-width:150px;max-width:210px;background:rgba(6,10,18,.82);border:1px solid #23405588;border-radius:11px;padding:8px 9px;font:11px system-ui;color:#bfe9f5;backdrop-filter:blur(6px);pointer-events:auto;user-select:none';
    document.body.appendChild(el);

    function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }); }
    function fmt(u) { var km = u / unitsPerKm; return km >= 1e6 ? (km / 1e6).toFixed(2) + 'M km' : km >= 1000 ? (km / 1000).toFixed(0) + 'k km' : km.toFixed(0) + ' km'; }

    var rows = {};   // id -> {peer}
    var _cp = new THREE.Vector3(), _pv = new THREE.Vector3();   // per-frame scratch
    el.addEventListener('click', function (e) {
      // dreamfield-comms x10: a crewmate's real sovereign identity, reusing the exact card/alliance
      // UI already built for the main app's rooms (bd dashboard_v3-cijd/5rys) — no new system, one
      // more surface wired to it. Checked BEFORE the rally target so the badge doesn't also warp you.
      var pp = e.target.closest ? e.target.closest('[data-passport]') : null;
      if (pp) { if (root.Passport) root.Passport.mount({ toast: toast }).open(pp.getAttribute('data-passport')); return; }
      var r = e.target.closest ? e.target.closest('[data-pid]') : null; if (!r) return;
      var rec = rows[r.getAttribute('data-pid')]; if (rec) try { onRally(rec.peer); } catch (x) {}
    });

    var raf = 0, last = 0;
    function tick(t) {
      raf = requestAnimationFrame(tick);
      if (t - last < 150) return; last = t;   // 6-7 Hz is plenty for a text panel
      var cam = getCam(); if (!cam) return;
      cam.getWorldPosition(_cp);
      var peers = getPeers() || [];
      rows = {};
      var html = '<div style="font-size:9px;letter-spacing:.6px;color:#5a8a9a;text-transform:uppercase;margin-bottom:5px">🧭 crew · ' + (peers.length + 1) + '</div>'
        + '<div style="font-size:10px;color:#7fd7c0;padding:2px 3px">● you</div>';
      for (var i = 0; i < peers.length; i++) {
        var pr = peers[i]; if (!pr) continue; rows[pr.id] = { peer: pr };
        var d = _cp.distanceTo(_pv.set(pr.x, pr.y, pr.z));
        var lvl = 0; try { lvl = getLevel(pr.id) || 0; } catch (x) {}
        var speaking = lvl > 0.06;
        html += '<div data-pid="' + esc(pr.id) + '" style="display:flex;align-items:center;gap:6px;padding:3px;border-radius:6px;cursor:pointer;' + (speaking ? 'background:#1f6feb22;' : '') + '" '
          + 'onmouseover="this.style.background=\'#1f6feb33\'" onmouseout="this.style.background=\'' + (speaking ? '#1f6feb22' : 'transparent') + '\'">'
          + '<span style="width:8px;height:8px;border-radius:50%;flex:none;background:' + (speaking ? '#3fb950' : '#58e6ff') + ';box-shadow:0 0 ' + (speaking ? (4 + lvl * 10).toFixed(0) : '4') + 'px ' + (speaking ? '#3fb950' : '#58e6ff') + '"></span>'
          + '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (speaking ? '🎙 ' : '') + esc(pr.name || 'voyager') + '</span>'
          // A full 44px target (WCAG 2.5.5 — passport.js documents measuring an identical miss at
          // 39px and fixing it) would force this whole compact row to 44px tall via align-items:
          // center, ballooning a dense 150-210px HUD panel every time any peer has a wt1. Padding
          // the hit area to ~28px without stretching the row is the honest tradeoff for THIS panel;
          // it is a real improvement over a bare-glyph target, not a claim of full compliance.
          + (pr.wt1 ? '<span data-passport="' + esc(pr.wt1) + '" title="view their real Passport card" style="flex:none;padding:7px 6px;margin:-7px -6px;cursor:pointer">🪪</span>' : '')
          + '<span style="font-size:9px;color:#5a8a9a">' + fmt(d) + '</span></div>';
      }
      el.innerHTML = html;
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
