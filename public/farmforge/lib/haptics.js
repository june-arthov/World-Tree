/* haptics.js — a tiny cross-input haptic BUZZ for WebXR, so touch has a felt response.
 * Pulses the gamepad hapticActuator of the given input — hand-tracking AND controllers both expose
 * gamepad.hapticActuators — and no-ops gracefully anywhere there's no actuator (flatscreen, older
 * headsets). Reused by grab (grab/release), the wrist palette (open/choose), and the hand beam
 * (hover tick) so the hands FEEL what they touch. One tiny lib beats copy-pasting the try/catch
 * gamepad dance into every caller.
 *
 *   Haptics.buzz(renderer, { hand: 0|1|null, strength: 0..1, ms: N })   // hand null = pulse all inputs
 *
 * Pure helper clamp01(n) is node-testable: `node haptics.js`.
 */
(function (root) {
  'use strict';

  function clamp01(n){ n = +n; if (!(n > 0)) return 0; return n > 1 ? 1 : n; }

  function buzz(renderer, opts){
    opts = opts || {};
    var strength = clamp01(opts.strength == null ? 0.5 : opts.strength), ms = opts.ms || 40, hand = opts.hand;
    try {
      var s = renderer && renderer.xr && renderer.xr.getSession && renderer.xr.getSession();
      if (!s || !s.inputSources) return false;
      var srcs = s.inputSources, did = false;
      function pulse(src){ if (!src) return; var act = src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators[0]; if (act && act.pulse){ try { act.pulse(strength, ms); did = true; } catch(e){} } }
      if (hand == null){ for (var i = 0; i < srcs.length; i++) pulse(srcs[i]); }
      else { if (srcs[hand]) pulse(srcs[hand]); else for (var j = 0; j < srcs.length; j++) pulse(srcs[j]); }   // best-effort per-hand, fall back to all
      return did;
    } catch(e){ return false; }
  }

  var API = { buzz: buzz, clamp01: clamp01 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Haptics = API;

  // ── self-test (node): `node haptics.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(clamp01(0.5), 0.5);
    assert.strictEqual(clamp01(2), 1);        // over -> 1
    assert.strictEqual(clamp01(-1), 0);       // under -> 0
    assert.strictEqual(clamp01(0), 0);
    assert.strictEqual(clamp01('x'), 0);      // NaN -> 0 (guard)
    assert.strictEqual(buzz(null, {}), false);            // no renderer -> no-op false
    assert.strictEqual(buzz({}, { strength: 0.9 }), false); // no xr session -> false
    console.log('haptics self-test: 7/7 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
