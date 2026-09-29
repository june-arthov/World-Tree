// light-signature.js — "recognize by light" made literal: a traveler's colors ARE their light.
//
// The vision door's open seam (full biometric matching needs templates we don't store) gets an
// honest working form: the perceiving eye's PIXEL-TRUTH (/api/dreamfield/see → palette) becomes a
// stable "light" — the top colors of whatever you present (a face's tones, a marker's inks). On
// return, your scan is matched to the stored light by color overlap. Fuzzy, poetic, real — a color
// signature, not a biometric claim. The door recognizes you by the light you carry.
(function (root) {
  'use strict';

  // pure — a palette [{hex,pct}…] → a compact, order-independent light (top 3 colors, sorted)
  function signature(palette) {
    return (palette || []).slice(0, 3)
      .map(function (p) { return String(p && p.hex || '').toLowerCase(); })
      .filter(Boolean).sort();
  }

  // pure — match two lights: fraction of shared colors (1 = same light, 0 = different)
  function match(a, b) {
    if (!a || !b || !a.length || !b.length) return 0;
    var hits = 0;
    for (var i = 0; i < a.length; i++) if (b.indexOf(a[i]) >= 0) hits++;
    return hits / Math.max(a.length, b.length);
  }

  var KEY = 'xibudojo_lights';   // { name: [hex…] }

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; }
  }
  function store(name, palette) {
    var sig = signature(palette);
    if (!sig.length || !name) return false;
    var lights = read();
    lights[name] = sig;
    try { localStorage.setItem(KEY, JSON.stringify(lights)); } catch (e) { return false; }
    return true;
  }

  // recognize(palette) — the stored light that best matches this palette, or null
  function recognize(palette, threshold) {
    var sig = signature(palette);
    threshold = (threshold == null) ? 0.6 : threshold;
    var lights = read();
    var best = null, bestScore = 0;
    Object.keys(lights).forEach(function (name) {
      var s = match(sig, lights[name]);
      if (s > bestScore) { bestScore = s; best = name; }
    });
    return (best && bestScore >= threshold) ? { name: best, score: bestScore } : null;
  }

  root.LightSignature = { signature: signature, match: match, store: store, recognize: recognize };
  if (typeof module !== 'undefined' && module.exports) module.exports = { signature: signature, match: match, store: store, recognize: recognize };

  // node self-test (pure signature + match)
  if (typeof require !== 'undefined' && require.main === module) {
    var pal = [{ hex: '#AA1111', pct: 40 }, { hex: '#22BB22', pct: 30 }, { hex: '#3333CC', pct: 20 }, { hex: '#444444', pct: 10 }];
    var sig = signature(pal);
    var ok = sig.length === 3 && sig[0] === '#22bb22' && sig[2] === '#aa1111';   // sorted, top 3, lowercased
    ok = ok && match(sig, sig) === 1;                                              // same light = 1
    ok = ok && match(sig, ['#aa1111', '#22bb22']) === 2 / 3;                       // partial overlap
    ok = ok && match(sig, ['#ffffff']) === 0;                                      // no overlap
    console.log(ok ? '🟢 light-signature PASS — palette→light + color-overlap match' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
