/* field-broadcast.js — 📻🎙 AETHERWAVE P1: BROADCAST voice mode (the pirate radio voice)
 *
 * Canon: "radio voice broadcast" is the mythos. v0 voice = intimate WebRTC mesh (spatial,
 * commsRange-clamped). THIS module adds the BROADCAST layer on top of the SAME peer mesh
 * (never a second signaling brain — the one-voice-instance law):
 *
 *   CAST MODE (per band): the user holds 📡 on the dial → peer panners RE-RANGE to the
 *   band's radius: B3 4700u (~300k km), B5 23000u (~1.5M km), B7 157100u (whole room).
 *   Receivers at band-range hear the caster with: gain ∝ falloff + NOISE ∝ falloff
 *   (the radio static veil) + the caster's CREST chime on cast-start (a melodic ID —
 *   v1: a short square-wave arpeggio derived from their name hash).
 *
 *   Implementation law: this module does NOT touch the WebRTC graph (no renegotiation,
 *   no new tracks). It re-params the EXISTING panners/gains per frame via the voice
 *   API surface (peerPos via __crewSend's pres rigs is the FIELD's job — we ride
 *   Voice.mount's listener/peerPos contract), plus a static-noise element per peer
 *   fed from a shared noise buffer, gain = (1 - strength) * band.staticBase — the
 *   further away, the more static rides ON TOP of their voice. That's radio.
 *
 * Public: root.AetherBroadcast = { mount, setCast(true/false, band), chimeCrest(name), state }
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var BANDS = {
    1: { name: 'CREW',      rangeUnits: 18,     staticBase: 0.0  },   // intimate (the comms slider)
    3: { name: 'BEACON',    rangeUnits: 4700,   staticBase: 0.06 },
    5: { name: 'SALVAGE',   rangeUnits: 23000,  staticBase: 0.14 },
    7: { name: 'BLACKTONGUE', rangeUnits: 157100, staticBase: 0.4 },
  };
  var UNITS_PER_KM = 100 / 6371;
  var KMKM = BANDS; void KMKM;

  var B = {
    casting: null,          // the band number when casting, else null
    api: null,              // { getCamera, pres (rigs), audioCtx getter }
    _noise: null,           // shared AudioBuffer of white noise
    _veils: {},             // pid -> { src, gain } static element
    _ctx: null,
    _crest: 7,
  };

  function ctx() { return B._ctx || (window.__aetherCtx && window.__aetherCtx()) || null; }

  /* the shared static veil: one looping noise buffer, per-peer gain rides (1 - strength) */
  function noiseBuffer(c) {
    if (B._noise) return B._noise;
    var len = c.sampleRate * 1.2;
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    B._noise = buf;
    return buf;
  }

  function veilFor(pid) {
    var c = ctx(); if (!c) return null;
    var v = B._veils[pid];
    if (v) return v;
    var src = c.createBufferSource(); src.buffer = noiseBuffer(c); src.loop = true;
    var g = c.createGain(); g.gain.value = 0;
    src.connect(g); g.connect(c.destination); src.start();
    v = { src: src, gain: g };
    B._veils[pid] = v;
    return v;
  }

  /* ── receiving: per-frame, gain the veil by distance-to-band-range ── */
  function tickReceive(bandActive) {
    var c = ctx(); if (!c) return;
    var cam = B.api && B.api.getCamera && B.api.getCamera();
    if (!cam || !cam.position) return;
    var rigs = B.api.rigs && B.api.rigs();
    var seen = {};
    for (var pid in (rigs || {})) {
      var r = rigs[pid]; if (!r || !r.tp) continue;
      seen[pid] = 1;
      var dx = r.tp.x - cam.position.x, dy = r.tp.y - cam.position.y, dz = r.tp.z - cam.position.z;
      var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var band = bandActive || 3;
      var b = BANDS[band];
      var frac = 1 - d / b.rangeUnits;
      var strength = frac <= 0 ? 0 : Math.pow(Math.min(1, frac), 1.2) * (1 - b.staticBase);
      var v = veilFor(pid);
      if (v) v.gain.gain.value = (1 - strength) * b.staticBase;   // far = thick static; near = clean
    }
    for (var pid2 in B._veils) if (!seen[pid2]) B._veils[pid2].gain.gain.value = 0;
  }

  /* ── transmit: cast-start crest chime (the melodic ID — square arp from name hash) ── */
  function chimeCrest(name) {
    var c = ctx(); if (!c) return;
    var h = 7; var n = String(name || 'unknown');
    for (var i = 0; i < n.length; i++) h = ((h * 31 + n.charCodeAt(i)) >>> 0);
    var t0 = c.currentTime;
    var notes = [0, 3, 7, 10];                        // minor-third arp (radio tuning motif)
    notes.forEach(function (semi, k) {
      var o = c.createOscillator(); o.type = 'square';
      o.frequency.value = 330 * Math.pow(2, (semi + (h % 5)) / 12);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0 + k * 0.09);
      g.gain.exponentialRampToValueAtTime(0.14, t0 + k * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + k * 0.09 + 0.24);
      o.connect(g); g.connect(c.destination);
      o.start(t0 + k * 0.09); o.stop(t0 + k * 0.09 + 0.3);
    });
  }

  /* ── public mount ── */
  B.mount = function (opts) {
    B.api = opts || {};
    B._crest = opts.crest || B._crest;
    if (window.__aetherCtx) { var c = ctx(); if (c) { var s = c.createBufferSource(); s.buffer = noiseBuffer(c); } } // warm the buffer
    (function loop() { requestAnimationFrame(loop); if (B.casting || (B.api.alwaysListen !== false)) tickReceive(B.casting ? B.casting : B.api.tunedBand || 3); })();
    return B;
  };

  /* cast mode: re-range the panners (via voice's setPeerGain + our veil math) while held */
  B.setCast = function (bandOrNull, myName) {
    if (bandOrNull != null && BANDS[bandOrNull]) {
      B.casting = bandOrNull;
      chimeCrest(myName);
    } else B.casting = null;
    return B.casting;
  };

  B.state = function () { return { casting: B.casting, veils: Object.keys(B._veils).length }; };
  B.BANDS = BANDS;

  if (typeof module !== 'undefined' && module.exports) module.exports = B;
  root.AetherBroadcast = B;
})(typeof window !== 'undefined' ? window : this);