/* input.js — the Unified Input Action-Map (plan/rnd UNIFIED-INPUT, I1). One vocabulary of ACTIONS across
 * VR-controllers · VR-hands · gamepad · desktop mouse+kbd · mobile touch. Features listen to ACTIONS, never
 * raw buttons — so switching modality "just works", and legend + peer-visibility fall out. Self-recognition
 * via real standards (WebXR inputSource.profiles/.hand/.targetRayMode, Gamepad API, PointerEvents, matchMedia).
 * Pure detectModality()/bindingsFor() are node-testable. Browser mount() tracks the live modality + exposes it.
 *   var IN = Input.mount({ renderer: renderer });  IN.mode();  IN.onMode(fn);  IN.bindingsFor('vr-ctrl');  IN.setMode('touch')
 */
(function (root) {
  'use strict';
  var MODES = ['vr-hand', 'vr-ctrl', 'pad', 'touch', 'mouse'];
  var GLYPH = { 'vr-hand': '🖐', 'vr-ctrl': '🎮', pad: '🕹', touch: '📱', mouse: '🖱' };
  // canonical action -> the native binding, per modality (the map; the legend reads this)
  var BINDINGS = {
    SELECT:    { 'vr-ctrl': 'trigger', 'vr-hand': 'pinch', pad: 'A / R-trigger', mouse: 'left-click', touch: 'tap' },
    GRAB:      { 'vr-ctrl': 'grip', 'vr-hand': 'fist', pad: 'L/R-trigger', mouse: 'hold on object', touch: 'touch-hold' },
    MOVE:      { 'vr-ctrl': 'L-stick', 'vr-hand': 'lean/push', pad: 'L-stick', mouse: 'WASD', touch: 'L virtual-stick' },
    TURN:      { 'vr-ctrl': 'R-stick', 'vr-hand': 'wrist-twist', pad: 'R-stick', mouse: 'drag / Q,E', touch: 'drag' },
    PRIMARY:   { 'vr-ctrl': 'A', 'vr-hand': 'palm-tap', pad: 'A / ✕', mouse: 'E / Space', touch: 'Ⓐ' },
    SECONDARY: { 'vr-ctrl': 'B', 'vr-hand': 'two-finger', pad: 'B / ○', mouse: 'Q', touch: 'Ⓑ' },
    MENU:      { 'vr-ctrl': 'menu', 'vr-hand': 'palm-up', pad: 'Start', mouse: 'Esc / Tab', touch: '☰' },
  };
  var ACTIONS = Object.keys(BINDINGS);
  function bindingsFor(mode) { var o = {}; ACTIONS.forEach(function (a) { o[a] = (BINDINGS[a] && BINDINGS[a][mode]) || '—'; }); return o; }

  // pure self-recognition: given a normalized environment snapshot, pick the active modality.
  // env = { xrPresenting, xrHands (bool), xrControllers (bool), gamepadConnected, lastPointer ('touch'|'mouse'|'pen') }
  function detectModality(env) {
    env = env || {};
    if (env.xrPresenting) { if (env.xrHands) return 'vr-hand'; if (env.xrControllers) return 'vr-ctrl'; return 'vr-ctrl'; }
    if (env.gamepadConnected) return 'pad';
    if (env.lastPointer === 'touch') return 'touch';
    return 'mouse';
  }

  function mount(opts) {
    opts = opts || {};
    if (typeof window === 'undefined') return null;
    var renderer = opts.renderer || null;
    var env = { xrPresenting: false, xrHands: false, xrControllers: false, gamepadConnected: false,
      lastPointer: (matchMedia && matchMedia('(pointer:coarse)').matches) ? 'touch' : 'mouse' };
    var mode = detectModality(env), manual = null, listeners = [];
    function recompute() { var m = manual || detectModality(env); if (m !== mode) { mode = m; listeners.forEach(function (fn) { try { fn(mode); } catch (e) {} }); } }
    // pointer / touch
    window.addEventListener('pointerdown', function (e) { if (e.pointerType) { env.lastPointer = e.pointerType === 'pen' ? 'mouse' : e.pointerType; recompute(); } }, { passive: true });
    window.addEventListener('gamepadconnected', function () { env.gamepadConnected = true; recompute(); });
    window.addEventListener('gamepaddisconnected', function () { env.gamepadConnected = (navigator.getGamepads ? Array.prototype.some.call(navigator.getGamepads(), Boolean) : false); recompute(); });
    // per-frame poll (XR session + gamepad liveness) — call from the scape loop
    function poll() {
      if (renderer && renderer.xr) {
        var pres = !!renderer.xr.isPresenting; env.xrPresenting = pres;
        if (pres) { var s = renderer.xr.getSession && renderer.xr.getSession(); var srcs = (s && s.inputSources) || [];
          env.xrHands = false; env.xrControllers = false;
          for (var i = 0; i < srcs.length; i++) { if (srcs[i] && srcs[i].hand) env.xrHands = true; else if (srcs[i] && (srcs[i].gamepad || srcs[i].targetRayMode === 'tracked-pointer')) env.xrControllers = true; } }
      }
      if (navigator.getGamepads) { env.gamepadConnected = Array.prototype.some.call(navigator.getGamepads(), Boolean); }
      recompute();
    }
    return { mode: function () { return mode; }, glyph: function () { return GLYPH[mode] || '?'; },
      onMode: function (fn) { listeners.push(fn); return fn; }, setMode: function (m) { manual = (m === 'auto' ? null : (MODES.indexOf(m) >= 0 ? m : manual)); recompute(); },
      isManual: function () { return !!manual; }, bindingsFor: bindingsFor, poll: poll, MODES: MODES };
  }

  var API = { mount: mount, detectModality: detectModality, bindingsFor: bindingsFor, MODES: MODES, GLYPH: GLYPH, BINDINGS: BINDINGS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Input = API;

  // ── self-test (node): `node input.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var a = require('assert');
    a.strictEqual(detectModality({ xrPresenting: true, xrHands: true }), 'vr-hand');
    a.strictEqual(detectModality({ xrPresenting: true, xrControllers: true }), 'vr-ctrl');
    a.strictEqual(detectModality({ xrPresenting: true }), 'vr-ctrl', 'xr default = controllers');
    a.strictEqual(detectModality({ gamepadConnected: true }), 'pad');
    a.strictEqual(detectModality({ lastPointer: 'touch' }), 'touch');
    a.strictEqual(detectModality({}), 'mouse', 'default = mouse');
    a.strictEqual(detectModality({ xrPresenting: true, gamepadConnected: true }), 'vr-ctrl', 'XR wins over pad');
    var b = bindingsFor('vr-ctrl'); a.strictEqual(b.SELECT, 'trigger'); a.strictEqual(b.GRAB, 'grip'); a.strictEqual(b.PRIMARY, 'A');
    a.strictEqual(bindingsFor('touch').MOVE, 'L virtual-stick');
    a.strictEqual(bindingsFor('mouse').SELECT, 'left-click');
    a.strictEqual(mount(), null, 'no window -> null (server-safe)');
    console.log('input self-test: 11/11 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
