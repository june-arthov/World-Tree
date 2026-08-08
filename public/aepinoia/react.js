/* react.js — audio reactivity for the onion stack. The last alignment rnd/AEPINOIA-ENV-X10.md said was owed.

   env-layers.js has had per-layer `react` since plan 59: a Web-Audio AnalyserNode reads the room or a media
   element and makes opacity and rotation PULSE to the bass. aepinoia carried the `react` field so a
   round-trip would not eat it, but did nothing with it. This turns the field into the behaviour.

   IT WRITES NO AUDIO CODE. Everything already exists in this repo and is reused by URL:
     window.Audiobus.tap()      audiobus.js is "THE ONE audio tree (plan 63 E1)" — an audit found ~20
                                separate AudioContexts and this was the cure. It exposes ONE master
                                analyser tap built, in its own words, "for every audio-reactive visual".
     window.EnvLayers.bassOf()  the exported bass extractor env-layers already uses, so both stacks read
                                the same number from the same spectrum rather than two near-identical ones.
   Creating another AudioContext here would have been the exact thing audiobus.js exists to stop.

   THE SMOOTHING IS env-layers': beat = beat*0.6 + bass*0.4. Matching it means a mix shared between the two
   pulses the same way; a different constant would make the same `react` value look different in each.

   WHAT IT DOES NOT DO: it does not request microphone access. audiobus taps the master output — whatever
   the page is already playing, including a video sky layer. A mic path exists in env-layers (listenMic)
   and is deliberately not duplicated: asking for a microphone should be a decision the user makes once,
   in one place, not something two modules race to request.

   Node self-test: `node public/aepinoia/react.js` */
(function (root) {
  'use strict';

  // How a layer's `react` amount turns a beat into a visible change. Declared in one place so the
  // mapping can be argued with rather than being scattered through the render loop.
  //   opacity  scales UP with the beat, never down past zero and never above the layer's own opacity
  //   rotation nudges forward, so a reactive layer drifts in time rather than jittering in place
  //   scale    breathes a placement, which reads better than moving it
  function beatMix(prev, bass, blend) {
    var b = typeof bass === 'number' && isFinite(bass) ? Math.max(0, Math.min(1, bass)) : 0;
    var p = typeof prev === 'number' && isFinite(prev) ? prev : 0;
    var k = typeof blend === 'number' && isFinite(blend) ? Math.max(0, Math.min(1, blend)) : 0.4;
    return p * (1 - k) + b * k;
  }

  function opacityFor(base, react, beat) {
    var o = typeof base === 'number' && isFinite(base) ? Math.max(0, Math.min(1, base)) : 1;
    var r = typeof react === 'number' && isFinite(react) ? Math.max(0, Math.min(1, react)) : 0;
    var b = typeof beat === 'number' && isFinite(beat) ? Math.max(0, Math.min(1, beat)) : 0;
    if (r <= 0) return o;
    // at react=1 the layer sits at 35% of its opacity in silence and reaches full on a peak, so the
    // pulse is felt without a reactive layer ever vanishing entirely
    var floor = o * (1 - 0.65 * r);
    return Math.max(0, Math.min(1, floor + (o - floor) * b));
  }

  function spinFor(base, react, beat, dt) {
    var s = typeof base === 'number' && isFinite(base) ? base : 0;
    var r = typeof react === 'number' && isFinite(react) ? Math.max(0, Math.min(1, react)) : 0;
    var b = typeof beat === 'number' && isFinite(beat) ? Math.max(0, Math.min(1, beat)) : 0;
    var d = typeof dt === 'number' && isFinite(dt) ? Math.max(0, Math.min(0.25, dt)) : 0;
    return s + r * b * d * 0.9;                     // radians added this frame, bounded by the dt clamp
  }

  var API = { beatMix: beatMix, opacityFor: opacityFor, spinFor: spinFor };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // the smoothing must match env-layers' constant exactly, or a shared mix pulses differently
      assert.ok(Math.abs(beatMix(0, 1) - 0.4) < 1e-12, 'one step toward a full beat is 0.4');
      assert.ok(Math.abs(beatMix(1, 0) - 0.6) < 1e-12, 'and decays by 0.6');
      // it must converge, not oscillate or run away
      var v = 0;
      for (var i = 0; i < 200; i++) v = beatMix(v, 1);
      assert.ok(v > 0.999 && v <= 1, 'sustained full bass converges to 1, never overshoots');
      for (var j = 0; j < 200; j++) v = beatMix(v, 0);
      assert.ok(v < 0.001 && v >= 0, 'silence decays to 0, never negative');
      // hostile inputs cannot poison the running value
      assert.strictEqual(beatMix(NaN, 0.5), 0.2, 'a NaN previous reads 0');
      assert.strictEqual(beatMix(0, NaN), 0, 'a NaN bass reads 0');
      assert.ok(beatMix(0, 99) <= 1, 'out-of-range bass clamps');

      // opacity: react 0 is a pure passthrough — an unreactive layer must be untouched
      for (var o = 0; o <= 1.0001; o += 0.1) {
        assert.ok(Math.abs(opacityFor(o, 0, 0.7) - Math.min(1, o)) < 1e-12,
          'react 0 must not change opacity at all');
      }
      // a reactive layer never vanishes and never exceeds its own opacity
      for (var b2 = 0; b2 <= 1.0001; b2 += 0.05) {
        var got = opacityFor(0.8, 1, b2);
        assert.ok(got > 0, 'a reactive layer never disappears completely');
        assert.ok(got <= 0.8 + 1e-12, 'and never brighter than its own opacity');
      }
      assert.ok(opacityFor(0.8, 1, 1) > opacityFor(0.8, 1, 0), 'a beat brightens it');
      assert.ok(Math.abs(opacityFor(0.8, 1, 1) - 0.8) < 1e-12, 'a full beat reaches exactly its opacity');
      assert.strictEqual(opacityFor(0, 1, 1), 0, 'a hidden layer stays hidden however loud it gets');
      assert.strictEqual(opacityFor(NaN, NaN, NaN), 1, 'garbage in does not produce NaN opacity');

      // spin: bounded by the dt clamp, so a stalled tab cannot jump the rotation
      assert.strictEqual(spinFor(1, 0, 1, 0.016), 1, 'react 0 does not rotate');
      assert.ok(spinFor(0, 1, 1, 10) <= 0.9 * 0.25 + 1e-12, 'a huge dt is clamped, not applied');
      assert.ok(spinFor(0, 1, 1, 0.016) > 0, 'a beat does advance it');
      assert.strictEqual(spinFor(0, 1, 0, 0.016), 0, 'silence does not advance it');
      assert.ok(isFinite(spinFor(NaN, NaN, NaN, NaN)), 'garbage in stays finite');

      console.log('🟢 aepinoia react PASS — smoothing matches env-layers and converges both ways, '
        + 'react 0 is a pure passthrough, a reactive layer never vanishes or overshoots');
      return;
    }
  }

  if (typeof window === 'undefined') return;
  root.AeReact = API;

  var analyser = null, freq = null, beat = 0, on = false, failed = null;

  API.enable = function () {
    if (on) return true;
    // audiobus.js IS the shared audio tree; tap() is its master analyser, made for reactive visuals
    var AB = root.Audiobus;
    if (!AB || !AB.tap) { failed = 'audiobus.js not loaded'; return false; }
    try {
      if (AB.resume) AB.resume();
      analyser = AB.tap();
    } catch (e) { failed = e && e.message ? e.message : 'tap failed'; analyser = null; }
    if (!analyser) { failed = failed || 'no analyser — is anything playing?'; return false; }
    freq = new Uint8Array(analyser.frequencyBinCount);
    on = true; failed = null;
    return true;
  };
  API.disable = function () { on = false; beat = 0; };
  API.enabled = function () { return on; };
  API.why = function () { return failed; };
  API.beat = function () { return beat; };

  // Called once per frame. Uses env-layers' own bassOf so both stacks read the same number.
  API.tick = function () {
    if (!on || !analyser || !freq) { beat = beatMix(beat, 0); return beat; }
    try { analyser.getByteFrequencyData(freq); } catch (e) { return beat; }
    var bass = (root.EnvLayers && root.EnvLayers.bassOf)
      ? root.EnvLayers.bassOf(freq)
      : 0;                                  // no local reimplementation — if it is absent, report 0
    beat = beatMix(beat, bass);
    return beat;
  };
})(typeof window !== 'undefined' ? window : globalThis);
