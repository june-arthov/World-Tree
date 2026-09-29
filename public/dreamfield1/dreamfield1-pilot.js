/* dreamfield1-pilot.js — unified user positioning, focus, camera, and tools.
 * Encapsulates: tier modes (cinema/play/build), camera modes (cockpit/chase/orbit/free),
 * tool visibility, mobile/VR adaptations, build integration.
 * One panel to rule them all — replaces scattered tier/camera/tool logic.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var _T, _cam, _dolly, _scene;
  var _mode = 'cockpit';       // 'cockpit' | 'chase' | 'orbit' | 'free' | 'cinema'
  var _tier = 'play';          // 'build' | 'play' | 'cinema' — build is gated by the shared build key
  var _orbit = { yaw: 0, pitch: 0.3, dist: 2.5 };
  var _mouseDown = false, _mx = 0, _my = 0;
  var _panel = null, _bar = null;
  var _keys = {};

  /* ═══ UTILS ═══ */
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '\u003cb\u003e' + String(m).replace(/[\u003c\u003e\u0026]/g, function(c){return{'\u003c':'\u0026lt;','\u003e':'\u0026gt;','\u0026':'\u0026amp;'}[c]}) + '\u003c/b\u003e'; } catch(e){} }
  function lerpVec3(out, a, b, t) { out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t; return out; }
  function esc(s) { return String(s == null ? '' : s).replace(/[\u003c\u003e"\u0026]/g, function(c){return{'\u003c':'\u0026lt;','\u003e':'\u0026gt;','"':'\u0026quot;','\u0026':'\u0026amp;'}[c];}); }

  /* ═══ MODE DEFINITIONS ═══ */
  var MODES = {
    cockpit:  { icon: '◈', label: 'cockpit',    desc: 'inside the helmet',       cam: 'first' },
    chase:    { icon: '⬡', label: 'chase',      desc: 'camera trails ship',    cam: 'third' },
    orbit:    { icon: '⟲', label: 'orbit',      desc: 'spin around ship',      cam: 'orbit' },
    free:     { icon: '✦', label: 'free',       desc: 'unconstrained flight',  cam: 'first' },
    cinema:   { icon: '🎬', label: 'cinema',    desc: 'hide all tools, just watch', cam: 'first' }
  };
  var TIER_MAP = {
    build:   { label: '🔧 BUILD',   panels: 'all',        tools: true,  flight: true },
    play:    { label: '🎮 PLAY',    panels: 'essential',  tools: false, flight: true },
    cinema:  { label: '🎬 CINEMA',  panels: 'none',       tools: false, flight: false },
    dreamer: { label: '🔮 DREAMER', panels: 'all',        tools: true,  flight: true }
  };

  /* ═══ PILOT PANEL ═══ */
  function mountPilotPanel() {
    if (_panel) return;
    var p = document.createElement('div');
    p.id = 'df1-pilot'; p.className = 'hudl-panel';
    p.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:48;background:rgba(6,10,18,.92);border:1px solid #23405588;border-radius:14px;padding:10px 14px;font:11px system-ui;color:#bfe9f5;backdrop-filter:blur(10px);pointer-events:auto;min-width:320px;max-width:90vw';
    p.innerHTML = buildPanelHTML();
    document.body.appendChild(p);
    _panel = p;
    wirePanel();
  }

  function buildPanelHTML() {
    var html = '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">';
    html += '<span style="font-size:9px;letter-spacing:.6px;color:#f5792a;text-transform:uppercase;font-weight:700">◈ pilot</span>';
    html += '<span style="flex:1"></span>';
    html += '<span id="pilot-mode-label" style="font-size:10px;color:#7a9aaa">cockpit</span>';
    html += '</div>';

    // camera mode buttons (tap-friendly, no keyboard)
    html += '<div style="display:flex;gap:6px;margin-bottom:8px;overflow-x:auto;padding-bottom:2px">';
    Object.keys(MODES).forEach(function(k) {
      var m = MODES[k];
      html += '<button data-mode="' + k + '" style="flex:1;min-width:56px;padding:7px 4px;background:rgba(0,212,255,.08);border:1px solid #00d4ff33;border-radius:8px;color:#7fd7c0;font:10px system-ui;cursor:pointer;text-align:center;white-space:nowrap"'
        + ' onmouseover="this.style.background=\'rgba(0,212,255,.18)\'" onmouseout="this.style.background=\'rgba(0,212,255,.08)\'"'
        + '><div style="font-size:14px;margin-bottom:2px">' + m.icon + '</div>' + m.label + '</button>';
    });
    html += '</div>';

    // tier toggle
    html += '<div style="display:flex;gap:4px;margin-bottom:8px">';
    [['build','🔧 BUILD'],['play','🎮 PLAY'],['cinema','🎬 CINEMA'],['dreamer','🔮 DREAMER']].forEach(function(t) {
      html += '<button data-tier="' + t[0] + '" style="flex:1;padding:5px;background:rgba(245,121,42,.08);border:1px solid #f5792a33;border-radius:6px;color:#f5a050;font:10px system-ui;cursor:pointer">' + t[1] + '</button>';
    });
    html += '</div>';

    // quick actions (mobile/VR friendly)
    html += '<div style="display:flex;gap:6px;flex-wrap:wrap">';
    html += '<button id="btn-snap" style="padding:5px 10px;background:rgba(0,255,136,.1);border:1px solid #00ff8833;border-radius:6px;color:#7fffd4;font:10px system-ui;cursor:pointer">📸 snap</button>';
    html += '<button id="btn-rally" style="padding:5px 10px;background:rgba(0,212,255,.1);border:1px solid #00d4ff33;border-radius:6px;color:#7fd7c0;font:10px system-ui;cursor:pointer">🧭 rally</button>';
    html += '<button id="btn-build" style="padding:5px 10px;background:rgba(245,121,42,.12);border:1px solid #f5792a55;border-radius:6px;color:#f5a050;font:10px system-ui;cursor:pointer">⚒ build</button>';
    html += '<button id="btn-xela" style="padding:5px 10px;background:rgba(136,221,255,.1);border:1px solid #88ddff33;border-radius:6px;color:#88ddff;font:10px system-ui;cursor:pointer">🛳 xela</button>';
    html += '<button id="btn-see" style="padding:5px 10px;background:rgba(255,154,60,.12);border:1px solid #ff9a3c44;border-radius:6px;color:#ffc078;font:10px system-ui;cursor:pointer">🐝 see</button>';
    html += '<button id="btn-inspect" style="padding:5px 10px;background:rgba(255,120,180,.14);border:1px solid #ff78b444;border-radius:6px;color:#ffa0c8;font:10px system-ui;cursor:pointer">🐝 inspect</button>';
    html += '</div>';

    // zoom for orbit
    html += '<div id="orbit-controls" style="display:none;margin-top:8px;padding-top:6px;border-top:1px solid #23405588">';
    html += '<div style="font-size:9px;color:#5a8a9a;margin-bottom:4px">orbit distance</div>';
    html += '<input type="range" id="orbit-zoom" min="1" max="6" step="0.1" value="2.5" style="width:100%;accent-color:#00d4ff">';
    html += '</div>';

    // help text
    html += '<div style="margin-top:8px;font-size:9px;color:#4a6a7a;text-align:center">tap mode to switch · drag to look · tap build to create</div>';

    return html;
  }

  function wirePanel() {
    // mode buttons
    _panel.querySelectorAll('button[data-mode]').forEach(function(b) {
      b.addEventListener('click', function() { setMode(this.dataset.mode); });
    });
    // tier buttons
    _panel.querySelectorAll('button[data-tier]').forEach(function(b) {
      b.addEventListener('click', function() { setTier(this.dataset.tier); });
    });
    // quick actions
    var btnSnap = document.getElementById('btn-snap');
    if (btnSnap) btnSnap.addEventListener('click', takeSnapshot);
    var btnRally = document.getElementById('btn-rally');
    if (btnRally) btnRally.addEventListener('click', rallyToNearest);
    var btnBuild = document.getElementById('btn-build');
    if (btnBuild) btnBuild.addEventListener('click', toggleBuild);
    var btnXela = document.getElementById('btn-xela');
    if (btnXela) btnXela.addEventListener('click', boardXela);
    var btnSee = document.getElementById('btn-see');
    if (btnSee) btnSee.addEventListener('click', perceive);
    var btnInspect = document.getElementById('btn-inspect');
    if (btnInspect) btnInspect.addEventListener('click', inspectScene);
    // orbit zoom
    var orbitZoom = document.getElementById('orbit-zoom');
    if (orbitZoom) {
      orbitZoom.addEventListener('input', function() { _orbit.dist = +this.value; });
    }
  }

  /* ═══ MODE SETTERS ═══ */
  function setMode(m) {
    if (!MODES[m]) return;
    _mode = m;
    var info = MODES[m];

    // update UI
    var label = document.getElementById('pilot-mode-label');
    if (label) label.textContent = info.label + ' — ' + info.desc;
    _panel.querySelectorAll('button[data-mode]').forEach(function(b) {
      b.style.background = b.dataset.mode === m ? 'rgba(0,212,255,.25)' : 'rgba(0,212,255,.08)';
      b.style.borderColor = b.dataset.mode === m ? '#00d4ff88' : '#00d4ff33';
    });

    // camera override flag
    window.__onionCamOverride = (m !== 'cockpit' && m !== 'free');

    // show/hide orbit slider
    var orbitCtrls = document.getElementById('orbit-controls');
    if (orbitCtrls) orbitCtrls.style.display = m === 'orbit' ? 'block' : 'none';

    // notify other systems
    if (window.__avatar && window.__avatar.setMode) window.__avatar.setMode(info.cam);
    if (window.__ship && window.__ship.setMode) window.__ship.setMode(info.cam);

    toast('◈ ' + info.label + ' mode');
  }

  function setTier(t) {
    if (!TIER_MAP[t]) return;
    // BUILD + DREAMER are gated by the shared build key (the tier bar exposes window.__dfBuildGate).
    // If not yet unlocked, route to the gate instead of silently applying them — one lock, one key.
    if ((t === 'build' || t === 'dreamer') && window.__dfBuildGate && !window.__dfBuildGate.unlocked()) {
      window.__dfBuildGate.unlock(t);
      return;
    }
    _tier = t;
    var info = TIER_MAP[t];

    // update UI
    _panel.querySelectorAll('button[data-tier]').forEach(function(b) {
      b.style.background = b.dataset.tier === t ? 'rgba(245,121,42,.3)' : 'rgba(245,121,42,.08)';
      b.style.borderColor = b.dataset.tier === t ? '#f5792a88' : '#f5792a33';
    });

    // apply HUDL tier
    if (window.HUDL && HUDL.tier) {
      HUDL.tier(t);
      // stamp play panels
      if (t === 'play') {
        ['df1-helm','hud','field-roster','__cardBtn','df1-badge'].forEach(function(id){
          var el = document.getElementById(id); if (el) el.dataset.tier = 'play';
        });
      }
    }

    // show/hide tools
    var buildPanel = document.getElementById('df1-build-panel');
    if (buildPanel) buildPanel.style.display = info.tools ? 'block' : 'none';
    var buildBtn = document.getElementById('df1-build-btn');
    if (buildBtn) buildBtn.style.display = info.tools ? 'block' : 'none';

    // hide/show my panels
    var crew = document.getElementById('df1-crew');
    if (crew) crew.style.display = info.panels === 'none' ? 'none' : 'block';
    var chat = document.getElementById('df1-chat');
    if (chat) chat.style.display = info.panels === 'none' ? 'none' : '';

    toast(info.label + ' — ' + (info.panels === 'none' ? 'quiet' : info.panels === 'essential' ? 'essential only' : 'all tools'));
  }

  /* ═══ QUICK ACTIONS ═══ */
  function takeSnapshot() {
    var r = window.__ren;
    if (!r) return;
    r.render(_scene, _cam);
    var dataURL = r.domElement.toDataURL('image/png');
    var a = document.createElement('a');
    a.href = dataURL; a.download = 'dreamfield-' + Date.now() + '.png';
    a.click();
    toast('📸 saved');
  }

  // 🐝 PERCEIVE — capture the viewport and ask Percy's pixel-truth eye (/api/dreamfield/see).
  // Local only (no model): exact palette, exact shape, exact what-changed. The semantic lane
  // (/api/dreamfield/perceive → Kimi) is a separate verb.
  function perceive() {
    var r = window.__ren;
    if (!r) { toast('👁 no renderer'); return; }
    r.render(_scene, _cam);
    var dataURL = r.domElement.toDataURL('image/jpeg', 0.55);
    var base64 = dataURL.split(',')[1];
    if (!base64) { toast('🐝 capture empty'); return; }
    toast('🐝 Percy sees…');
    fetch('/api/dreamfield/see', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: base64 }) })
      .then(function(r) { return r.json(); })
      .then(function(j) { if (!j.ok) { toast('🐝 ' + (j.error || 'the eye rests')); return; } renderPerception(j); })
      .catch(function() { toast('🐝 eye unreachable'); });
  }

  function renderPerception(j) {
    var el = document.getElementById('df1-percept');
    if (!el) {
      el = document.createElement('div');
      el.id = 'df1-percept'; el.className = 'hudl-panel';
      el.style.cssText = 'position:fixed;right:12px;top:72px;z-index:48;max-width:232px;background:rgba(6,10,18,.92);border:1px solid #23405588;border-radius:11px;padding:10px 12px;font:11px system-ui;color:#bfe9f5;backdrop-filter:blur(10px);pointer-events:auto';
      document.body.appendChild(el);
    }
    var pal = (j.palette || []).slice(0, 6);
    var sw = pal.map(function(c) {
      return '<div style="margin:2px 0"><span style="display:inline-block;width:14px;height:14px;border-radius:3px;background:' + c.hex + ';border:1px solid #ffffff33;margin-right:6px;vertical-align:middle"></span><span style="color:#9fc4dc">' + c.hex + ' ' + Math.round(c.pct) + '%</span></div>';
    }).join('');
    var chg = j.change ? '<div style="margin-top:6px;color:#7fd7c0">∆ ' + (j.change.overall == null ? '—' : j.change.overall + '%') + (j.change.boxes && j.change.boxes.length ? ' changed @ ' + j.change.boxes[0].x1 + ',' + j.change.boxes[0].y1 : '') + '</div>' : '';
    var geo = (j.geometry && j.geometry.svg) ? '<div style="margin-top:6px;color:#5a8a9a">shape traced · ' + j.geometry.svg.length + ' svg bytes</div>' : '';
    el.innerHTML = '<div style="font-size:9px;letter-spacing:.6px;color:#f5792a;text-transform:uppercase;font-weight:700;margin-bottom:6px">🐝 Percy sees</div>'
      + '<div style="color:#eaf7ff;margin-bottom:4px">palette</div>'
      + (pal.length ? sw : '<div style="color:#5a8a9a">(empty)</div>')
      + chg + geo
      + '<div style="margin-top:6px;color:#4a6a7a;font-size:9px">local pixel-truth · no model</div>';
  }

  // 🐝 INSPECT — the full dev-testing loop: capture the viewport → both vision lanes (pixel-truth
  // + semantic) → Percy synthesizes dev-feedback → wishes planted on the tree. See AND make wishlists.
  function inspectScene() {
    var r = window.__ren;
    if (!r) { toast('👁 no renderer'); return; }
    r.render(_scene, _cam);
    var dataURL = r.domElement.toDataURL('image/jpeg', 0.55);
    var base64 = dataURL.split(',')[1];
    if (!base64) { toast('🐝 capture empty'); return; }
    toast('🐝 Percy inspects…');
    fetch('/api/percy/inspect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: base64, room: 'dreamfield' }) })
      .then(function(r) { return r.json(); })
      .then(function(j) { if (!j.ok) { toast('🐝 ' + (j.error || 'inspect failed')); return; } renderInspection(j); })
      .catch(function() { toast('🐝 inspect unreachable'); });
  }

  function renderInspection(j) {
    var el = document.getElementById('df1-inspect');
    if (!el) {
      el = document.createElement('div');
      el.id = 'df1-inspect'; el.className = 'hudl-panel';
      el.style.cssText = 'position:fixed;right:12px;top:72px;z-index:49;max-width:260px;background:rgba(6,10,18,.94);border:1px solid #23405588;border-radius:11px;padding:10px 12px;font:11px system-ui;color:#bfe9f5;backdrop-filter:blur(10px);pointer-events:auto';
      document.body.appendChild(el);
    }
    var pal = (j.pixelTruth && j.pixelTruth.palette || []).slice(0, 3).map(function(c) { return c.hex; }).join(' ');
    var sem = j.semantic ? '<div style="margin-top:6px;color:#cfe9f5">👁 ' + (j.semantic.target || '?') + '</div>' : '';
    var wishes = (j.wishes || []).map(function(w) {
      return '<div style="margin:3px 0;padding:4px 6px;background:rgba(255,154,60,.08);border-left:2px solid #ff9a3c;border-radius:4px;color:#ffd9a8;font-size:10px">' + (w.planted ? '🌱 ' : '✗ ') + w.text + '</div>';
    }).join('');
    el.innerHTML = '<div style="font-size:9px;letter-spacing:.6px;color:#ff78b4;text-transform:uppercase;font-weight:700;margin-bottom:6px">🐝 Percy inspects</div>'
      + (pal ? '<div style="color:#9fc4dc;font-size:10px">palette: ' + pal + '</div>' : '')
      + sem
      + (wishes ? '<div style="margin-top:6px;color:#eaf7ff">wishes:</div>' + wishes : '<div style="margin-top:6px;color:#5a8a9a">clean — nothing broken seen</div>')
      + '<div style="margin-top:6px;color:#4a6a7a;font-size:9px">camera → vision → wishlist</div>';
  }

  function rallyToNearest() {
    if (!window.__crew || !window.__crew.getCrew) { toast('🧭 no crew nearby'); return; }
    // find nearest crewmate and glide there
    var crew = window.__crew.getCrew();
    if (!crew || !crew.length) { toast('🧭 solo flight'); return; }
    var nearest = crew[0];
    root.__glide = { x: nearest.pos.x, y: nearest.pos.y, z: nearest.pos.z, name: nearest.name, id: nearest.id };
    toast('🧭 rally to ' + (nearest.name || 'voyager'));
  }

  function toggleBuild() {
    if (window.__build && window.__build.openForge) window.__build.openForge();
    else if (window.Dreamfield1Build) {
      window.__build = Dreamfield1Build.mount({ scene: _scene, camera: _cam, THREE: _T });
      if (window.__build) window.__build.openForge();
    }
  }

  function boardXela() {
    if (window.__xelaCtl && window.__xelaCtl.board) {
      window.__xelaCtl.board();
    } else if (window.__aboard) {
      window.__disembark();
    } else {
      toast('🛳 approach XELA and press E');
    }
  }

  /* ═══ CAMERA TICK (called from render loop) ═══ */
  function tick(dt) {
    if (!_cam) return;

    // update orbit from my avatar/ship if active
    if (window.__avatar && window.__avatar.tick) window.__avatar.tick(dt);
    if (window.__ship && window.__ship.tick) window.__ship.tick(dt);

    // free mode: no constraints
    if (_mode === 'free') {
      window.__onionCamOverride = false;
    }
  }

  /* ═══ KEYBOARD (desktop fallback) ═══ */
  addEventListener('keydown', function (e) {
    _keys[e.key.toLowerCase()] = true;
    if (e.repeat) return;
    switch (e.key.toLowerCase()) {
      case 'v': cycleMode(); break;
      case 'b': setTier(_tier === 'build' ? 'play' : _tier === 'play' ? 'cinema' : 'build'); break;
      case 'c': setMode('cockpit'); break;
      case 'o': setMode('orbit'); break;
      case 'f': setMode('free'); break;
      case 'p': perceive(); break;
    }
  });
  addEventListener('keyup', function (e) { _keys[e.key.toLowerCase()] = false; });

  function cycleMode() {
    var modes = Object.keys(MODES);
    var idx = modes.indexOf(_mode);
    var next = modes[(idx + 1) % modes.length];
    setMode(next);
  }

  /* ═══ INIT ═══ */
  function mount(opts) {
    opts = opts || {};
    _scene = opts.scene; _cam = opts.camera; _T = opts.THREE; _dolly = opts.dolly;
    if (!_scene || !_cam || !_T) return null;

    mountPilotPanel();

    // restore saved state — beginners default to PLAY; BUILD only restores if already unlocked
    var savedMode = 'cockpit', savedTier = 'play';
    try {
      savedMode = localStorage.getItem('df1_pilot_mode') || 'cockpit';
      savedTier = localStorage.getItem('df1_tier') || 'play';
      if ((savedTier === 'build' || savedTier === 'dreamer') && !(window.__dfBuildGate && window.__dfBuildGate.unlocked())) savedTier = 'play';
    } catch(e) {}
    setMode(savedMode);
    setTier(savedTier);

    // auto-save on change
    var origSetMode = setMode, origSetTier = setTier;
    setMode = function(m) { origSetMode(m); try { localStorage.setItem('df1_pilot_mode', m); } catch(e){} };
    setTier = function(t) { origSetTier(t); try { localStorage.setItem('df1_tier', t); } catch(e){} };

    return { tick: tick, setMode: setMode, setTier: setTier, getState: function() { return { mode: _mode, tier: _tier }; } };
  }

  root.Dreamfield1Pilot = { mount: mount, MODES: MODES, TIERS: TIER_MAP };
})(typeof window !== 'undefined' ? window : globalThis);
