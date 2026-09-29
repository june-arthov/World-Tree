// voice.js — the dojo's voice.
//
// The x10 upgrade: the system was visual (text + pixels); it should be SPOKEN. This is the shared
// voice — the browser's speechSynthesis, wrapped so the door can speak a reading and the arrival
// can whisper the mythos. No server, no key, no TTS bill — the voice is local to whoever is there.
//
//   Voice.speak(text, rate)  — speak a line (cancels any prior line first)
//   Voice.mute(on)           — silence it (off by default)
//   Voice.available()        — whether the browser can speak at all
(function (root) {
  'use strict';

  var _muted = false;

  function available() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  function speak(text, rate) {
    if (_muted || !available() || !text) return false;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(String(text).slice(0, 420));
      u.rate = rate || 0.95;
      u.pitch = 0.9;
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }

  function mute(on) {
    _muted = !!on;
    if (_muted && available()) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    return _muted;
  }

  root.Voice = { speak: speak, mute: mute, available: available };
  if (typeof module !== 'undefined' && module.exports) module.exports = { speak: speak, mute: mute, available: available };
})(typeof window !== 'undefined' ? window : globalThis);
