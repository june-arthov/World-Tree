/* dreamfield1-xela-hub.js — THE XELA HUB: one main panel for every XELA UI surface.
 *
 * Consolidates the ~10 scattered XELA modules (voice chat, hull-see, boarding, pilot,
 * copilot, interior, screens, compass) into ONE layered panel. Layer UI/UX: a tab bar
 * (💬 Talk · 👁 See · 🧭 Navigate · 🛠 Systems · 📋 Crew) + the active layer's content.
 *
 * Headset-first: every action is a pointer button (no keyboard), the panel is a HUDL
 * `.hudl-panel` (draggable/revealable like every other field panel), and it AGGREGATES
 * the existing module APIs — it never re-implements what they already do. This is the
 * single entry point; the deep chat/screens still live in their modules, summoned from here.
 *
 *   window.Dreamfield1XelaHub.mount()   → build + show the hub
 *   window.__xelaHub.show()/hide()/layer('see')
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.Dreamfield1XelaHub = { mount: function () { return null; } };
    return;
  }

  var _el = null;
  var _layer = 'talk';
  var _lastSight = null;
  var _chatLines = [];   // persistent chat log — survives layer switches (the one-frame consolidation)

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + esc(m) + '</b>'; } catch (e) {} }

  function voice() { return root.__xelaVoice || null; }
  function pilot() { return root.__xelaPilot || null; }
  function copilot() { return root.__xelaCopilot || null; }
  function ship() { return root.__xelaShip || null; }
  function state() { try { return voice() && voice().getState ? voice().getState() : {}; } catch (e) { return {}; } }

  function LAYERS() {
    var all = [
      ['talk', '💬 Talk', talkHTML],
      ['see', '👁 See', seeHTML],
      ['nav', '🧭 Navigate', navHTML],
      ['sys', '🛠 Systems', sysHTML],
      ['crew', '📋 Crew', crewHTML],
      ['screens', '📺 Screens', screensHTML],
      ['station', '🧭 Station', stationHTML],
    ];
    // Context-aware: in a ship scape without the dreamfield1 voice/pilot/copilot modules,
    // only the screens + station layers apply (they run off window.__xela / __xelaScreens).
    if (!root.__xelaVoice && !root.__xelaPilot && !root.__xelaCopilot) {
      return all.filter(function (t) { return t[0] === 'screens' || t[0] === 'station'; });
    }
    return all;
  }

  // ── layer bodies ──
  function chatLinesHTML() {
    return _chatLines.slice(-40).map(function (l) {
      var who = l[0], text = l[1], heart = l[2];
      if (who === 'you') return '<div style="margin-bottom:5px"><span style="color:#9effa0;font-weight:600">you:</span> <span style="color:#bfe9f5">' + esc(text) + '</span></div>';
      var heartLabel = heart ? ' <span style="color:#445566;font-size:9px">(' + heart + ')</span>' : '';
      return '<div style="margin-bottom:5px"><span style="color:#58e6ff;font-weight:600">🛳 XELA:</span>' + heartLabel + ' <span style="color:#bfe9f5">' + esc(text) + '</span></div>';
    }).join('');
  }

  function talkHTML() {
    return '<div style="display:flex;gap:6px;margin-bottom:8px">' +
      '<input id="xhub-talk-input" placeholder="speak to XELA…" style="flex:1;background:#0d1520;border:1px solid #24405c;border-radius:8px;color:#bfe9f5;padding:8px 10px;font-size:12px;outline:none">' +
      '<button data-xhub="talk-send" style="padding:8px 14px;border:1px solid #58e6ff44;border-radius:8px;background:rgba(88,230,255,.1);color:#58e6ff;font:700 11px system-ui;cursor:pointer">say</button></div>' +
      '<div id="xhub-talk-log" style="max-height:170px;overflow:auto;margin-bottom:8px;padding:4px 6px;background:rgba(10,20,30,.35);border:1px solid #24405c33;border-radius:8px;font:11px/1.5 system-ui">' + chatLinesHTML() + '</div>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
      btn('talk-crew', '🧭 crew?') + btn('talk-home', '🏠 home') + btn('talk-see', '👁 see me') + btn('talk-poem', '📜 poem') +
      '</div>';
  }

  function seeHTML() {
    return '<button data-xhub="see-now" style="width:100%;padding:12px;border:1px solid #ff78b444;border-radius:10px;background:rgba(255,120,180,.12);color:#ffa0c8;font:700 13px system-ui;cursor:pointer">👁 Look now</button>' +
      '<div style="margin-top:8px;color:#7fa8c8;font-size:10px">opens the hull cameras → vision + exact distance + motion</div>' +
      (_lastSight ? ('<div style="margin-top:8px;padding:6px 8px;background:rgba(88,230,255,.06);border-left:2px solid #58e6ff;border-radius:4px;color:#bfe9f5;font-size:11px">' + esc(_lastSight) + '</div>') : '');
  }

  function navHTML() {
    return '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
      btn('nav-board', '🛸 Board') + btn('nav-disembark', '🚪 Disembark') + btn('nav-lock', '🔒 Lock to me') +
      btn('nav-rally', '🧲 Rally scouts') + btn('nav-home', '🏠 Carry home') +
      '</div>' +
      '<div style="margin-top:8px;color:#7fa8c8;font-size:10px">' + navStatus() + '</div>';
  }

  function sysHTML() {
    return '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
      btn('sys-forge', '⚒ Forge') + btn('sys-walk', '🚶 Walk deck') + btn('sys-wires', '🧭 Wiring') +
      btn('sys-cam', '📷 Hull cam') + btn('sys-chart', '🗺 Nav chart') +
      '</div>';
  }

  function crewHTML() {
    var s = state();
    var pos = Array.isArray(s.position) ? s.position.map(function (n) { return (+n).toFixed(0); }).join(', ') : '—';
    return '<div style="font-size:11px;line-height:1.7">' +
      '<div>📍 XELA: <span style="color:#58e6ff">' + esc(pos) + '</span></div>' +
      '<div>👥 crew aboard: <span style="color:#58e6ff">' + esc(s.crewAboard || 0) + '</span></div>' +
      '<div>🐝 scouts visible: <span style="color:#58e6ff">' + esc(s.scoutsVisible || 0) + '</span></div>' +
      '<div>📏 you are <span style="color:#58e6ff">' + esc(s.playerDistance != null ? s.playerDistance + 'u' : '—') + '</span> from her hull</div>' +
      (s.spatialLock ? '<div>🔒 spatial lock: <span style="color:#7fffd4">engaged</span></div>' : '') +
      '</div>';
  }

  function navStatus() {
    var s = state();
    return 'distance ' + (s.playerDistance != null ? s.playerDistance + 'u' : '—') + ' · bearing ' + (s.bearing != null ? s.bearing + '°' : '—');
  }

  // ── 📺 Screens — live thumbnails of the diegetic hull screens (canvas textures) ──
  function screensHTML() {
    var sc = (root.__xelaScreens && root.__xelaScreens.get) ? root.__xelaScreens.get() : null;
    if (!sc || !Object.keys(sc).length) return '<div style="color:#5a8a9a;font-size:10px">screens not online yet — board XELA to wake them</div>';
    var names = { exterior: '🌍 Exterior', crew: '👥 Crew', systems: '🛠 Systems', nav: '🗺 Nav chart' };
    return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">' +
      Object.keys(names).map(function (k) {
        var s = sc[k]; var src = '';
        try { if (s && s.screen && s.screen.canvas) src = s.screen.canvas.toDataURL('image/png'); } catch (e) {}
        return '<div style="border:1px solid #24405c55;border-radius:8px;overflow:hidden">' +
          '<div style="color:#7fa8c8;font-size:9px;padding:3px 6px;background:rgba(10,20,30,.5)">' + names[k] + '</div>' +
          (src ? '<img src="' + src + '" style="width:100%;display:block">' : '<div style="color:#445566;font-size:9px;padding:6px">—</div>') +
          '</div>';
      }).join('') + '</div>';
  }

  function btn(id, label) {
    return '<button data-xhub="' + id + '" style="padding:7px 10px;border:1px solid #24405c;border-radius:8px;background:rgba(10,20,30,.6);color:#7fa8c8;font:600 11px system-ui;cursor:pointer">' + label + '</button>';
  }

  // ── 🧭 Station — the ship's wiring controls (mood / thrust / screens / collision).
  // Aggregates the farmforge xela-ship.js wiring (window.__xela) into the hub, so the
  // ⟨ STATION ⟩ HUDL panel is no longer a separate surface — one frame, one ship.
  function stationHTML() {
    if (!root.__xela) return '<div style="color:#5a8a9a;font-size:10px">ship wiring not loaded — the STATION controls wake when the XELA hull is in the field</div>';
    return '<div style="font-size:10px;color:#7fa8c8;margin-bottom:4px">mood lights</div>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px">' +
      btn('st-mood-calm', 'CALM') + btn('st-mood-alert', 'ALERT') + btn('st-mood-warp', 'WARP') + btn('st-mood-dream', 'DREAM') +
      '</div>' +
      '<div style="font-size:10px;color:#7fa8c8;margin-bottom:2px">thrust <span id="xhub-thrust-v" style="color:#58e6ff">0%</span></div>' +
      '<input id="xhub-thrust" type="range" min="0" max="100" value="0" style="width:100%;margin-bottom:8px;accent-color:#58e6ff">' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
      btn('st-webcam', '📷 Main cam') + btn('st-collision', '💥 Collision') +
      '</div>';
  }

  function headerHTML() {
    return '<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #24405c55">' +
      '<span style="font-size:20px">🛳</span>' +
      '<div style="flex:1"><div style="color:#58e6ff;font-weight:700;font-size:12px;letter-spacing:.05em">XELA</div>' +
      '<div style="color:#7fa8c8;font-size:10px">the ship · one panel, layered</div></div>' +
      '<span style="color:#445566;cursor:pointer;font-size:16px" data-xhub="close">×</span></div>';
  }

  function tabsHTML() {
    var T = LAYERS();
    return '<div style="display:flex;gap:2px;padding:6px 8px;border-bottom:1px solid #24405c55;flex-wrap:wrap">' +
      T.map(function (t) {
        var on = t[0] === _layer;
        return '<button data-xhub="layer:' + t[0] + '" style="flex:1;padding:6px 3px;border:1px solid ' + (on ? '#58e6ff66' : '#24405c44') +
          ';border-radius:8px;background:' + (on ? 'rgba(88,230,255,.14)' : 'rgba(10,20,30,.5)') +
          ';color:' + (on ? '#58e6ff' : '#7fa8c8') + ';font:700 10px system-ui;cursor:pointer">' + t[1] + '</button>';
      }).join('') + '</div>';
  }

  function build() {
    if (_el) return;
    _el = document.createElement('div');
    _el.id = 'xela-hub';
    _el.className = 'hudl-panel';
    _el.style.cssText = 'position:fixed;right:14px;top:64px;z-index:9000;width:300px;' +
      'background:rgba(6,10,18,.94);border:1px solid #58e6ff44;border-radius:14px;color:#bfe9f5;' +
      'font:12px/1.5 system-ui;backdrop-filter:blur(12px);pointer-events:auto;box-shadow:0 6px 28px rgba(88,230,255,.16)';
    _el.innerHTML = headerHTML() + tabsHTML() + '<div id="xela-hub-body" style="padding:10px 12px;max-height:50vh;overflow:auto"></div>';
    document.body.appendChild(_el);
    wire();
    render();
  }

  function render() {
    var body = document.getElementById('xela-hub-body');
    if (!body) return;
    var t = (LAYERS().find(function (l) { return l[0] === _layer; }) || LAYERS()[0]);
    body.innerHTML = t[2]();
    // re-bind the fresh buttons
    var tabs = _el.querySelectorAll('[data-xhub^="layer:"]');
    tabs.forEach(function (b) {
      b.onclick = function () { setLayer(b.getAttribute('data-xhub').split(':')[1]); };
    });
  }

  function setLayer(l) {
    _layer = l;
    // re-render tabs (active state) + body
    var old = _el;
    _el.innerHTML = headerHTML() + tabsHTML() + '<div id="xela-hub-body" style="padding:10px 12px;max-height:50vh;overflow:auto"></div>';
    wire();
    render();
  }

  function wire() {
    if (!_el) return;
    _el.querySelectorAll('[data-xhub]').forEach(function (b) {
      var a = b.getAttribute('data-xhub');
      if (a === 'close') { b.onclick = hide; return; }
      if (a.indexOf('layer:') === 0) return;   // handled in render()
      if (a === 'talk-send') {
        b.onclick = function () {
          var inp = document.getElementById('xhub-talk-input');
          var t = inp ? inp.value.trim() : '';
          if (!t) return; inp.value = '';
          if (voice() && voice().ask) voice().ask(t);
          else toast('XELA voice not loaded');
        };
        return;
      }
      b.onclick = function () { act(a); };
    });
    var inp = document.getElementById('xhub-talk-input');
    if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var s = _el.querySelector('[data-xhub="talk-send"]'); if (s) s.click(); } });
    var thrust = document.getElementById('xhub-thrust');
    if (thrust) thrust.oninput = function () {
      var v = document.getElementById('xhub-thrust-v');
      if (v) v.textContent = thrust.value + '%';
      if (root.__xela && root.__xela.boosters) root.__xela.boosters.thrust(thrust.value / 100);
    };
  }

  function act(a) {
    switch (a) {
      case 'talk-crew': case 'nav-rally':
        if (pilot() && pilot().rallyScouts) pilot().rallyScouts(); else if (root.__vmScouts && root.__vmScouts.rallyScouts) root.__vmScouts.rallyScouts();
        toast('🧲 scouts rally'); break;
      case 'talk-home': case 'nav-home':
        if (root.__fieldCam && root.__fieldCam.look) { root.__fieldCam.look(0, -15, 2730); toast('🛳 carried home'); }
        else if (copilot() && copilot().disembark) copilot().disembark();
        break;
      case 'talk-see': case 'see-now':
        if (voice() && voice().see) { voice().see(); _lastSight = 'look in progress…'; }
        else toast('hull cameras not loaded'); break;
      case 'talk-poem':
        if (voice() && voice().poem) voice().poem('waking'); break;
      case 'nav-board':
        if (root.boardIntoXela) root.boardIntoXela(); else toast('board not loaded'); break;
      case 'nav-disembark':
        if (copilot() && copilot().disembark) copilot().disembark(); else toast('disembark not loaded'); break;
      case 'nav-lock':
        if (pilot() && pilot().lockToPlayer) {
          var l = pilot().isLockedToPlayer ? pilot().isLockedToPlayer() : false;
          pilot().lockToPlayer(!l);
          toast(l ? '🔓 released' : '🔒 locked to you');
        } else toast('pilot not loaded'); break;
      case 'sys-forge':
        if (copilot() && copilot().forge) copilot().forge(); else toast('forge overlay not loaded'); break;
      case 'sys-walk':
        if (copilot() && copilot().walk) copilot().walk(); else toast('walk not loaded'); break;
      case 'sys-wires': case 'sys-cam': case 'sys-chart':
        toast('🛠 ' + a.replace('sys-', '') + ' — summon from the interior screens'); break;
      case 'st-mood-calm':
        if (root.__xela) root.__xela.lights.mood('calm', 0x00ffff, 1.2); break;
      case 'st-mood-alert':
        if (root.__xela) root.__xela.lights.mood('alert', 0xff2200, 1.8); break;
      case 'st-mood-warp':
        if (root.__xela) root.__xela.lights.mood('warp', 0xb400ff, 1.5); break;
      case 'st-mood-dream':
        if (root.__xela) root.__xela.lights.mood('dream', 0xff2d78, 1.4); break;
      case 'st-webcam':
        if (root.__xela && root.__xela.screens) root.__xela.screens.webcam('LARG_MAIN_SCREEN'); break;
      case 'st-collision':
        if (root.__xela && root.__xela.collision && root.__xela.parts) {
          try { root.__xela.collision.toggle(!root.__xela.parts().collision.visible); } catch (e) {}
        }
        break;
    }
  }

  function show() { if (!_el) build(); _el.style.display = 'block'; refresh(); }
  function hide() { if (_el) _el.style.display = 'none'; }
  function setSight(text) {
    _lastSight = String(text || '');
    if (_el && _layer === 'see') render();
  }
  function hubAddLine(who, text, heart) {
    _chatLines.push([who, String(text || ''), heart || null]);
    if (_chatLines.length > 200) _chatLines = _chatLines.slice(-200);
    if (_el && _layer === 'talk') render();
  }
  function refresh() {
    // update the header status + crew layer live
    var body = document.getElementById('xela-hub-body');
    if (body && _layer === 'crew') render();
  }

  function mount() {
    build();
    // a floating launcher when the hub is hidden (so it's reachable in headset without a key)
    var launcher = document.createElement('div');
    launcher.id = 'xela-hub-launcher';
    launcher.style.cssText = 'position:fixed;bottom:96px;right:14px;z-index:8999;width:46px;height:46px;border:1px solid #58e6ff44;border-radius:50%;background:rgba(6,10,18,.88);color:#58e6ff;font-size:22px;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 12px rgba(0,0,0,.4)';
    launcher.textContent = '🛳';
    launcher.title = 'XELA hub';
    launcher.onclick = function () { show(); };
    document.body.appendChild(launcher);
    // live-refresh the 📺 Screens thumbnails while that layer is open
    setInterval(function () { if (_el && _layer === 'screens') render(); }, 2000);
    show();
    return { show: show, hide: hide, layer: setLayer, refresh: refresh, setSight: setSight, addChatLine: hubAddLine };
  }

  root.Dreamfield1XelaHub = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
