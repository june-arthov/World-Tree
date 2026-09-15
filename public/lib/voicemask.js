/* voicemask.js — 🎭 voice masks (plan 63 E6): the portal-mask mythos made audible. Inserts a WebAudio
 * chain between your MIC and the outgoing WebRTC track: mic -> [granular pitch shifter + filters]
 * -> MediaStreamDestination; voice.js swaps the outgoing sender track (replaceTrack — no reneg).
 *
 * Pitch shift is the classic dual-delay "jungle" granulator (no AudioWorklet, works in r128-era
 * browsers): two delay lines whose delayTime ramps as a sawtooth (rate = 1-shift), each windowed by
 * a cosine gain 180° out of phase so the splice points are inaudible. shift>1 = up (chipmunk),
 * shift<1 = down (guardian). Fully client-side, sovereign — the mask never leaves your device
 * except as the voice peers were already getting.
 *
 * MASKS: off · guardian (deep, warm low shelf) · percy (chipmunk + sparkle) · echo (ghost feedback).
 * API: Voicemask.MASKS · Voicemask.apply(ctx, stream, mask) -> {stream, dispose()}
 * Pure helpers maskFor/GRAIN are node-testable: `node voicemask.js`.
 */
(function (root) {
  'use strict';

  var GRAIN = 0.10;   // seconds per grain window — the delay ramp period
  var MASKS = {
    off:      { shift: 1.0 },
    guardian: { shift: 0.72, low: { type: 'lowshelf', freq: 300, gain: 6 } },
    percy:    { shift: 1.45, low: { type: 'highshelf', freq: 2500, gain: 4 } },
    echo:     { shift: 0.95, delay: { time: 0.22, fb: 0.35, mix: 0.5 } },
  };
  function maskFor(name) { return MASKS[name] || MASKS.off; }
  function isReal(name) { return !!MASKS[name] && name !== 'off'; }

  var API = { MASKS: Object.keys(MASKS), maskFor: maskFor, isReal: isReal, GRAIN: GRAIN };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(maskFor('guardian').shift, 0.72);
      assert.strictEqual(maskFor('nope').shift, 1.0);       // unknown -> off
      assert.strictEqual(isReal('percy'), true);
      assert.strictEqual(isReal('off'), false);
      assert.strictEqual(isReal('junk'), false);
      assert.ok(maskFor('percy').shift > 1 && maskFor('guardian').shift < 1);
      assert.deepStrictEqual(API.MASKS, ['off', 'guardian', 'percy', 'echo']);
      assert.ok(GRAIN > 0.03 && GRAIN < 0.5);
      console.log('voicemask self-test: 8/8 OK');
    }
    return;
  }

  // one granular pitch-shift voice: delay line with sawtooth-ramped delayTime + cosine window
  function shifterBranch(ctx, input, output, shift, phase) {
    var delay = ctx.createDelay(1);
    var win = ctx.createGain(); win.gain.value = 0;
    input.connect(delay); delay.connect(win); win.connect(output);
    var rate = (1 - shift) * GRAIN;      // how far the delay drifts per grain
    var period = GRAIN, t0 = ctx.currentTime + phase * period;
    // schedule ~30s of ramps at a time, renewed by an interval (cheap; cleared on dispose)
    function schedule(from) {
      for (var i = 0; i < Math.ceil(30 / period); i++) {
        var t = from + i * period;
        var d0 = shift < 1 ? 0.004 : Math.max(0.004, -rate) + 0.004;
        try {
          delay.delayTime.setValueAtTime(d0, t);
          delay.delayTime.linearRampToValueAtTime(Math.max(0.001, d0 + rate), t + period);
          win.gain.setValueAtTime(0, t);
          win.gain.linearRampToValueAtTime(1, t + period * 0.25);
          win.gain.setValueAtTime(1, t + period * 0.75);
          win.gain.linearRampToValueAtTime(0, t + period);
        } catch (e) { /* context closed */ }
      }
      return from + Math.ceil(30 / period) * period;
    }
    var next = schedule(t0);
    var renew = setInterval(function () { next = schedule(next); }, 25000);
    return { dispose: function () { clearInterval(renew); try { delay.disconnect(); win.disconnect(); } catch (e) {} } };
  }

  // build the masked stream: returns {stream, dispose} — dispose BEFORE dropping to free the graph
  function apply(ctx, stream, name) {
    var M = maskFor(name);
    if (!ctx || !stream || !isReal(name)) return null;
    var src = ctx.createMediaStreamSource(stream);
    var out = ctx.createMediaStreamDestination();
    var head = src, disposers = [];
    if (M.low) { var f = ctx.createBiquadFilter(); f.type = M.low.type; f.frequency.value = M.low.freq; f.gain.value = M.low.gain; head.connect(f); head = f; disposers.push(function () { try { f.disconnect(); } catch (e) {} }); }
    var mix = ctx.createGain(); mix.gain.value = 1;
    if (M.shift !== 1) {
      var b1 = shifterBranch(ctx, head, mix, M.shift, 0);
      var b2 = shifterBranch(ctx, head, mix, M.shift, 0.5);
      disposers.push(b1.dispose, b2.dispose);
    } else { head.connect(mix); }
    if (M.delay) {
      var d = ctx.createDelay(1); d.delayTime.value = M.delay.time;
      var fb = ctx.createGain(); fb.gain.value = M.delay.fb;
      var wet = ctx.createGain(); wet.gain.value = M.delay.mix;
      mix.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(out);
      disposers.push(function () { try { d.disconnect(); fb.disconnect(); wet.disconnect(); } catch (e) {} });
    }
    mix.connect(out);
    disposers.push(function () { try { src.disconnect(); mix.disconnect(); } catch (e) {} });
    return { stream: out.stream, dispose: function () { disposers.forEach(function (fn) { fn(); }); } };
  }

  API.apply = apply;
  root.Voicemask = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
