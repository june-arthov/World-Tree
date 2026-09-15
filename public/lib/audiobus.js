/* audiobus.js — THE ONE audio tree (plan 63 E1). The audit found ~20 separate AudioContexts and a
 * single lonely mute flag; this is the cure, same move as net.js for MP: one shared AudioContext,
 * named bus GainNodes (voice/council/music/sfx/ambient/media -> master -> destination), one master
 * analyser tap for every audio-reactive visual, one persisted mixer state (wt_mixer).
 *
 * Producers connect to a bus instead of ctx.destination:
 *   var ctx  = (window.Audiobus && Audiobus.ctx()) || new AudioContext();       // share the tree
 *   node.connect((window.Audiobus && Audiobus.bus('sfx')) || ctx.destination);  // null-guarded
 * Web Speech TTS cannot route into WebAudio (browser law) — COUNCIL producers must ask
 * Audiobus.speakable('council') before speak() instead of relying on a gain node.
 *
 * API: ctx() bus(name) setLevel(name,0..1) getLevel(name) mute(name,on) isMuted(name)
 *      speakable(name) tap() resume() state() BUSES
 * Pure helpers clamp01/mergeState are node-testable: `node audiobus.js`.
 */
(function (root) {
  'use strict';

  var BUSES = ['voice', 'council', 'music', 'sfx', 'ambient', 'media'];
  var LS_KEY = 'wt_mixer';

  function clamp01(v) { v = +v; if (!(v >= 0)) return 0; return v > 1 ? 1 : v; }
  // merge a stored mixer state onto defaults — unknown buses dropped, values clamped, mutes boolean
  function mergeState(saved) {
    var s = { master: { level: 1, muted: false } };
    BUSES.forEach(function (b) { s[b] = { level: 1, muted: false }; });
    if (saved && typeof saved === 'object') {
      Object.keys(s).forEach(function (k) {
        var v = saved[k];
        if (v && typeof v === 'object') {
          if (v.level != null && isFinite(v.level)) s[k].level = clamp01(v.level);
          s[k].muted = !!v.muted;
        }
      });
    }
    return s;
  }

  var API = { BUSES: BUSES.slice(), clamp01: clamp01, mergeState: mergeState };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(clamp01(0.5), 0.5);
      assert.strictEqual(clamp01(-2), 0);
      assert.strictEqual(clamp01(9), 1);
      assert.strictEqual(clamp01('x'), 0);
      var m = mergeState({ music: { level: 0.3, muted: true }, junk: { level: 9 }, master: { level: 2 } });
      assert.strictEqual(m.music.level, 0.3);
      assert.strictEqual(m.music.muted, true);
      assert.strictEqual(m.master.level, 1);          // clamped
      assert.strictEqual(m.voice.level, 1);           // default
      assert.strictEqual(m.junk, undefined);          // unknown bus dropped
      assert.deepStrictEqual(mergeState(null).sfx, { level: 1, muted: false });
      assert.strictEqual(BUSES.length, 6);
      console.log('audiobus self-test: 10/10 OK');
    }
    return;
  }

  var ctx = null, master = null, buses = {}, analyser = null, state = null, dryG = null, wetG = null, conv = null;

  function loadState() {
    if (state) return state;
    var saved = null; try { saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) {}
    state = mergeState(saved);
    return state;
  }
  function persist() { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {} }

  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    loadState();
    master = ctx.createGain();
    master.gain.value = state.master.muted ? 0 : state.master.level;
    // master reverb rail (plan 63 E4/E5): master -> dry -> out, master -> convolver -> wet -> out.
    // Zones/scape acoustics call setReverb(impulseBuffer, wetLevel); wet=0 = the rail is inaudible.
    dryG = ctx.createGain(); dryG.gain.value = 1;
    wetG = ctx.createGain(); wetG.gain.value = 0;
    conv = ctx.createConvolver();
    master.connect(dryG); dryG.connect(ctx.destination);
    master.connect(conv); conv.connect(wetG); wetG.connect(ctx.destination);
    BUSES.forEach(function (b) {
      var g = ctx.createGain();
      g.gain.value = state[b].muted ? 0 : state[b].level;
      g.connect(master);
      buses[b] = g;
    });
    // resume on first user gesture (autoplay law) — the Ear icon is the friendly unlock
    var unlock = function () { if (ctx && ctx.state === 'suspended') ctx.resume(); };
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, unlock, { once: true, passive: true }); });
    return ctx;
  }

  function gainFor(name) { return name === 'master' ? master : buses[name]; }
  function apply(name) {
    var g = gainFor(name); if (!g) return;
    var s = state[name]; if (!s) return;
    try { g.gain.setTargetAtTime(s.muted ? 0 : s.level, ctx.currentTime, 0.03); } catch (e) { g.gain.value = s.muted ? 0 : s.level; }
  }

  API.ctx = function () { return ensure(); };
  API.bus = function (name) { if (!ensure()) return null; return buses[name] || master; };
  API.setLevel = function (name, v) { loadState(); if (!state[name]) return; state[name].level = clamp01(v); if (ctx) apply(name); persist(); };
  API.getLevel = function (name) { loadState(); return state[name] ? state[name].level : 1; };
  API.mute = function (name, on) { loadState(); if (!state[name]) return; state[name].muted = on == null ? !state[name].muted : !!on; if (ctx) apply(name); persist(); return state[name].muted; };
  API.isMuted = function (name) { loadState(); return !!(state[name] && state[name].muted); };
  // for producers WebAudio can't gate (Web Speech TTS): silent if the bus OR master is muted/zeroed
  API.speakable = function (name) { loadState(); var b = state[name] || { level: 1, muted: false }, m = state.master;
    return !b.muted && b.level > 0 && !m.muted && m.level > 0; };
  API.tap = function () { if (!ensure()) return null; if (!analyser) { analyser = ctx.createAnalyser(); analyser.fftSize = 256; master.connect(analyser); } return analyser; };
  // room acoustics (zones/scapes): pass a generated impulse buffer + wet level; (null, _) fades dry
  API.setReverb = function (buffer, wet) {
    if (!ensure()) return;
    if (buffer) { try { conv.buffer = buffer; } catch (e) { return; } }
    var target = buffer ? clamp01(wet == null ? 0.25 : wet) : 0;
    try { wetG.gain.setTargetAtTime(target, ctx.currentTime, 0.4); } catch (e) { wetG.gain.value = target; }
  };
  API.reverbWet = function () { return wetG ? wetG.gain.value : 0; };
  // recording tap (plan 63 E12): the master mix as a MediaStream for MediaRecorder — cached,
  // pre-reverb-rail (records what the buses carry; the room acoustic colors it via the rail's input)
  var recDst = null;
  API.recordTap = function () { if (!ensure()) return null; if (!recDst) { recDst = ctx.createMediaStreamDestination(); master.connect(recDst); } return recDst.stream; };
  API.resume = function () { if (ensure() && ctx.state === 'suspended') ctx.resume(); };
  API.state = function () { loadState(); return JSON.parse(JSON.stringify(state)); };

  root.Audiobus = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
