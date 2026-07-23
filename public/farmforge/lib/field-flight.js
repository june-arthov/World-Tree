/* field-flight.js — fly-about controls for the Dreamfield: a VR button, gamepad AUTO-DETECT, and
 * on-screen thrust buttons — all pushing in the CAMERA'S LOOK DIRECTION, scale-adaptively (crawl near
 * a body, warp in the void). Self-contained, glassy (inherits the FUI skin). THREE injected.
 *
 * SHIP-FEEL MOMENTUM (bd lsl, T2 space-game, 2026-07-22 — Kimi/Dr XR's #1 feel item): thrust now
 * accelerates a persistent velocity instead of teleporting the camera — the ship has MASS. Two modes,
 * Elite-style, on the pad's toggle:
 *   🛟 FLIGHT ASSIST (default) — releasing thrust brakes you smoothly to rest (~1s), speed capped.
 *   🌀 NEWTONIAN — you COAST: velocity persists in the void (real orbital flight), tap retro to brake.
 *
 *   FieldFlight.mount(THREE, {
 *     getCamera:()=>cam,
 *     thrust:(vec3)=>{},          // apply a WORLD-space delta (page moves its camera/target by it)
 *     altOf:()=>number,           // distance above the surface (for scale-adaptive speed)
 *     renderer,                   // (optional) enables the 🥽 VR button via XRMode
 *     keys:true                   // (optional) also bind WASD/QE/Shift
 *   })  -> { state, setAssist, dispose }
 */
(function (root) {
  'use strict';

  // pure physics step (node-testable): one integration tick of the ship's speed along the thrust
  // axis. speed' = (speed + acc·dt if thrusting) · e^(−damp·dt), then eased toward cap if above it.
  function stepSpeed(speed, thrusting, acc, damp, cap, dt) {
    var s = (speed + (thrusting ? acc * dt : 0)) * Math.exp(-damp * dt);
    // the cap is HARD while burning (the drive simply can't push past it) and EASED while coasting
    // (a dropped boost bleeds off smoothly instead of slamming the brakes)
    if (s > cap) s = thrusting ? cap : s * Math.pow(cap / s, Math.min(1, dt * 3));
    return s;
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.FieldFlight = { mount: function () { return { dispose: function () {} }; }, _stepSpeed: stepSpeed };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldFlight;
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var getCam = opts.getCamera || function () { return opts.camera; };
    var thrust = opts.thrust || function () {};
    var altOf = opts.altOf || function () { var c = getCam(); return c ? c.position.length() : 100; };
    if (!THREE) return { dispose: function () {} };

    var held = { fwd: 0, back: 0, left: 0, right: 0, up: 0, down: 0, boost: false };
    var keys = {};

    // ── on-screen thrust pad (touch + click), bottom-right, glassy ──
    var pad = document.createElement('div'); pad.id = 'ff-pad'; pad.className = 'scape-ui hudl-panel';
    pad.style.cssText = 'position:fixed;right:14px;bottom:64px;z-index:41;display:grid;grid-template-columns:repeat(3,40px);grid-template-rows:repeat(2,40px);gap:5px;user-select:none;touch-action:none';
    // row1: strafe-left / forward / up ; row2: back / down / strafe-right
    var cells = [ {k:'left',t:'◀'}, {k:'fwd',t:'▲'}, {k:'up',t:'⤒'},
                  {k:'back',t:'▼'}, {k:'down',t:'⤓'}, {k:'right',t:'▶'} ];
    cells.forEach(function (c) {
      var b = document.createElement('div'); b.textContent = c.t; b.setAttribute('data-k', c.k);
      b.style.cssText = 'width:40px;height:40px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(103,232,255,.35);border-radius:10px;background:linear-gradient(180deg,rgba(103,232,255,.12),rgba(6,16,26,.55));color:#cfefff;font-size:15px;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)';
      var on = function (e) { e.preventDefault(); held[c.k] = 1; b.style.borderColor = '#67e8ff'; b.style.boxShadow = '0 0 12px rgba(103,232,255,.5)'; };
      var off = function () { held[c.k] = 0; b.style.borderColor = 'rgba(103,232,255,.35)'; b.style.boxShadow = 'none'; };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
      pad.appendChild(b);
    });
    // ── flight-assist toggle (Elite FA ON/OFF) — a wide strip under the thrust grid ──
    var assist = true;
    var ast = document.createElement('div'); ast.id = 'ff-assist'; ast.className = 'hudl-panel';
    ast.style.cssText = 'grid-column:1 / span 3;height:22px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(103,232,255,.35);border-radius:8px;background:rgba(6,16,26,.55);color:#9fe6ff;font:9px ui-monospace,monospace;letter-spacing:.8px;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)';
    function paintAssist() {
      ast.textContent = assist ? '🛟 FLIGHT ASSIST' : '🌀 NEWTONIAN COAST';
      ast.style.color = assist ? '#9fe6ff' : '#ffd77e';
      ast.style.borderColor = assist ? 'rgba(103,232,255,.35)' : 'rgba(255,215,126,.55)';
    }
    ast.onclick = function () { assist = !assist; paintAssist(); };
    paintAssist(); pad.appendChild(ast);
    document.body.appendChild(pad);

    // named handlers so dispose() can remove them (no listener leak on re-mount)
    var onKeyDn = function (e) { keys[e.key.toLowerCase()] = 1; };
    var onKeyUp = function (e) { keys[e.key.toLowerCase()] = 0; };
    var onGpOn = function (e) { gpConnected = true; showGP((e.gamepad && e.gamepad.id) || 'controller'); };
    var onGpOff = function () { gpConnected = false; if (gpIndicator) gpIndicator.style.display = 'none'; };

    // ── keyboard (optional) ──
    if (opts.keys !== false) { window.addEventListener('keydown', onKeyDn); window.addEventListener('keyup', onKeyUp); }

    // ── gamepad auto-detect ──
    var gpIndicator = null, gpConnected = false;
    window.addEventListener('gamepadconnected', onGpOn);
    window.addEventListener('gamepaddisconnected', onGpOff);
    function showGP(id) {
      if (!gpIndicator) { gpIndicator = document.createElement('div'); gpIndicator.id = 'ff-gp'; gpIndicator.className = 'scape-ui hudl-panel';
        gpIndicator.style.cssText = 'position:fixed;right:14px;bottom:150px;z-index:41;font:10px ui-monospace,monospace;color:#67e8ff;background:rgba(6,16,26,.6);border:1px solid rgba(103,232,255,.35);border-radius:8px;padding:5px 9px;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)';
        document.body.appendChild(gpIndicator); }
      gpIndicator.textContent = '🎮 ' + String(id).slice(0, 22); gpIndicator.style.display = '';
    }
    function pollGamepad(mv) {
      var pads; try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return; }
      for (var i = 0; i < pads.length; i++) { var gp = pads[i]; if (!gp) continue;
        if (!gpConnected) { gpConnected = true; showGP(gp.id || 'controller'); }
        var ax = gp.axes || []; var dz = function (v) { return Math.abs(v) > 0.15 ? v : 0; };
        if (ax.length >= 2) { mv.x += dz(ax[0]); mv.z += dz(ax[1]); }          // left stick: strafe + fwd/back
        if (ax.length >= 4) { mv.y += -dz(ax[3]); }                            // right stick Y: up/down
        // triggers (buttons 6/7) → forward/back thrust too
        if (gp.buttons) { if (gp.buttons[7] && gp.buttons[7].value > 0.1) mv.z -= gp.buttons[7].value; if (gp.buttons[6] && gp.buttons[6].value > 0.1) mv.z += gp.buttons[6].value; if (gp.buttons[10] && gp.buttons[10].pressed) mv._boost = 1; }
        break;   // first connected pad
      }
    }

    // ── VR button (optional) ──
    var xrHost = null;
    if (opts.renderer && window.XRMode) {
      try {
        var xrm = XRMode.mount({ renderer: opts.renderer, scene: opts.scene, camera: getCam, toast: function (m) { try { var el = document.getElementById('stats'); if (el) el.innerHTML = '<b>🥽 ' + m + '</b>'; } catch (e) {} } });
        var host = document.createElement('div'); host.id = 'ff-xr'; host.className = 'scape-ui hudl-panel'; xrHost = host;
        host.style.cssText = 'position:fixed;right:14px;bottom:212px;z-index:41;display:flex;gap:6px';
        document.body.appendChild(host);
        if (xrm.buttons) xrm.buttons(host);
        if (window.SpectralHands && window.__dfDolly) window.__ffHands = SpectralHands.mount(THREE, { renderer: opts.renderer, parent: window.__dfDolly });
      } catch (e) {}
    }

    // ── per-frame: gather inputs → accelerate a PERSISTENT velocity (the ship has mass) → thrust() ──
    var raf = 0, _lt = (root.performance && performance.now) ? performance.now() : Date.now();
    var _f = new THREE.Vector3(), _r = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _out = new THREE.Vector3();
    var vel = new THREE.Vector3();     // world-space, units/second — survives between frames
    function frame() {
      raf = requestAnimationFrame(frame);
      var cam = getCam(); if (!cam) return;
      if (opts.renderer && opts.renderer.xr && opts.renderer.xr.isPresenting) return;   // in VR the loop handles thumbstick flight
      var now = (root.performance && performance.now) ? performance.now() : Date.now();
      var dt = Math.min(0.05, (now - _lt) / 1000); _lt = now;
      var mv = { x: 0, y: 0, z: 0, _boost: 0 };
      // buttons
      mv.z += (held.back - held.fwd);          // fwd = -z
      mv.x += (held.right - held.left);
      mv.y += (held.up - held.down);
      // keys
      if (keys['w']) mv.z -= 1; if (keys['s']) mv.z += 1; if (keys['a']) mv.x -= 1; if (keys['d']) mv.x += 1;
      if (keys['q'] || keys[' ']) mv.y += 1; if (keys['e'] || keys['c']) mv.y -= 1;
      var boost = keys['shift'] || mv._boost;
      // gamepad
      pollGamepad(mv); if (mv._boost) boost = 1;
      // camera basis + thrust direction
      cam.getWorldDirection(_f); _f.normalize();
      _r.crossVectors(_f, _up).normalize();
      _out.set(0, 0, 0)
        .addScaledVector(_f, -mv.z)     // forward (screen ▲) = -z
        .addScaledVector(_r, mv.x)
        .addScaledVector(_up, mv.y);
      var thrusting = _out.lengthSq() > 0;
      // scale-adaptive envelope: crawl near a body, warp in the void (same curve as before, now as a cap)
      var alt = Math.max(0.05, altOf());
      var cap = Math.min(2600, Math.max(3, alt * 1.1)) * (boost ? 3 : 1);
      var acc = cap * 2.4;                                             // ~0.6 s from rest to cap
      if (thrusting) vel.addScaledVector(_out.normalize(), acc * dt);
      // damping: light while burning; assist brakes you to rest when idle; Newtonian coasts (bd lsl)
      var damp = thrusting ? 0.4 : (assist ? 3.2 : 0.02);
      vel.multiplyScalar(Math.exp(-damp * dt));
      var sp = vel.length();
      if (sp > cap) { vel.multiplyScalar(thrusting ? cap / sp : Math.pow(cap / sp, Math.min(1, dt * 3))); sp = vel.length(); }   // hard cap under burn, eased when coasting
      st.speed = sp; st.thrusting = thrusting;
      if (sp < 0.02 && !thrusting) { vel.set(0, 0, 0); return; }
      _out.copy(vel).multiplyScalar(dt);
      try { thrust(_out); } catch (e) {}
    }
    var st = { speed: 0, thrusting: false };
    raf = requestAnimationFrame(frame);
    // pick up an already-connected pad
    try { var g0 = navigator.getGamepads && navigator.getGamepads(); if (g0) for (var i = 0; i < g0.length; i++) if (g0[i]) { showGP(g0[i].id); break; } } catch (e) {}

    var api = {
      state: function () { return { speed: +st.speed.toFixed(2), assist: assist, thrusting: st.thrusting }; },
      setAssist: function (on) { assist = !!on; paintAssist(); },
      dispose: function () { try {
        cancelAnimationFrame(raf); pad.remove(); if (gpIndicator) gpIndicator.remove(); if (xrHost) xrHost.remove();
        window.removeEventListener('keydown', onKeyDn); window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('gamepadconnected', onGpOn); window.removeEventListener('gamepaddisconnected', onGpOff);
      } catch (e) {} }
    };
    root.__fieldFlight = api; return api;
  }

  root.FieldFlight = { mount: mount, _stepSpeed: stepSpeed };
  if (typeof module !== 'undefined' && module.exports) { module.exports = root.FieldFlight; return; }

  // self-boot on the Dreamfield (the inline scene script runs BEFORE this tag, so it can't call us —
  // instead we wait for the handles it exposes: window.__dfCam / __dfFly / __ren / __dfScene).
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    function autoboot(n) {
      if (window.__fieldFlight) return;
      if (window.__dfCam && window.__dfFly && window.__ren && window.THREE) {
        mount(window.THREE, {
          getCamera: function () { return window.__dfCam; },
          thrust: function (v) { window.__dfFly(v); },
          altOf: function () { return Math.max(0.05, window.__dfCam.position.length() - 100); },   // R=100
          renderer: window.__ren, scene: window.__dfScene, keys: true
        });
        return;
      }
      if (n < 60) setTimeout(function () { autoboot(n + 1); }, 300);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(function () { autoboot(0); }, 500); });
    else setTimeout(function () { autoboot(0); }, 500);
  }
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/field-flight.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  assert.ok(module.exports.mount(null, {}).dispose, 'headless stub');
  var step = module.exports._stepSpeed;
  // burn from rest accelerates
  var s = 0; for (var i = 0; i < 30; i++) s = step(s, true, 24, 0.4, 10, 1 / 60);
  assert.ok(s > 5, 'burn accelerates from rest (got ' + s.toFixed(2) + ')');
  // assist brakes to near-rest in ~1s of idle
  var a = s; for (i = 0; i < 60; i++) a = step(a, false, 24, 3.2, 10, 1 / 60);
  assert.ok(a < s * 0.1, 'assist brakes on idle (got ' + a.toFixed(2) + ')');
  // newtonian coast barely decays over the same second (vs the CAP — a burn can end slightly over it,
  // and the cap-easing pulls that excess off even while coasting)
  var n = s; for (i = 0; i < 60; i++) n = step(n, false, 24, 0.02, 10, 1 / 60);
  assert.ok(n > Math.min(s, 10) * 0.95, 'newtonian coasts (got ' + n.toFixed(2) + ' of ' + s.toFixed(2) + ')');
  // cap holds under sustained burn
  var c = 0; for (i = 0; i < 600; i++) c = step(c, true, 24, 0.4, 10, 1 / 60);
  assert.ok(c <= 10.5, 'speed cap holds (got ' + c.toFixed(2) + ')');
  console.log('field-flight self-test: 6/6 OK');
}
