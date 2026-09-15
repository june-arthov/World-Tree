/* field-audio.js — the space soundscape (Tier-1 space-game upgrade, bd j50, rnd/SPACE-GAME-UPGRADES.md).
 * The team's unanimous "half the feel" item (Kimi/Hermes/Dr XR all cited Elite's audio): the field is
 * silent; a ship should HUM. Four layers, all through the house Audiobus tree when present:
 *
 *   1. ENGINE BED ('ambient' bus) — a low triangle drone + lowpassed noise whose gain/brightness ride
 *      the smoothed camera speed: near-silent cabin tone at rest, a swelling reactor as you fly.
 *   2. THRUSTER ('sfx') — acceleration transients: a bandpass noise swell that fires when speed RISES,
 *      so burns are audible as events distinct from cruise.
 *   3. UI BLIPS ('sfx') — a soft two-tone tick on .scape-ui presses (throttled), Elite-cockpit style.
 *   4. RADIO VOICE — exposes window.__voiceFX (ctx → {input,output}): bandpass 400–3200 Hz + gentle
 *      waveshaper drive. voice.js inserts it per-peer when a page defines it — comms sound like radio
 *      in the void, full fidelity elsewhere (forge rooms don't define it).
 *
 *   FieldAudio.mount(THREE, { getCamera, idle?, cruise? })  -> { state, setLevel, dispose }
 *
 * Physics honesty: space carries no sound — this is CABIN audio (your own hull + radio), the standard
 * space-game convention. AudioContext is built lazily on first gesture (autoplay policy). No engine
 * mutation; reads camera world-position only. node-safe stub + pure speed→gain self-test.
 */
(function (root) {
  'use strict';

  // pure: smoothed speed -> engine gain 0..1 (idle floor, saturating toward 1 at `cruise` u/s)
  function engineGain(speed, idle, cruise) {
    if (!(speed >= 0)) speed = 0;
    var g = idle + (1 - idle) * (1 - Math.exp(-speed / (cruise || 20)));
    return g > 1 ? 1 : g;
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.FieldAudio = { mount: function () { return { state: function () { return {}; }, setLevel: function () {}, dispose: function () {} }; }, _engineGain: engineGain };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldAudio;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.ok(Math.abs(engineGain(0, 0.05, 20) - 0.05) < 1e-9, 'at rest → idle floor');
      assert.ok(engineGain(20, 0.05, 20) > 0.6, 'cruise speed → strong');
      assert.ok(engineGain(1e6, 0.05, 20) <= 1, 'clamped at 1');
      assert.ok(engineGain(NaN, 0.05, 20) === 0.05, 'NaN speed → idle (no blowup)');
      assert.ok(module.exports.mount(null, {}).dispose, 'headless stub');
      console.log('field-audio self-test: 5/5 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    if (!THREE) return { state: function () { return {}; }, setLevel: function () {}, dispose: function () {} };
    var getCam = opts.getCamera || function () { return opts.camera; };
    var IDLE = (opts.idle != null) ? opts.idle : 0.045, CRUISE = opts.cruise || 22;

    // ── radio-ify hook for voice.js (declared even before the ctx exists — voice builds per-peer) ──
    root.__voiceFX = function (ctx) {
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1200; bp.Q.value = 0.45;   // ~400–3200 Hz voice band
      var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350;
      var ws = ctx.createWaveShaper();                                        // gentle drive → "transmitted" edge
      var curve = new Float32Array(256);
      for (var i = 0; i < 256; i++) { var x = (i / 127.5) - 1; curve[i] = Math.tanh(2.2 * x); }
      ws.curve = curve; ws.oversample = '2x';
      bp.connect(hp); hp.connect(ws);
      return { input: bp, output: ws };
    };

    var ctx = null, master = null, engOsc = null, engGain = null, engNoiseGain = null, engFilt = null, thrGain = null, thrFilt = null;
    function bus(name) { try { if (root.Audiobus && root.Audiobus.bus) return root.Audiobus.bus(name); } catch (e) {} return ctx.destination; }
    function ensure() {
      if (ctx) return true;
      try {
        ctx = (root.Audiobus && root.Audiobus.ctx && root.Audiobus.ctx()) || new (root.AudioContext || root.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0.9;
        // engine bed: triangle drone + lowpassed noise, both through one speed-driven gain
        engOsc = ctx.createOscillator(); engOsc.type = 'triangle'; engOsc.frequency.value = 46;
        var oscG = ctx.createGain(); oscG.gain.value = 0.5;
        var nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0);
        for (var k = 0; k < nd.length; k++) nd[k] = Math.random() * 2 - 1;
        var noise = ctx.createBufferSource(); noise.buffer = nb; noise.loop = true;
        engFilt = ctx.createBiquadFilter(); engFilt.type = 'lowpass'; engFilt.frequency.value = 140; engFilt.Q.value = 0.4;
        engNoiseGain = ctx.createGain(); engNoiseGain.gain.value = 0.35;
        engGain = ctx.createGain(); engGain.gain.value = 0;
        engOsc.connect(oscG); oscG.connect(engGain);
        noise.connect(engFilt); engFilt.connect(engNoiseGain); engNoiseGain.connect(engGain);
        engGain.connect(master);
        // thruster transient path: brighter bandpass noise, gain normally 0
        thrFilt = ctx.createBiquadFilter(); thrFilt.type = 'bandpass'; thrFilt.frequency.value = 900; thrFilt.Q.value = 0.8;
        thrGain = ctx.createGain(); thrGain.gain.value = 0;
        noise.connect(thrFilt); thrFilt.connect(thrGain); thrGain.connect(master);
        master.connect(bus('ambient'));
        engOsc.start(); noise.start();
        return true;
      } catch (e) { ctx = null; return false; }
    }
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, ensure, { once: true, passive: true }); });

    // ── UI blips: soft two-tone tick on scape-ui presses (throttled ≥140 ms) ──
    var lastBlip = 0;
    function blip() {
      if (!ctx) return; var now = (root.performance && performance.now) ? performance.now() : Date.now();
      if (now - lastBlip < 140) return; lastBlip = now;
      try {
        var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
        o.type = 'sine'; o.frequency.setValueAtTime(1320, t); o.frequency.setValueAtTime(880, t + 0.045);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
        o.connect(g); g.connect(bus('sfx')); o.start(t); o.stop(t + 0.13);
      } catch (e) {}
    }
    function onPress(e) { try { if (e.target && e.target.closest && e.target.closest('.scape-ui')) blip(); } catch (x) {} }
    window.addEventListener('pointerdown', onPress, true);

    // ── the speed loop ──
    var _p = new THREE.Vector3(), _last = null, _lt = (root.performance && performance.now) ? performance.now() : 0;
    var smSpeed = 0, prevSm = 0, raf = 0, st = { speed: 0, engine: 0, thruster: 0, running: false };
    function tick() {
      raf = requestAnimationFrame(tick);
      var cam = getCam(); if (!cam) return;
      var now = (root.performance && performance.now) ? performance.now() : _lt + 16;
      var dt = Math.max(0.001, (now - _lt) / 1000); _lt = now;
      cam.getWorldPosition(_p);
      var speed = _last ? _p.distanceTo(_last) / dt : 0;
      (_last || (_last = new THREE.Vector3())).copy(_p);
      smSpeed += (speed - smSpeed) * Math.min(1, dt * 4);
      var g = engineGain(smSpeed, IDLE, CRUISE);
      var accel = (smSpeed - prevSm) / dt; prevSm = smSpeed;
      st.speed = smSpeed; st.engine = g; st.running = !!ctx;
      if (!ctx || !engGain) return;
      try {
        engGain.gain.setTargetAtTime(g * 0.22, ctx.currentTime, 0.12);                       // overall bed level stays subtle
        engFilt.frequency.setTargetAtTime(120 + g * 700, ctx.currentTime, 0.2);              // brightens as you push
        engOsc.frequency.setTargetAtTime(42 + g * 30, ctx.currentTime, 0.25);                // pitch creeps up with speed
        var th = accel > 2 ? Math.min(1, accel / 40) : 0;                                    // burns only on real acceleration
        st.thruster = th;
        thrGain.gain.setTargetAtTime(th * 0.12, ctx.currentTime, th > 0 ? 0.05 : 0.3);       // fast attack, slow release
      } catch (e) {}
    }
    raf = requestAnimationFrame(tick);

    var api = {
      state: function () { return { speed: +st.speed.toFixed(2), engine: +st.engine.toFixed(3), thruster: +st.thruster.toFixed(3), running: st.running, voiceFX: !!root.__voiceFX }; },
      setLevel: function (v) { try { if (master) master.gain.value = Math.max(0, Math.min(1, +v)); } catch (e) {} },
      _ensure: ensure,   // headless verify hook (no gesture in CDP)
      dispose: function () {
        try {
          cancelAnimationFrame(raf); window.removeEventListener('pointerdown', onPress, true);
          if (root.__voiceFX) delete root.__voiceFX;
          if (engOsc) engOsc.stop(); if (ctx && !(root.Audiobus && root.Audiobus.ctx)) ctx.close();   // never close the shared tree
        } catch (e) {}
      }
    };
    root.__fieldAudio = api; return api;
  }

  root.FieldAudio = { mount: mount, _engineGain: engineGain };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldAudio;
})(typeof window !== 'undefined' ? window : this);
