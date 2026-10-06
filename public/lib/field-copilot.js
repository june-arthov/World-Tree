/* field-copilot.js — 🤖 THE CO-PILOT SPEAKS (canon: Merlin may embody the ship)
 *
 * The helmet's co-pilot mote is Merlin's seed form in the field. This module gives the
 * mote a VOICE and a presence: when the traveler holds the dial's cast (or asks the
 * copilot a question through the council chat), the mote SPEAKS — a short wavecast on
 * the tuned band, signed 'merlin', with its own crest — and the mote PULSES while
 * speaking (the speaking-is-light law).
 *
 * v1 surface (deterministic, honest):
 *   Copilot.speak(text, band)  → wavecast via FieldSignal + mote pulse 6s
 *   Copilot.bind(moteEl)       → bind a presence mote (yours or a peer's)
 *   Copilot.say()              → the idle lore line (what the elder taught)
 * The council chat route (field-council) already posts to /api/brain — v2 wires its
 * replies INTO the mote (the same socket, no new plumbing).
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var LORE = [
    'the Quiet is not empty — it is listening',
    'xila was here before the lanes had names; her carrier is still faintly out there',
    'bury what you love; the wave remembers where you left it',
    'the blacktongue band lies beautifully — verify every crest',
    'there is no forward. steer by the core, and the spin carries you true',
  ];

  var Cp = { mote: null, _pulseT: 0, NAME: 'merlin', CREST: null };

  function hashOf(s) { var h = 7; s = String(s || ''); for (var i = 0; i < s.length; i++) h = ((h * 31 + s.charCodeAt(i)) >>> 0); return h; }
  Cp.CREST = 'cm' + hashOf('merlin-of-the-tree').toString(36).slice(0, 6);

  /* the pulse: the mote brightens + scales while speaking (speaking-is-light) */
  Cp.bind = function (moteMesh) { Cp.mote = moteMesh; return Cp; };
  function pulse() {
    if (!Cp.mote || !Cp.mote.material) return;
    var t0 = Date.now();
    Cp._pulseT = t0;
    (function breathe() {
      var dt = (Date.now() - t0) / 6000;
      if (dt > 1 || !Cp.mote) { if (Cp.mote && Cp.mote.scale) Cp.mote.scale.setScalar(1); return; }
      var s = 1 + 0.7 * Math.sin(dt * Math.PI);
      try { if (Cp.mote.scale) Cp.mote.scale.setScalar(s); } catch (e) {}
      requestAnimationFrame(breathe);
    })();
  }

  /* speak: a wavecast on the band + the pulse (the same channel every soul uses) */
  Cp.speak = function (text, band) {
    band = band || 3;
    pulse();
    if (root.FieldSignal) {
      root.FieldSignal.handle({ type: 'wavecast', band: band, name: '🤖 ' + Cp.NAME, text: String(text || '').slice(0, 200), crest: Cp.CREST, pos: (root.__dfCam && root.__dfCam.position) ? [+root.__dfCam.position.x, +root.__dfCam.position.y, +root.__dfCam.position.z] : [0, 0, 0], ts: Date.now() });
      if (root.__crewSend) { try { var cam = root.__dfCam; root.__crewSend({ type: 'wavecast', band: band, text: String(text || '').slice(0, 200), crest: Cp.CREST, pos: cam && cam.position ? [+cam.position.x.toFixed(2), +cam.position.y.toFixed(2), +cam.position.z.toFixed(2)] : [0, 0, 0] }); } catch (e) {} }
    }
    return text;
  };

  /* the idle lore (v1: the local breath — no LLM call, honest, deterministic rotation) */
  Cp.say = function () { return LORE[Math.floor(Math.random() * LORE.length)]; };

  root.Copilot = Cp;
  if (typeof module !== 'undefined' && module.exports) module.exports = Cp;
})(typeof window !== 'undefined' ? window : this);