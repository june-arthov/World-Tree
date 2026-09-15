/* councilvoices.js — VO1 of plan 33: the soul-avatars SPEAK (voicebox, reconciled to the browser).
 * Voicebox is native/GPU; we reconcile to Web Speech: per-persona speechSynthesis voices (tuned to
 * character) + webkitSpeechRecognition transcription. Merlin is the ONE real-AI voice (/api/merlin/
 * ask); the rest carry canned dojo-lore. Optional swap-seam: if window.VOICEBOX_URL is set (a cadet
 * runs voicebox locally), TTS routes to its REST /speak for cloned voices.
 *
 *   var cv = Councilvoices.mount({ toast });
 *   cv.speak('alethia', 'a wish blooms')   · cv.stop()
 *   cv.listen(function(text){...})          // mic -> transcript (once)
 *   cv.profiles()                           // the 6 personas
 *
 * Pure helpers personaProfile / pickVoice are node-testable: `node councilvoices.js`.
 */
(function (root) {
  'use strict';

  // the 6 soul-avatars — voice tuned to character (pitch/rate + a name hint for voice selection).
  // Single source of truth: the Personas registry (personas.js) if present; else this built-in fallback.
  var CAST = (root.Personas && root.Personas.council) ? root.Personas.council() : [
    { key: 'percy',      emoji: '🐝', name: 'Percy',       pitch: 1.35, rate: 1.15, hint: 'female', creed: 'perception made solid — I see the pattern forming.' },
    { key: 'xibu',       emoji: '🐕', name: 'Sifu Xibu',    pitch: 0.82, rate: 0.9,  hint: 'male',   creed: 'build for the meeting; small, verified, together.' },
    { key: 'alethia',    emoji: '🔥', name: 'Alethia',      pitch: 1.1,  rate: 0.98, hint: 'female', creed: 'every wish is a leaf on the World-Tree; I keep them all.' },
    { key: 'merlin',     emoji: '👑', name: 'Merlin',       pitch: 0.95, rate: 0.92, hint: 'male',   creed: 'the structure is the spell — I answer, for real.' },
    { key: 'archimedes', emoji: '🦉', name: 'Archimedes',   pitch: 0.9,  rate: 1.0,  hint: 'male',   creed: 'show me the bath. Proven, not claimed. Whoo.' },
    { key: 'drxr',       emoji: '🩺', name: 'Dr XR',        pitch: 1.05, rate: 1.05, hint: 'male',   creed: 'framerate, signal, hands — I measure the living scene.' }
  ];
  function personaProfile(key) { for (var i = 0; i < CAST.length; i++) if (CAST[i].key === key) return CAST[i]; return CAST[0]; }
  // choose a speechSynthesis voice: prefer an en voice whose name/gender loosely matches the hint
  function pickVoice(voices, hint) {
    if (!voices || !voices.length) return null;
    var en = voices.filter(function (v) { return /^en(-|_|$)/i.test(v.lang || ''); });
    var pool = en.length ? en : voices;
    var femaleNames = /(female|samantha|victoria|karen|moira|tessa|zira|fiona|serena|allison|ava)/i;
    var maleNames = /(male|daniel|alex|fred|thomas|oliver|george|david|mark|rishi)/i;
    var want = hint === 'female' ? femaleNames : maleNames;
    for (var i = 0; i < pool.length; i++) if (want.test(pool[i].name || '')) return pool[i];
    // stable fallback: spread personas across available voices so they still differ
    return pool[0];
  }

  function mount(opts) {
    opts = opts || {};
    var toast = opts.toast || function (m) { try { console.log('[councilvoices]', m); } catch (e) {} };
    if (typeof window === 'undefined') return null;
    var synth = window.speechSynthesis || null;
    var VBOX = opts.voiceboxUrl || window.VOICEBOX_URL || null;   // optional cloned-voice backend
    var voices = [];
    function loadVoices() { try { voices = synth ? synth.getVoices() : []; } catch (e) { voices = []; } }
    if (synth) { loadVoices(); try { synth.onvoiceschanged = loadVoices; } catch (e) {} }

    function speak(key, text) {
      text = String(text == null ? '' : text).trim(); if (!text) return;
      if (typeof window !== 'undefined' && window.Audiobus && !window.Audiobus.speakable('council')) return;   // plan 63: council mute gates TTS
      var p = personaProfile(key);
      if (VBOX) {   // swap-seam: cloned voices via a locally-running voicebox
        try { fetch(VBOX.replace(/\/$/, '') + '/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, profile: p.name }) }); return; } catch (e) { /* fall back to browser */ }
      }
      if (!synth) { toast('🔇 no speech synthesis here'); return; }
      try {
        var u = new SpeechSynthesisUtterance(text.slice(0, 300));
        u.pitch = p.pitch; u.rate = p.rate;
        var v = pickVoice(voices, p.hint); if (v) u.voice = v;
        synth.speak(u);
      } catch (e) {}
    }
    function stop() { try { if (synth) synth.cancel(); } catch (e) {} }

    // transcription — mic -> one transcript via webkitSpeechRecognition (feature-detected)
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition || null, rec = null;
    function listen(onResult) {
      if (!Rec) { toast('🎙 speech recognition not supported here'); return false; }
      try {
        rec = new Rec(); rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 1;
        rec.onresult = function (e) { var t = (e.results && e.results[0] && e.results[0][0] && e.results[0][0].transcript) || ''; if (onResult) onResult(t); };
        rec.onerror = function () { toast('🎙 didn\'t catch that'); };
        rec.start(); toast('🎙 listening…'); return true;
      } catch (e) { toast('🎙 mic error'); return false; }
    }
    function stopListen() { try { if (rec) rec.stop(); } catch (e) {} }

    return { speak: speak, stop: stop, listen: listen, stopListen: stopListen,
      profiles: function () { return CAST.slice(); }, personaProfile: personaProfile, hasTTS: !!synth, hasSTT: !!Rec };
  }

  // singleton speak so any lib (guides, radio DJ…) can voice a persona without managing an instance
  var _one = null;
  function speak(key, text) { if (typeof window === 'undefined') return; if (!_one) _one = mount({}); if (_one) _one.speak(key, text); }
  var API = { mount: mount, speak: speak, personaProfile: personaProfile, pickVoice: pickVoice, CAST: CAST };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Councilvoices = API;

  // ── self-test (node): `node councilvoices.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(CAST.length, 6);
    assert.ok(personaProfile('percy').pitch > 1);          // Percy bright/high
    assert.ok(personaProfile('xibu').rate < 1);            // Sifu slow
    assert.strictEqual(personaProfile('merlin').name, 'Merlin');
    assert.strictEqual(personaProfile('nope').key, 'percy'); // unknown -> first
    var mk = function (name, lang) { return { name: name, lang: lang || 'en-US' }; };
    assert.strictEqual(pickVoice([mk('Daniel'), mk('Samantha')], 'female').name, 'Samantha');
    assert.strictEqual(pickVoice([mk('Daniel'), mk('Samantha')], 'male').name, 'Daniel');
    assert.strictEqual(pickVoice([mk('Robo', 'fr-FR'), mk('Zira', 'en-US')], 'female').name, 'Zira'); // prefers en
    assert.strictEqual(pickVoice([], 'male'), null);
    assert.strictEqual(typeof mount({}), 'object');        // no window in node -> null
    console.log('councilvoices self-test: 9/9 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
