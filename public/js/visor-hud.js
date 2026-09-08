// visor-hud.js — 🌙 the cross-domain identity seam (MyScape bridge, MVP slice).
//
// One visor, both domains. myscape.fun = inside the helmet (visor CLOSED, private scape);
// dreamballz.com = out in the world (visor OPEN, public multiplayer); dreamfield1 = the
// mutual dreaming net between them. This module is the WHO-AM-I / WHERE-AM-I / WHAT-I-CARRY
// strip that renders identically wherever the dreamer stands — so moving domains never
// feels like switching apps.
//
// Data sources (all REAL, already shipping — no new identity system, no Supabase):
//   who     — the sovereign claim (localStorage['xibudojo_me'], the same key identity-resolve.js reads)
//            + the signed persona on that key  GET /api/persona/:name  (glyph / displayName / bio)
//   where   — a diegetic location glyph, driven by window.MYSCAPE_VISOR.mode (open|closed|mutual)
//   carry   — the open wishes that follow you      GET /api/wishlist  (count not yet done/granted)
//
// Null-guarded, room-gated (CSS gate in index.html + a currentRoomSlug check), dark-theme,
// self-contained (does NOT depend on the orphaned identity-resolve.js — reads the key directly).
(function (root) {
  'use strict';

  var CFG = (root.MYSCAPE_VISOR) || {};
  var MODE = CFG.mode || 'open';   // 'open' = dreamballz | 'closed' = myscape.fun | 'mutual' = dreamfield1
  var DOOR = CFG.door || null;     // optional door_id hint (a portal on dreamballz ↔ a scape on myscape.fun)

  var LOC = {
    open:   { glyph: '🌐', label: 'world',  tint: 'rgba(113,112,255,0.5)' },
    closed: { glyph: '🏠', label: 'scape',  tint: 'rgba(212,175,55,0.5)' },
    mutual: { glyph: '🌊', label: 'mutual', tint: 'rgba(85,187,119,0.5)' }
  };

  var _pill = null, _panel = null, _visible = false;

  function who() { try { return root.localStorage.getItem('xibudojo_me') || ''; } catch (e) { return ''; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }
  function fetchJSON(url) { return fetch(url, { headers: { 'Accept': 'application/json' } }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }

  function place() { return LOC[MODE] || LOC.open; }

  // fill the strip from the two real sources (persona + wishlist), never throw on a dead box
  function refresh() {
    if (!_pill) return;
    var name = who();
    var p = place();
    var idEl = _pill.querySelector('#vh-ident');
    var locEl = _pill.querySelector('#vh-loc');
    var wishEl = _pill.querySelector('#vh-wish');

    if (locEl) { locEl.textContent = p.glyph; locEl.title = p.label + (DOOR ? ' · ' + DOOR : ''); locEl.style.borderColor = p.tint; }

    // identity — resolve the claimed name to its signed persona (fall back to the raw name)
    if (idEl) idEl.textContent = name ? name : 'ghost';
    if (name) {
      fetchJSON('/api/persona/' + encodeURIComponent(name)).then(function (j) {
        if (!_pill) return;
        var pers = j && j.persona;
        if (pers && pers.glyph) idEl.textContent = pers.glyph + ' ' + (pers.displayName || name);
        if (pers && pers.bio && _panel) _panel.querySelector('#vh-bio').textContent = pers.bio;
      });
    }

    // wishes — the ones you carry that aren't built yet
    fetchJSON('/api/wishlist').then(function (j) {
      if (!_pill) return;
      var open = 0;
      var ws = (j && j.wishes) || [];
      ws.forEach(function (w) { if (w.status !== 'done' && w.status !== 'granted') open++; });
      if (wishEl) { wishEl.textContent = '🌱 ' + open; wishEl.title = open + ' open wish' + (open === 1 ? '' : 'es') + ' on the tree'; }
    });
  }

  // Launch through a specific door. doorId + dest come from the live config (see populateDoors);
  // they default to the 'scape' door so the button still works if /api/handoff/status is down.
  async function launch(doorId, dest) {
    var idk = root.Identikey;
    if (!idk || typeof idk.mine !== 'function' || typeof idk.signRaw !== 'function') { alert('identity layer not loaded'); return; }
    var k = await idk.mine();
    if (!k) { alert('could not load a sovereign key'); return; }
    doorId = doorId || DOOR || 'scape';
    dest = dest || 'https://myscape.fun';
    var nonce = (root.crypto && root.crypto.randomUUID) ? root.crypto.randomUUID() : (Math.random().toString(36).slice(2) + Date.now().toString(36));
    var exp = Date.now() + 60000;
    var ts = Date.now();
    var statement = 'handoff|' + doorId + '|' + nonce + '|' + dest + '|' + exp;
    var s = await idk.signRaw(statement + '|' + ts);
    if (!s) { alert('could not sign the handoff'); return; }
    var d = {};
    try {
      var r = await fetch('/api/handoff/mint', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ door: doorId, dest: dest, exp: exp, nonce: nonce, ts: ts, user: { pub: s.pub, sig: s.sig } }) });
      d = await r.json().catch(function () { return {}; });
    } catch (e) { alert('mint failed — source unreachable'); return; }
    if (!d.ok || !d.ticket) { alert('mint failed: ' + (d.error || 'unknown')); return; }
    var b64 = btoa(JSON.stringify(d.ticket)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    root.location.href = dest + '/?handoff=' + encodeURIComponent(b64) + '&door=' + encodeURIComponent(doorId);
  }

  // Populate the launch buttons from the live door config (public /api/handoff/status).
  // One button per configured door; keeps the 'scape' fallback if the fetch fails or is empty.
  function populateDoors(wrap) {
    var fallback = [{ id: DOOR || 'scape', dest: 'https://myscape.fun', label: 'myscape' }];
    function render(doors) {
      if (!wrap || !wrap.parentNode) return;
      wrap.innerHTML = '';
      doors.forEach(function (d) {
        var b = document.createElement('button');
        b.style.cssText = 'text-align:left;background:rgba(212,175,55,0.10);border:1px solid rgba(212,175,55,0.32);color:#d4af37;border-radius:6px;padding:7px 10px;cursor:pointer;font-size:10px;font-family:monospace;';
        b.textContent = '🚀 Launch into ' + (d.label || d.id);
        b.onclick = function () { launch(d.id, d.dest); };
        wrap.appendChild(b);
      });
    }
    render(fallback);
    fetchJSON('/api/handoff/status').then(function (s) {
      var doors = (s && Array.isArray(s.doors) && s.doors.length) ? s.doors : null;
      if (doors && wrap && wrap.parentNode) render(doors);
    });
  }

  function togglePanel() {
    if (_panel) { _panel.remove(); _panel = null; return; }
    var name = who();
    _panel = document.createElement('div');
    _panel.id = 'visor-hud-panel';
    _panel.style.cssText = 'position:fixed;top:16px;left:12px;z-index:99991;background:rgba(8,9,10,0.97);border:1px solid rgba(150,200,255,0.12);border-radius:10px;padding:12px;font-family:monospace;min-width:220px;box-shadow:0 4px 24px rgba(0,0,0,0.6);';
    var p = place();
    _panel.innerHTML =
      '<div style="color:' + p.tint + ';font-size:12px;font-weight:600;margin-bottom:8px;">' + p.glyph + ' ' + p.label + (DOOR ? ' · ' + esc(DOOR) : '') + '</div>' +
      '<div style="color:#f7f8f8;font-size:11px;margin-bottom:4px;">' + (name ? esc(name) : 'ghost — name yourself at the door') + '</div>' +
      '<div id="vh-bio" style="color:#777;font-size:10px;line-height:1.5;margin-bottom:8px;">' + (name ? '…' : '') + '</div>' +
      '<div style="border-top:1px solid rgba(255,255,255,0.06);padding-top:8px;display:flex;flex-direction:column;gap:6px;">' +
        (MODE === 'open' ? '<div id="vh-launch-wrap" style="display:flex;flex-direction:column;gap:6px;"></div>' : '') +
        '<button id="vh-tree" style="text-align:left;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:6px;padding:7px 10px;cursor:pointer;font-size:10px;font-family:monospace;">🌳 Open the wishing tree</button>' +
      '</div>';
    document.body.appendChild(_panel);
    var launchWrap = _panel.querySelector('#vh-launch-wrap');
    if (launchWrap) populateDoors(launchWrap);
    _panel.querySelector('#vh-tree').onclick = function () {
      _panel.remove(); _panel = null;
      var el = document.getElementById('wishlist-pipeline-panel');
      if (el) { el.style.display = el.style.display === 'none' ? 'block' : 'none'; }
      else if (root.WishlistPipeline && root.WishlistPipeline.toggle) { root.WishlistPipeline.toggle(); }
    };
    if (name) fetchJSON('/api/persona/' + encodeURIComponent(name)).then(function (j) { var b = j && j.persona && j.persona.bio; if (b && _panel) _panel.querySelector('#vh-bio').textContent = b; });
  }

  function mount() {
    if (document.getElementById('visor-hud')) return;
    _pill = document.createElement('div');
    _pill.id = 'visor-hud';
    _pill.style.cssText = 'position:fixed;top:14px;left:12px;z-index:99990;display:none;align-items:center;gap:8px;background:rgba(8,9,10,0.85);border:1px solid rgba(255,255,255,0.08);border-radius:999px;padding:5px 12px;font-family:monospace;font-size:11px;color:#ccc;cursor:pointer;pointer-events:auto;backdrop-filter:blur(4px);';
    _pill.innerHTML =
      '<span id="vh-ident" style="color:#f7f8f8;">ghost</span>' +
      '<span id="vh-loc" style="padding:1px 7px;border:1px solid rgba(150,200,255,0.3);border-radius:999px;font-size:10px;">🌐</span>' +
      '<span id="vh-wish" style="color:#d4af37;font-size:10px;">🌱 …</span>';
    _pill.onclick = function (e) { e.stopPropagation(); togglePanel(); };
    document.body.appendChild(_pill);

    refresh();
    setInterval(refresh, 15000);   // counts drift slowly; no need to poll hot
    // gate on being in a room (belt-and-suspenders on top of the CSS gate)
    setInterval(function () {
      var inRoom = (typeof currentRoomSlug !== 'undefined' && currentRoomSlug);
      if (inRoom && !_visible) { _pill.style.display = 'flex'; _visible = true; refresh(); }
      else if (!inRoom && _visible) { _pill.style.display = 'none'; _visible = false; if (_panel) { _panel.remove(); _panel = null; } }
    }, 1000);
  }

  root.VisorHud = { mount: mount, refresh: refresh, mode: function (m) { if (LOC[m]) MODE = m; refresh(); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
  }
})(typeof window !== 'undefined' ? window : globalThis);
