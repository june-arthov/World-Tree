/* vrpanel.js — the forge "🥽 VR" control panel. One pulldown with every VR feature's live
 * indicators, on/off toggles, sliders, flight presets, physics params, and camera / editor-mirror
 * controls — so a builder can see and tune the whole VR rig from the top menu.
 *
 * It drives the live handles the forge puts on window (__xp, __handthrust, __handphysics, __voice,
 * __forgePresence, __forgeVR, LODForge) plus a shared window.__vrCfg feature-flag object the forge
 * render loop reads to enable/disable features. Camera FOV + editor-view mirror come through opts.
 *
 *   VRPanel.mount({ toast, getEditorCam:()=>camera, onMirror:(mode,val)=>{}, anchorTo:el })
 *     -> { toggle, show, hide, refresh, el, button }
 *
 * Pure helper clamp(v,a,b) is node-testable: `node vrpanel.js`.
 */
(function (root) {
  'use strict';
  function clamp(v, a, b) { v = +v; if (isNaN(v)) return a; return v < a ? a : (v > b ? b : v); }

  if (typeof document === 'undefined') {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    A(clamp(5, 0, 10) === 5 && clamp(-1, 0, 10) === 0 && clamp(99, 0, 10) === 10, 'clamp');
    A(clamp('x', 2, 9) === 2, 'clamp NaN → min');
    console.log(ok ? '🟢 VRPanel core PASS' : '🔴 VRPanel core FAIL');
    module.exports = { clamp: clamp };
    return;
  }

  // shared feature flags the forge render loop honours (created here if the forge didn't)
  var CFG = root.__vrCfg = root.__vrCfg || { spectral: true, laser: true, hud: false, heldby: true, handfly: true, stickfly: true, throw: true };

  function el(tag, css, html) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (html != null) e.innerHTML = html; return e; }

  function mount(opts) {
    opts = opts || {};
    var toast = opts.toast || function () {}, getCam = opts.getEditorCam || function () { return null; }, onMirror = opts.onMirror || function () {};
    var C = '#c9d1d9', SUB = '#8b949e', BLUE = '#58a6ff', BORDER = '#30363d', BG = '#161b22';

    var panel = el('div', 'position:fixed;top:40px;right:10px;width:320px;max-height:82vh;overflow-y:auto;z-index:1002;' +
      'background:' + BG + ';border:1px solid ' + BORDER + ';border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.55);' +
      'font:12px/1.4 system-ui,sans-serif;color:' + C + ';display:none;padding:10px 12px');
    panel.className = 'vrpanel';

    function header(t) { return el('div', 'font-weight:700;color:' + BLUE + ';margin:12px 0 5px;font-size:11px;letter-spacing:.04em;text-transform:uppercase', t); }
    function firstHeader(t) { var h = header(t); h.style.marginTop = '2px'; return h; }
    function row(label, control) { var r = el('div', 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin:5px 0'); var l = el('span', 'color:' + C, label); r.appendChild(l); r.appendChild(control); return r; }

    function toggle(get, set) {
      var b = el('button', 'min-width:44px;padding:3px 8px;border-radius:6px;border:1px solid ' + BORDER + ';cursor:pointer;font:inherit');
      function paint() { var on = !!get(); b.textContent = on ? 'ON' : 'off'; b.style.background = on ? '#238636' : '#21262d'; b.style.color = on ? '#e6ffec' : SUB; }
      b.onclick = function () { set(!get()); paint(); }; paint(); b._paint = paint; return b;
    }
    function slider(min, max, step, get, set, fmt) {
      var wrap = el('div', 'display:flex;align-items:center;gap:6px');
      var s = el('input'); s.type = 'range'; s.min = min; s.max = max; s.step = step; s.value = get(); s.style.cssText = 'width:120px;accent-color:' + BLUE;
      var v = el('span', 'color:' + SUB + ';min-width:34px;text-align:right', fmt ? fmt(get()) : String(get()));
      s.oninput = function () { set(+s.value); v.textContent = fmt ? fmt(+s.value) : s.value; };
      wrap.appendChild(s); wrap.appendChild(v); wrap._sync = function () { s.value = get(); v.textContent = fmt ? fmt(get()) : String(get()); }; return wrap;
    }
    function btn(label, fn) { var b = el('button', 'padding:4px 10px;border-radius:6px;border:1px solid ' + BORDER + ';background:#21262d;color:' + BLUE + ';cursor:pointer;font:inherit;margin:2px 4px 2px 0'); b.textContent = label; b.onclick = fn; return b; }

    // ── STATUS ──
    panel.appendChild(firstHeader('🥽 Status'));
    var statusEl = el('div', 'color:' + SUB + ';font-size:11.5px;white-space:pre-line;padding:2px 0'); panel.appendChild(statusEl);
    function refreshStatus() {
      var rep = (root.__forgeVR && root.__forgeVR()) || { line: '—', ok: false };
      var mode = '🖱 Desktop';
      try { var r = root.renderer || (root.__forge && root.__forge.renderer); if (r && r.xr && r.xr.isPresenting) { var s = r.xr.getSession && r.xr.getSession(); var hand = false; if (s) for (var i = 0; i < s.inputSources.length; i++) if (s.inputSources[i].hand) hand = true; mode = hand ? '🖐 Hands' : '🎮 Controllers'; } } catch (e) {}
      var peers = 0; try { peers = (root.__forgePresence && root.__forgePresence.count && root.__forgePresence.count()) || 0; } catch (e) {}
      var fps = ''; try { var f = document.getElementById('info-fps'); if (f) fps = ' · ' + f.textContent + 'fps'; } catch (e) {}
      statusEl.textContent = mode + ' · ' + peers + ' peer' + (peers === 1 ? '' : 's') + fps + '\ntools: ' + rep.line;
    }

    // ── FEATURES ──
    panel.appendChild(header('Features'));
    function feat(name, key, extra) { panel.appendChild(row(name, toggle(function () { return CFG[key] !== false; }, function (v) { CFG[key] = v; if (extra) try { extra(v); } catch (e) {} }))); }
    feat('🖐 Spectral hands', 'spectral');
    feat('🔫 Laser select', 'laser', function (v) { if (root.__xp && root.__xp.setEnabled) root.__xp.setEnabled(v); });
    feat('🏷 Input HUD', 'hud', function (v) { if (root.__xp && root.__xp.setHUD) root.__xp.setHUD(v); });
    feat('✊ Held-by glow', 'heldby');
    feat('🦸 Hand-fly', 'handfly');
    feat('🕹 Stick-fly', 'stickfly');
    feat('🤾 Throw physics', 'throw');
    panel.appendChild(row('🎙 Spatial voice', toggle(function () { return root.__voice && root.__voice.isOn && root.__voice.isOn(); }, function () { if (root.__voice && root.__voice.toggle) root.__voice.toggle(); })));

    // ── FLIGHT (HandThrust) ──
    panel.appendChild(header('Flight — hand-fly'));
    var presetRow = el('div', 'margin:3px 0');
    [['🐢', 'gentle'], ['🏊', 'cruise'], ['🚀', 'fast'], ['🦸', 'superman']].forEach(function (p) {
      presetRow.appendChild(btn(p[0] + ' ' + p[1], function () { if (root.__handthrust && root.__handthrust.applyPreset) { root.__handthrust.applyPreset(p[1]); syncFlight(); toast('🦸 ' + p[1] + ' flight'); } }));
    });
    panel.appendChild(presetRow);
    var sMax = slider(1, 12, 0.5, function () { return htCfg().maxSpeed || 4; }, function (v) { setHT({ maxSpeed: v }); }, function (v) { return (+v).toFixed(1); });
    var sRev = slider(1, 8, 0.5, function () { return htCfg().revSpeed || 2; }, function (v) { setHT({ revSpeed: v }); }, function (v) { return (+v).toFixed(1); });
    panel.appendChild(row('Max speed', sMax)); panel.appendChild(row('Reverse speed', sRev));
    panel.appendChild(row('Level flight', toggle(function () { return htCfg().levelFlight; }, function (v) { setHT({ levelFlight: v }); })));
    function htCfg() { try { return (root.__handthrust && root.__handthrust.getCfg && root.__handthrust.getCfg()) || {}; } catch (e) { return {}; } }
    function setHT(o) { try { if (root.__handthrust && root.__handthrust.setCfg) root.__handthrust.setCfg(o); } catch (e) {} }
    function syncFlight() { try { sMax._sync(); sRev._sync(); } catch (e) {} }

    // ── PHYSICS (handphysics) ──
    panel.appendChild(header('Physics — throw'));
    panel.appendChild(row('Gravity', slider(-25, 0, 0.5, function () { return hpCfg().gravity || -9.8; }, function (v) { setHP({ gravity: v }); }, function (v) { return (+v).toFixed(1); })));
    panel.appendChild(row('Bounce', slider(0, 0.95, 0.05, function () { return hpCfg().bounce || 0.45; }, function (v) { setHP({ bounce: v }); }, function (v) { return (+v).toFixed(2); })));
    function hpCfg() { try { return (root.__handphysics && root.__handphysics.getCfg && root.__handphysics.getCfg()) || {}; } catch (e) { return {}; } }
    function setHP(o) { try { if (root.__handphysics && root.__handphysics.setCfg) root.__handphysics.setCfg(o); } catch (e) {} }

    // ── CAMERA + editor mirror ──
    panel.appendChild(header('Camera / view'));
    panel.appendChild(row('Field of view', slider(45, 100, 1, function () { var c = getCam(); return (c && c.fov) || 55; }, function (v) { var c = getCam(); if (c) { c.fov = v; c.updateProjectionMatrix(); } }, function (v) { return Math.round(v) + '°'; })));
    var mirRow = el('div', 'margin:3px 0');
    mirRow.appendChild(btn('📷 Snap to editor view', function () { onMirror('snap'); toast('📷 view matched to the editor camera'); }));
    panel.appendChild(mirRow);
    panel.appendChild(row('🔒 Lock to editor view', toggle(function () { return CFG.mirror === true; }, function (v) { CFG.mirror = v; onMirror('follow', v); })));

    // ── TOOLS — bring web panels into VR (the devterm terminal, etc.) ──
    panel.appendChild(header('Tools'));
    var toolsRow = el('div', 'margin:3px 0');
    toolsRow.appendChild(btn('🖥 Open Devterm', function () { if (root.VRScreen) root.VRScreen.toggle('/devterm/', '🖥 Devterm', { w: 840, h: 540 }); else toast('screen unavailable'); }));
    toolsRow.appendChild(btn('🐝 Stereo QA', function () { if (root.__percyStereoCheck) root.__percyStereoCheck(); else toast('stereo check unavailable'); }));
    panel.appendChild(toolsRow);
    panel.appendChild(el('div', 'color:' + SUB + ';font-size:10.5px;margin-top:2px', 'a movable window — grab its bar to place it. (your own authed session)'));

    // ── CONTROLS (bindings legend) ──
    panel.appendChild(header('Controls'));
    panel.appendChild(el('div', 'color:' + SUB + ';font-size:11.5px;line-height:1.7',
      '<b style="color:' + C + '">Trigger / Pinch</b> — select / activate<br>' +
      '<b style="color:' + C + '">Grip</b> — grab an object · empty = menu<br>' +
      '<b style="color:' + C + '">Thumbstick</b> — dolphin-glide fly<br>' +
      '<b style="color:' + C + '">Both hands open + reach</b> — Superman fly<br>' +
      '<b style="color:' + C + '">Fist + pull back</b> — reverse · <b style="color:' + C + '">fling</b> to throw'));

    (document.body || document.documentElement).appendChild(panel);

    var shown = false, timer = null;
    function refresh() { refreshStatus(); }
    function show() { shown = true; panel.style.display = 'block'; refresh(); if (!timer) timer = setInterval(function () { if (shown) refresh(); }, 700); }
    function hide() { shown = false; panel.style.display = 'none'; if (timer) { clearInterval(timer); timer = null; } }
    function toggleP() { shown ? hide() : show(); }

    return { toggle: toggleP, show: show, hide: hide, refresh: refresh, el: panel };
  }

  var API = { mount: mount, clamp: clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.VRPanel = API;
})(typeof window !== 'undefined' ? window : globalThis);
