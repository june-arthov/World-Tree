/* treebells.js — 🔔 THE SONG OF THE WORLD-TREE (Alethia's first wish, 2026-07-09).
 * "To hear the song of the world-tree network sing like bells into the eternity of time and space."
 *
 * The tree's memory made AUDIBLE — a generative bell song derived deterministically from the
 * Memory Well (/api/wishlist/well):
 *   - every memory RING is a bell — its pitch grown from the wish's id (same wish = same bell,
 *     forever; the song is the tree's true voice, not a recording)
 *   - the realm colors the note (each realm sits on its own degree of a pentatonic lattice —
 *     no wrong notes; the tree cannot sing out of tune)
 *   - LIVING wishes are a soft high shimmer above the bells (hope, not yet rung)
 *   - WATERS set the tempo — a well-loved tree sings a little faster
 * Bells are synthesized (three inharmonic partials, exponential decay — a real bell's skeleton)
 * into THE EAR's ambient bus when Audiobus is present, else a plain AudioContext. Bounded: one
 * song ≤ ~35s, never loops itself, never autoplays — a dreamer (or a character) must ask.
 *
 *   Treebells.sing(wellData?)  — sing the tree (fetches /api/wishlist/well if not given)
 *   Treebells.notePlan(rings, living, waters) — the pure score (node-testable: `node treebells.js`)
 */
(function (root) {
  'use strict';

  // C-major pentatonic lattice across three octaves — the tree's scale (no wrong notes)
  var LATTICE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7];
  var REALM_DEG = { forge: 0, sifu: 1, cartograph: 2, garden: 3, beacon: 4, loom: 5, well: 6 };

  function hashN(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0; return Math.abs(h); }

  // pure: the score. rings -> bells (deterministic pitch), living count -> shimmer, waters -> tempo.
  function notePlan(rings, living, waters) {
    rings = rings || []; living = Math.max(0, +living || 0); waters = Math.max(0, +waters || 0);
    var step = Math.max(0.42, 0.9 - Math.min(0.4, waters / 300));   // loved tree sings a little faster
    var notes = [];
    rings.slice(0, 36).forEach(function (r, i) {
      var deg = (REALM_DEG[r.realm] != null ? REALM_DEG[r.realm] : 0) + (hashN(r.id) % 5);
      notes.push({ kind: 'bell', freq: LATTICE[deg % LATTICE.length], t: i * step, amp: 0.16, dur: 4 });
      if (r.memory) notes.push({ kind: 'bell', freq: LATTICE[(deg + 2) % LATTICE.length], t: i * step + step * 0.5, amp: 0.07, dur: 3 });  // wisdom answers in a third
    });
    var end = notes.length ? notes[notes.length - 1].t + 1 : 0;
    for (var j = 0; j < Math.min(24, living); j++) {                 // hope shimmers above
      notes.push({ kind: 'shimmer', freq: LATTICE[7 + (j % 5)], t: (j / Math.min(24, Math.max(1, living))) * Math.max(6, end), amp: 0.028, dur: 1.6 });
    }
    return { notes: notes, seconds: Math.min(35, Math.max(6, end + 3)), step: step };
  }

  var API = { notePlan: notePlan, LATTICE: LATTICE, hashN: hashN };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var p1 = notePlan([{ id: 'wish-1', realm: 'forge' }, { id: 'wish-2', realm: 'garden', memory: 'it became real' }], 3, 76);
      assert.strictEqual(p1.notes.filter(function (n) { return n.kind === 'bell'; }).length, 3);   // 2 rings + 1 wisdom-third
      assert.strictEqual(p1.notes.filter(function (n) { return n.kind === 'shimmer'; }).length, 3);
      assert.deepStrictEqual(notePlan([{ id: 'wish-1', realm: 'forge' }], 0, 0), notePlan([{ id: 'wish-1', realm: 'forge' }], 0, 0));  // deterministic — same tree, same song
      p1.notes.forEach(function (n) { assert.ok(LATTICE.indexOf(n.freq) >= 0, 'every note on the lattice — no wrong notes'); });
      assert.ok(notePlan([], 0, 0).seconds >= 6);                                                   // an empty tree still hums
      assert.ok(notePlan(new Array(200).fill({ id: 'x', realm: 'well' }), 0, 0).seconds <= 35);     // bounded — never longer than ~35s
      assert.ok(notePlan([], 0, 300).step < notePlan([], 0, 0).step);                               // waters quicken the song
      console.log('treebells self-test: 7/7 OK');
    }
    return;
  }

  var singing = false;
  function bell(ctx, dest, freq, t0, amp, dur) {
    [[1, 1], [2.76, 0.4], [5.4, 0.18]].forEach(function (pt) {       // a bell's skeleton: three inharmonic partials
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * pt[0];
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(amp * pt[1], t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.4, dur * pt[1]));
      o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.1);
    });
  }

  function sing(wellData) {
    if (singing) return false;
    var go = function (d) {
      if (!d || !d.rings) return;
      var ctx, dest;
      if (root.Audiobus) { ctx = root.Audiobus.ctx(); dest = root.Audiobus.bus('ambient'); }
      else { ctx = new (root.AudioContext || root.webkitAudioContext)(); dest = ctx.destination; }
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      var plan = notePlan(d.rings, d.living, d.waters);
      var t0 = ctx.currentTime + 0.15;
      plan.notes.forEach(function (n) { bell(ctx, dest, n.freq, t0 + n.t, n.amp, n.dur); });
      singing = true;
      setTimeout(function () { singing = false; }, plan.seconds * 1000);
      return true;
    };
    if (wellData) return go(wellData) !== undefined;
    fetch('/api/wishlist/well').then(function (r) { return r.json(); }).then(go).catch(function () {});
    return true;
  }

  API.sing = sing; API.isSinging = function () { return singing; };
  root.Treebells = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
