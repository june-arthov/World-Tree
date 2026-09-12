/* percy-hearing.js — Percy's HEARING (Percy perception upgrade #2, rnd/PERCY-PERCEPTION-UPGRADES.md).
 *
 * Taps the existing spatial-voice stream — voice.onLevel(id, level) already fires per speaker
 * (0..1, RMS-gated + smoothed, the SAME signal that drives the avatar speak-ring) — to know WHO
 * is speaking, how loud, and for how long. Turn-taking awareness; the substrate for a later
 * "someone addressed Percy" trigger and (consent-gated) STT.
 *
 *   track(state, peerId, level, now) -> state   (pure: fold one onLevel into the rolling map)
 *   active(state, now)                -> [id]    (pure: who is speaking right now)
 *   hear(state, now)                  -> string  (pure: the one-line honest read)
 *   Hearing.mount(voice, opts)        -> { state(), active(), hear(), dispose() }
 *
 * NOTE: voice.onLevel is a SINGLE-slot callback (last-write-wins, no unsubscribe) — mounting
 * Percy's hearing REPLACES the previous onLevel consumer. Pass the prior handler as opts.restore
 * so dispose() can hand the slot back. `track` is pure + node-testable:
 * `node public/dreamfield1/percy-hearing.js`.
 */
(function (root) {
  'use strict';

  var THRESHOLD = 0.05;   // voice.level 0..1 (already gated/smoothed) — above this = speaking
  var ACTIVE_MS = 1500;   // "speaking" persists this long after the last loud frame

  var _now = function () { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); };

  function track(state, peerId, level, now) {
    state = state || { map: {}, lastSpeaker: null };
    now = now || _now();
    var map = state.map;
    var e = map[peerId] || (map[peerId] = { id: peerId, level: 0, last: 0, lastLoud: -Infinity, speaking: false, turnStart: 0, turns: 0, totalMs: 0 });
    e.level = +level || 0;
    e.last = now;
    var speaking = e.level >= THRESHOLD;
    if (speaking) e.lastLoud = now;
    if (speaking && !e.speaking) { e.turns += 1; e.turnStart = now; state.lastSpeaker = peerId; }
    if (!speaking && e.speaking) e.totalMs += (now - (e.turnStart || now));
    e.speaking = speaking;
    return state;
  }

  function active(state, now) {
    now = now || _now();
    return Object.keys(state.map).filter(function (k) {
      return (now - state.map[k].lastLoud) < ACTIVE_MS;
    });
  }

  function hear(state, now) {
    var a = active(state, now);
    if (!a.length) return '👂 quiet';
    return a.length === 1 ? ('👂 ' + a[0] + ' is speaking') : ('👂 ' + a.length + ' speaking: ' + a.join(', '));
  }

  function mount(voice, opts) {
    if (!voice || typeof voice.onLevel !== 'function') return null;
    opts = opts || {};
    var state = { map: {}, lastSpeaker: null };
    try { voice.onLevel(function (id, level) { track(state, id, level); }); } catch (e) {}
    return {
      state: function () { return state; },
      active: function () { return active(state); },
      hear: function () { return hear(state); },
      dispose: function () {
        try { voice.onLevel(opts.restore || function () {}); } catch (e) {}
      }
    };
  }

  var API = { track: track, active: active, hear: hear, mount: mount, THRESHOLD: THRESHOLD, ACTIVE_MS: ACTIVE_MS };

  if (typeof document === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var st = track(null, 'xibu', 0.5, 1000);
    assert.strictEqual(st.map.xibu.turns, 1, 'a loud frame starts a turn');
    assert.strictEqual(st.lastSpeaker, 'xibu', 'last speaker recorded');
    assert.deepStrictEqual(active(st, 1000), ['xibu'], 'active now');
    assert.deepStrictEqual(active(st, 2000), ['xibu'], 'still active inside the window, no new frame');
    assert.deepStrictEqual(active(st, 3000), [], 'past the window');
    track(st, 'xibu', 0.0, 2600);
    assert.strictEqual(st.map.xibu.totalMs, 1600, 'turn length measured (1000→2600)');
    var st2 = track(null, 'kimi', 0.3, 2000);
    assert.strictEqual(hear(st2, 2000), '👂 kimi is speaking', 'hear names the speaker');
    assert.strictEqual(hear({ map: {} }, 1000), '👂 quiet', 'honest quiet, never fabricated');
    console.log('🟢 percy-hearing PASS — turn-taking from the voice.onLevel stream');
  }

  root.PercyHearing = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
