/* hand-thrust.js — two-handed "swim through space" locomotion (plan 55 / the dolphin fly-mode wish).
 * Both hands OPEN + pushed FORWARD (out to reach) → thrust ramps, you glide forward along the hands.
 * Both hands FIST + pulled BACK to the hips → reverse. Neutral → thrust decays, you coast to a stop.
 * A PUMP not a toggle: push-open, pull-fist, push again = strokes that build speed (like breaststroke).
 * Reuses handinput (open/fist) + getHand joints + the dolly. The FEEL is entirely in the two pure fns
 * classifyThrust / stepThrust — node-testable: `node hand-thrust.js`.
 */
(function (root) {
  'use strict';

  var DEF = { reachFwd: 0.32, backZ: -0.02, hipDown: 0.35, rampUp: 2.2, decay: 3.0, maxSpeed: 4, revSpeed: 2.2, damp: 0.92,
              chargeRate: 0.7, chargeMax: 2.5, chargeDecay: 0.8, headBlend: 0.5 };  // charge = incremental accel; headBlend = head vs hands aim
  // tap-a-profile presets — far friendlier in VR than dragging sliders
  var PRESETS = {
    gentle:   { e: '🐢', label: 'Gentle',   maxSpeed: 2, revSpeed: 1.4, rampUp: 1.5, chargeRate: 0.4, chargeMax: 1.2, damp: 0.90, headBlend: 0.6, levelFlight: true },
    cruise:   { e: '🏊', label: 'Cruise',   maxSpeed: 4, revSpeed: 2.2, rampUp: 2.2, chargeRate: 0.7, chargeMax: 2.5, damp: 0.92, headBlend: 0.5, levelFlight: false },
    fast:     { e: '🚀', label: 'Fast',     maxSpeed: 6, revSpeed: 3.0, rampUp: 3.0, chargeRate: 1.0, chargeMax: 3.5, damp: 0.94, headBlend: 0.45, levelFlight: false },
    superman: { e: '🦸', label: 'Superman', maxSpeed: 8, revSpeed: 3.5, rampUp: 3.5, chargeRate: 1.3, chargeMax: 4.5, damp: 0.95, headBlend: 0.4, levelFlight: false },
  };

  // hands = [{gesture:'open'|'fist'|..., forward:m in front of head (+fwd), down:m below head}, {...}]
  // → 'fwd' (both open + both reached forward) | 'rev' (both fist + both pulled back/low) | 'idle'
  function classifyThrust(hands, cfg) {
    cfg = cfg || DEF; if (!hands || hands.length < 2 || !hands[0] || !hands[1]) return { mode: 'idle', reach: 0 };
    var L = hands[0], R = hands[1];
    var bothOpen = L.gesture === 'open' && R.gesture === 'open';
    var bothFwd = (L.forward || 0) >= cfg.reachFwd && (R.forward || 0) >= cfg.reachFwd;
    if (bothOpen && bothFwd) return { mode: 'fwd', reach: Math.min(L.forward, R.forward) };
    var bothFist = L.gesture === 'fist' && R.gesture === 'fist';
    var bothBack = ((L.forward || 0) <= cfg.backZ || (L.down || 0) >= cfg.hipDown) && ((R.forward || 0) <= cfg.backZ || (R.down || 0) >= cfg.hipDown);
    if (bothFist && bothBack) return { mode: 'rev', reach: 1 };
    return { mode: 'idle', reach: 0 };
  }

  // advance the signed velocity. INCREMENTAL: a `charge` grows while gesturing (longer + deeper reach →
  // more), boosting both accel and the top-speed cap, so sustained/repeated strokes keep building speed
  // (Superman). Released → thrust + charge decay, you glide to a stop. state={thrust,vel,charge}.
  function stepThrust(state, mode, dt, cfg, reach) {
    cfg = cfg || DEF; state = state || { thrust: 0, vel: 0, charge: 0 }; if (state.charge == null) state.charge = 0;
    dt = Math.max(0, Math.min(0.1, dt || 0)); reach = (reach == null) ? 0.5 : Math.max(0, Math.min(1, reach));
    if (mode === 'fwd' || mode === 'rev') {
      state.thrust = Math.min(1, state.thrust + cfg.rampUp * dt);
      state.charge = Math.min(cfg.chargeMax, state.charge + cfg.chargeRate * dt * (0.5 + reach));   // deeper/longer = more
      var accel = state.thrust * (mode === 'fwd' ? cfg.maxSpeed : cfg.revSpeed) * (1 + state.charge) * dt;
      state.vel += (mode === 'fwd' ? accel : -accel);
    } else {
      state.thrust = Math.max(0, state.thrust - cfg.decay * dt);
      state.charge = Math.max(0, state.charge - cfg.chargeDecay * dt);
    }
    state.vel *= Math.pow(cfg.damp, dt * 60);                       // frame-rate-independent glide/damping
    if (Math.abs(state.vel) < 0.001) state.vel = 0;
    var cap = cfg.maxSpeed * (1 + state.charge), rcap = cfg.revSpeed * (1 + state.charge);  // top speed grows with charge
    state.vel = Math.max(-rcap, Math.min(cap, state.vel));
    return state;
  }

  if (typeof document === 'undefined') {
    var API0 = { classifyThrust: classifyThrust, stepThrust: stepThrust, DEF: DEF, PRESETS: PRESETS };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(classifyThrust([{ gesture: 'open', forward: 0.4 }, { gesture: 'open', forward: 0.5 }]).mode, 'fwd');
      assert.strictEqual(classifyThrust([{ gesture: 'open', forward: 0.1 }, { gesture: 'open', forward: 0.5 }]).mode, 'idle'); // one hand not reached
      assert.strictEqual(classifyThrust([{ gesture: 'fist', forward: -0.1, down: 0.5 }, { gesture: 'fist', forward: -0.1, down: 0.5 }]).mode, 'rev');
      assert.strictEqual(classifyThrust([{ gesture: 'fist', forward: 0.4 }, { gesture: 'open', forward: 0.4 }]).mode, 'idle'); // mixed
      assert.strictEqual(classifyThrust(null).mode, 'idle');
      // INCREMENTAL: a sustained stroke keeps accelerating (charge grows accel + cap)
      var s = { thrust: 0, vel: 0, charge: 0 }, i;
      for (i = 0; i < 15; i++) stepThrust(s, 'fwd', 1 / 30, DEF, 1);
      var vShort = s.vel;
      for (i = 0; i < 90; i++) stepThrust(s, 'fwd', 1 / 30, DEF, 1);
      assert.ok(s.vel > vShort, 'sustained stroke keeps accelerating (incremental)');
      assert.ok(s.charge > 0, 'charge builds with reach + time');
      assert.ok(s.vel <= DEF.maxSpeed * (1 + s.charge) + 0.01, 'capped by charged max speed');
      var v0 = s.vel; for (i = 0; i < 150; i++) stepThrust(s, 'idle', 1 / 30);
      assert.ok(s.vel < v0 && s.charge < DEF.chargeMax, 'idle glides down + charge decays');
      var r = { thrust: 0, vel: 0, charge: 0 }; for (i = 0; i < 30; i++) stepThrust(r, 'rev', 1 / 30, DEF, 1);
      assert.ok(r.vel < 0, 'reverse builds negative speed');
      // presets escalate speed gentle < cruise < fast < superman
      assert.ok(PRESETS.gentle.maxSpeed < PRESETS.cruise.maxSpeed && PRESETS.cruise.maxSpeed < PRESETS.superman.maxSpeed, 'presets escalate');
      assert.strictEqual(PRESETS.gentle.levelFlight, true); assert.strictEqual(PRESETS.superman.levelFlight, false);
      console.log('hand-thrust self-test: 12/12 OK');
    }
    return;
  }

  // ── LT2 driver (headset-tuned): read hands → move the dolly along the hand-average forward ──
  function mount(THREE, opts) {
    opts = opts || {}; THREE = THREE || root.THREE;
    var renderer = opts.renderer, dolly = opts.dolly, hi = opts.handinput || null, camGet = opts.camera || function () { return null; };
    var cfg = Object.assign({}, DEF, opts.cfg || {}), levelFlight = opts.levelFlight === true;   // default free-fly (Superman: any direction)
    if (!THREE || !renderer || !dolly) return null;
    // live-tunable, persisted settings
    try { var saved = JSON.parse(localStorage.getItem('hand-thrust-cfg') || 'null'); if (saved) { cfg = Object.assign(cfg, saved); if (typeof saved.levelFlight === 'boolean') levelFlight = saved.levelFlight; } } catch (e) {}
    function persist() { try { localStorage.setItem('hand-thrust-cfg', JSON.stringify(Object.assign({}, cfg, { levelFlight: levelFlight, enabled: enabled }))); } catch (e) {} }
    function setCfg(p) { if (!p) return; if ('levelFlight' in p) levelFlight = !!p.levelFlight; if ('enabled' in p) enabled = !!p.enabled; Object.keys(p).forEach(function (k) { if (k in cfg && typeof p[k] === 'number') cfg[k] = p[k]; }); persist(); }
    function getCfg() { return Object.assign({}, cfg, { levelFlight: levelFlight, enabled: enabled }); }
    function applyPreset(name) { var p = PRESETS[name]; if (!p) return; setCfg(p); if (ui && ui.refresh) ui.refresh(); }
    // track gesture per hand from handinput events
    var gest = ['open', 'open'];
    if (hi && hi.on) { hi.on('grabstart', function (e) { if (e.hand === 0 || e.hand === 1) gest[e.hand] = 'fist'; }); hi.on('grabend', function (e) { if (e.hand === 0 || e.hand === 1) gest[e.hand] = 'open'; }); }
    var state = { thrust: 0, vel: 0, charge: 0 }, _h = new THREE.Vector3(), _hd = new THREE.Vector3(), _fwd = new THREE.Vector3(), _aim = new THREE.Vector3(), _dir = new THREE.Vector3(), enabled = opts.enabled !== false;
    function handInfo(i, head, headFwd) {
      var hand = renderer.xr.getHand && renderer.xr.getHand(i); if (!hand || !hand.joints) return null;
      var w = hand.joints['wrist']; if (!w || !w.getWorldPosition) return null; w.getWorldPosition(_h);
      var rel = _h.clone().sub(head);
      return { gesture: gest[i], forward: rel.dot(headFwd), down: -rel.y, rel: rel };   // rel = hand aim (arms point where you fly)
    }
    function update(dt) {
      if (!enabled || !(renderer.xr && renderer.xr.isPresenting)) { state.vel = 0; return; }
      var cam = camGet(); if (!cam) return;
      cam.getWorldPosition(_hd); cam.getWorldDirection(_fwd);
      var flatFwd = _fwd.clone(); flatFwd.y = 0; if (flatFwd.lengthSq() < 1e-4) flatFwd.set(0, 0, -1); flatFwd.normalize();
      var l = handInfo(0, _hd, flatFwd), r = handInfo(1, _hd, flatFwd); if (!l || !r) { state.vel *= 0.9; return; }
      var c = classifyThrust([l, r], cfg);
      var reachN = Math.max(0, Math.min(1, (c.reach - cfg.reachFwd) / 0.4));   // how far beyond engage → more charge
      stepThrust(state, c.mode, dt, cfg, reachN);
      // SUPERMAN direction: blend where the HEAD looks with where the HANDS aim (arms extended). Free-fly (3D) unless level.
      _aim.copy(l.rel).add(r.rel).multiplyScalar(0.5);
      var head3 = levelFlight ? flatFwd : _fwd;
      _dir.copy(head3).multiplyScalar(cfg.headBlend).addScaledVector(_aim.normalize(), 1 - cfg.headBlend);
      if (levelFlight) _dir.y = 0;
      if (_dir.lengthSq() < 1e-5) _dir.copy(head3); _dir.normalize();
      if (state.vel) dolly.position.addScaledVector(_dir, state.vel * dt);
    }
    // ── settings panel (flatscreen + VR via dom-overlay) — tune the swim live ──
    var ui = null;
    function mountUI() {
      if (ui) return ui;
      var css = document.createElement('style');
      css.textContent = ['#ht-set{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:49;display:none;width:min(92vw,300px);',
        'background:rgba(8,18,26,.97);-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);border:1px solid rgba(111,216,255,.45);border-radius:13px;',
        'padding:13px;font-family:system-ui,sans-serif;color:#eaf3ff;box-shadow:0 16px 46px rgba(0,0,0,.6);}',
        '#ht-set.on{display:block;} #ht-set h4{margin:0 0 9px;font-size:13px;color:#9fe6ff;letter-spacing:1px;display:flex;justify-content:space-between;}',
        '#ht-set .r{margin:8px 0;font-size:12px;color:#bcd6ee;} #ht-set .v{float:right;color:#9fe6ff;} #ht-set input[type=range]{width:100%;accent-color:#6fd8ff;}',
        '#ht-set label.t{display:flex;align-items:center;gap:7px;cursor:pointer;margin:7px 0;} #ht-set .x{cursor:pointer;color:#8fa4c4;}'].join('');
      document.head.appendChild(css);
      var p = document.createElement('div'); p.id = 'ht-set'; p.className = 'scape-ui';
      function row(key, label, min, max, step) { return '<div class="r">' + label + ' <span class="v" id="ht-' + key + 'v"></span><input type="range" id="ht-' + key + '" min="' + min + '" max="' + max + '" step="' + step + '"></div>'; }
      p.innerHTML = '<h4>🐬 SWIM SETTINGS <span class="x">✕</span></h4>' +
        '<div class="r" style="display:flex;gap:5px;flex-wrap:wrap">' + Object.keys(PRESETS).map(function (k) { return '<button class="pz" data-pz="' + k + '" style="flex:1 0 44%;cursor:pointer;border:1px solid rgba(111,216,255,.4);background:rgba(111,216,255,.1);color:#cfe9ff;border-radius:8px;padding:8px 4px;font-size:12px">' + PRESETS[k].e + ' ' + PRESETS[k].label + '</button>'; }).join('') + '</div>' +
        '<label class="t"><input type="checkbox" id="ht-en"> enabled</label>' +
        row('maxSpeed', '🚀 max speed', 1, 8, 0.5) + row('revSpeed', '⏪ reverse speed', 0.5, 5, 0.5) +
        row('rampUp', '📈 thrust ramp', 0.5, 5, 0.1) + row('reachFwd', '✋ reach to engage', 0.15, 0.5, 0.01) +
        row('chargeRate', '⚡ accel build (hold to go faster)', 0, 2, 0.1) + row('chargeMax', '⚡ max charge', 0.5, 5, 0.5) +
        row('headBlend', '🧭 steer: hands ↔ head', 0, 1, 0.05) + row('damp', '🌊 glide (damping)', 0.85, 0.99, 0.01) +
        '<label class="t"><input type="checkbox" id="ht-lvl"> level flight (off = free-fly / Superman)</label>';
      document.body.appendChild(p);
      function bindRange(key) { var el = p.querySelector('#ht-' + key), vl = p.querySelector('#ht-' + key + 'v'); el.value = cfg[key]; vl.textContent = (+cfg[key]).toFixed(2); el.addEventListener('input', function () { var o = {}; o[key] = +el.value; setCfg(o); vl.textContent = (+el.value).toFixed(2); }); }
      ['maxSpeed', 'revSpeed', 'rampUp', 'reachFwd', 'chargeRate', 'chargeMax', 'headBlend', 'damp'].forEach(bindRange);
      var en = p.querySelector('#ht-en'); en.checked = enabled; en.addEventListener('change', function () { setCfg({ enabled: en.checked }); });
      var lv = p.querySelector('#ht-lvl'); lv.checked = levelFlight; lv.addEventListener('change', function () { setCfg({ levelFlight: lv.checked }); });
      function refresh() { ['maxSpeed', 'revSpeed', 'rampUp', 'reachFwd', 'chargeRate', 'chargeMax', 'headBlend', 'damp'].forEach(function (key) { var el = p.querySelector('#ht-' + key), vl = p.querySelector('#ht-' + key + 'v'); if (el) { el.value = cfg[key]; vl.textContent = (+cfg[key]).toFixed(2); } }); en.checked = enabled; lv.checked = levelFlight; }
      Array.prototype.forEach.call(p.querySelectorAll('.pz'), function (bz) { bz.addEventListener('click', function () { setCfg(PRESETS[bz.getAttribute('data-pz')]); refresh(); }); });
      p.querySelector('.x').addEventListener('click', function () { p.classList.remove('on'); });
      ui = { el: p, open: function () { p.classList.add('on'); }, close: function () { p.classList.remove('on'); }, toggle: function () { p.classList.toggle('on'); }, refresh: refresh };
      return ui;
    }
    function openUI() { mountUI().open(); }
    return { update: update, setEnabled: function (b) { enabled = !!b; persist(); }, setCfg: setCfg, getCfg: getCfg, applyPreset: applyPreset, PRESETS: PRESETS, mountUI: mountUI, openUI: openUI, toggleUI: function () { mountUI().toggle(); }, state: state, classifyThrust: classifyThrust, stepThrust: stepThrust };
  }

  var API = { mount: mount, classifyThrust: classifyThrust, stepThrust: stepThrust, DEF: DEF };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.HandThrust = API;
})(typeof window !== 'undefined' ? window : globalThis);
