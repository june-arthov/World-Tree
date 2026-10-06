/* glyph-compiler.js — AETHER-SCRIPT clause compiler v1 (P0 foundry)
 *
 * Parses clause strings into poly-line glyphs on the notch grid.
 * HARD LAWS (enforced, not decorative):
 *   - curves are forbidden: every emitted segment is axis-aligned or exactly 45 deg
 *   - the stemline is the Core-Rim meridian: reads Core-end -> Rim-end
 *   - determinatives are silent frames; DREAM alone may break the filament
 *
 * Clause grammar:
 *   tokens · [| tokens] · [- TAG]
 *   CV syllables: K/S/R/L/F + A/I/U   (azimuth family + potential slope)
 *   OM = still-point dot-node; TA/SE/KAR = count dots x2/3/4; PEL = the Bridge (5th)
 *   `+` between family tokens = ligature (two families share one cluster)
 *   `|` starts the mirror (state) stem; `-VOID|-GRAVE|-STELLAR|-GATE|-HULL|-DREAM` tag
 *
 * UMD-ish: window.AetherScript in browser, module.exports in node tests.
 */
(function (global) {
  'use strict';

  var FAMILIES = {
    K: { name: 'CORE',    gloss: 'core-ward — toward the galactic center (Sagittarius A*)', sound: 'K' },
    S: { name: 'RIM',     gloss: 'rim-ward — toward the outer galactic edge',               sound: 'S' },
    R: { name: 'SPIN',    gloss: 'spin-ward — with galactic rotation',                      sound: 'R' },
    L: { name: 'COUNTER', gloss: 'counter-spin — against galactic rotation',                sound: 'L' },
    F: { name: 'WELL',    gloss: 'the bridge — gravitational potential (climb/dive/level)', sound: 'F' },
  };
  var SLOPES = { A: 'level', I: 'climb', U: 'dive' };
  var NUMERALS = { OM: 0, TA: 2, SE: 3, KAR: 4 };        // dots; PEL handled as the Bridge
  var TAGS = {
    VOID:    { glyph: 'open frame straddling the stem end', gloss: 'deep-space claim, no well, dead-reckoning' },
    GRADE:   { glyph: 'grounded bracket touching stem base', gloss: 'inside a gravity well / orbital lane' },
    GRAVE:   { glyph: 'grounded bracket touching stem base', gloss: 'inside a gravity well / orbital lane' },
    STELLAR: { glyph: 'crown of three ticks above the stem end', gloss: 'stellar surface / starport / corona ops' },
    GATE:    { glyph: 'double bar across the stem', gloss: 'hyper-jump / portal geometry / transit claim' },
    HULL:    { glyph: 'enclosing frame around the whole clause', gloss: 'ship-internal state / damage / boarding' },
    DREAM:   { glyph: 'a broken stemline', gloss: 'dreamfield-native / sim claim — the honesty law' },
  };

  // ── the straight-line lint ──────────────────────────────────────────────
  // A segment [p,q] is legal iff axis-aligned or |dx|==|dy| (45 deg).
  function lintSegments(segments) {
    var bad = [];
    segments.forEach(function (seg, i) {
      var dx = Math.abs(seg[0][0] - seg[1][0]);
      var dy = Math.abs(seg[0][1] - seg[1][1]);
      var ok = dx === 0 || dy === 0 || Math.abs(dx - dy) < 1e-6;
      if (!ok) bad.push({ index: i, seg: seg });
    });
    return { ok: bad.length === 0, violations: bad };
  }

  // ── parsing ─────────────────────────────────────────────────────────────
  // CV syllable: family + slope. Also accepts doubled family forms (KK, SS, RR, LL, FF)
  // and doubled CV syllables (KKO = 2 core notches) — quantity by repetition.
  var TOKEN_RX = /^(?:([KSLRF])([AIU])|([KSLRF])\3?([AIU])?|(OM|TA|SE|KAR|PEL)|([KSLRF])\+)$/;

  function parseClause(str) {
    var err = null;
    function fail(msg) { err = { error: msg }; }
    var text = String(str || '').trim().toUpperCase().replace(/[—–]/g, '-');
    if (!text) fail('empty clause — the filament compiles nothing');
    // normalize glued ligatures: "K+RA" -> "K+·RA" (the merge logic wants separate tokens)
    text = text.replace(/([KSLRF])\+\s*([KSLRF][AIU])/g, '$1+·$2');
    // split off determinative
    var det = null, m = text.match(/-([A-Z]+)\s*$/);
    if (m) {
      if (!TAGS[m[1]]) fail('unknown determinative: ' + m[1]);
      det = m[1];
      text = text.slice(0, m.index).trim();
    }
    // split mirror stem
    var parts = text.split('|');
    if (parts.length > 2) fail('at most one mirror stem (one `|`)');
    var stems = parts.map(function (p, si) {
      var toks = p.split('·').map(function (t) { return t.trim(); }).filter(Boolean);
      var out = [];
      toks.forEach(function (t, ti) {
        if (!TOKEN_RX.test(t)) { fail('unknown token: "' + t + '"'); return; }
        if (/(K|S|R|L|F)\+$/.test(t)) {
          // ligature lead: merge with next token
          var next = toks[ti + 1];
          if (!next || !TOKEN_RX.test(next)) { fail('ligature `+` must precede a family token'); return; }
          var lead = t[0], mm = next.match(/^([KSLRF])([AIU])$/);
          if (!mm) { fail('ligature must pair with a CV syllable, not "' + next + '"'); return; }
          out.push({ kind: 'cv', family: lead, slope: mm[2], ligature: mm[1] });
          toks.splice(ti + 1, 1);
        } else if (/^[KSLRF][AIU]$/.test(t)) {
          out.push({ kind: 'cv', family: t[0], slope: t[1] });
        } else if (t === 'OM' || t === 'TA' || t === 'SE' || t === 'KAR') {
          out.push({ kind: 'num', num: t });
        } else if (t === 'PEL') {
          out.push({ kind: 'bridge' });
        }
      });
      return out;
    });
    if (err) return { ok: false, error: err.error };
    if (!stems[0].length) return { ok: false, error: 'main stem is empty' };
    return { ok: true, stems: stems, det: det || 'VOID' };
  }

  // ── geometry ────────────────────────────────────────────────────────────
  // Horizontal dash layout: stemline along y=0, reading left->right (Core at left).
  // Slope stacks: a run of climb notches steps +1y per notch; dive steps -1y (diagonal stack).
  var ADV_CV = 2.2, ADV_DOTS = 0.9, ADV_OM = 1.2, ADV_BRIDGE = 2.8;
  var DET_GAP = 1.6;

  function compileGeometry(parsed) {
    var stemsOut = [];
    var maxX = 0;
    parsed.stems.forEach(function (tokens, si) {
      var segs = [], dots = [], labels = [];
      var x = 1.0, slopeStep = 0, prevSlope = null;
      tokens.forEach(function (t, ti) {
        var y = 0;
        if (t.kind === 'cv') {
          if (prevSlope !== t.slope) slopeStep = 0;
          y = t.slope === 'I' ? slopeStep : t.slope === 'U' ? -slopeStep : 0;
          // family glyph at (x, y)
          emitFamily(segs, dots, t, x, y, si);
          labels.push({ token: t.family + t.slope, x: x, y: y });
          var adv = (t.family === 'F' || t.ligature) ? ADV_BRIDGE : ADV_CV;
          if (t.slope !== 'A') slopeStep += 1;
          prevSlope = t.slope;
          x += adv;
        } else if (t.kind === 'num') {
          var n = NUMERALS[t.num];
          if (n === 0) { // OM: one dot-node centered on the stem
            dots.push([x, 0]); labels.push({ token: 'OM', x: x, y: 0 });
            x += ADV_OM;
          } else {
            for (var d = 0; d < n; d++) { dots.push([x, 0]); x += ADV_DOTS; }
            labels.push({ token: t.num, x: x - 0.45, y: 0 });
          }
          prevSlope = null; slopeStep = 0;
        } else if (t.kind === 'bridge') {
          // PEL — the wide bridge completing the stem (the 5th unit, the carry)
          segs.push([[x - 1, y - 1], [x + 1, y + 1]]);         // wide climb-lean arm
          segs.push([[x - 1, y - 0.4], [x + 1, y + 1.6]]);     // parallel echo arm
          dots.push([x, y + 2.4]);                              // the completion crown
          labels.push({ token: 'PEL', x: x, y: y });
          x += ADV_BRIDGE;
          prevSlope = null; slopeStep = 0;
        }
      });
      maxX = Math.max(maxX, x);
      stemsOut.push({ tokens: tokens, segments: segs, dots: dots, labels: labels });
    });
    // stemlines themselves (mirror stem runs parallel BELOW the main, 2.6 units)
    var filaments = [];
    parsed.stems.forEach(function (_, si) { filaments.push({ y: si * -2.6, broken: parsed.det === 'DREAM' }); });
    // determinative geometry at Rim end
    var detGeom = emitDet(parsed.det, maxX + 0.4);
    return { stems: stemsOut, filaments: filaments, det: parsed.det, detGeom: detGeom, maxX: maxX + 0.4 + 2.0 };
  }

  function emitFamily(segs, dots, t, x, y, si) {
    var fam = t.family, slope = t.slope;
    if (fam === 'K') {              // perpendicular tick through the stem (Ogham through-fid)
      if (slope === 'A') segs.push([[x, y - 1], [x, y + 1]]);
      else if (slope === 'I') segs.push([[x - 0.7, y - 1.7], [x + 0.7, y - 0.3]]);
      else segs.push([[x - 0.7, y + 1.7], [x + 0.7, y + 0.3]]);
    } else if (fam === 'S') {       // diagonal arm toward the Rim (right, reading direction)
      segs.push([[x - 0.5, y], [x + 0.5, y + 1]]);
    } else if (fam === 'R') {       // diagonal arm back toward the Core
      segs.push([[x + 0.5, y], [x - 0.5, y + 1]]);
    } else if (fam === 'L') {       // the unattached echo filament, floating above
      segs.push([[x - 0.5, y + 1.4], [x + 0.5, y + 1.4]]);
      segs.push([[x - 0.5, y + 1.9], [x + 0.5, y + 1.9]]);   // twin echo (counter = denied mirror)
    } else if (fam === 'F') {       // the wide bridge (double arm)
      if (slope === 'A') { segs.push([[x, y - 1], [x, y + 1]]); segs.push([[x + 0.6, y - 1], [x + 0.6, y + 1]]); }
      else if (slope === 'I') { segs.push([[x - 1, y - 1], [x + 1, y + 1]]); segs.push([[x - 1, y - 0.4], [x + 1, y + 1.6]]); }
      else { segs.push([[x - 1, y + 1], [x + 1, y - 1]]); segs.push([[x - 1, y + 1.6], [x + 1, y - 0.4]]); }
    }
    if (t.ligature) {               // second family shares the cluster
      emitFamily(segs, dots, { family: t.ligature, slope: slope }, x, y, si);
    }
  }

  function emitDet(tag, xEnd) {
    var segs = [];
    if (tag === 'VOID') {           // open frame straddling the stem end
      segs.push([[xEnd - 0.7, -1], [xEnd - 0.7, 1]]);
      segs.push([[xEnd - 0.7, 1], [xEnd + 1.0, 1]]);
      segs.push([[xEnd - 0.7, -1], [xEnd + 1.0, -1]]);
      segs.push([[xEnd + 1.0, -1], [xEnd + 1.0, 1]]);
    } else if (tag === 'GRADE' || tag === 'GRAVE') {   // grounded bracket at the stem base
      segs.push([[xEnd + 0.5, -0.3], [xEnd + 0.5, -1.4]]);
      segs.push([[xEnd + 0.5, -1.4], [xEnd - 0.8, -1.4]]);
    } else if (tag === 'STELLAR') { // crown of three ticks
      [-0.6, 0.3, 1.2].forEach(function (dx) { segs.push([[xEnd + dx, 1.2], [xEnd + dx, 2.0]]); });
    } else if (tag === 'GATE') {    // double bar
      segs.push([[xEnd - 0.6, 0.5], [xEnd + 1.1, 0.5]]);
      segs.push([[xEnd - 0.6, -0.5], [xEnd + 1.1, -0.5]]);
    } else if (tag === 'HULL') {    // enclosing frame (drawn around the whole clause by the renderer)
      return { tag: 'HULL', frame: true, segments: [] };
    } else if (tag === 'DREAM') {   // the filament breaks — renderer draws the gap; frame marks the wound
      segs.push([[xEnd - 0.7, -1], [xEnd - 0.7, 1]]);
      segs.push([[xEnd - 0.7, 1], [xEnd + 1.0, 1]]);
      segs.push([[xEnd + 1.0, -1], [xEnd + 1.0, 1]]);
    }
    return { tag: tag, frame: false, segments: segs };
  }

  // ── public API ──────────────────────────────────────────────────────────
  function compile(str) {
    var parsed = parseClause(str);
    if (!parsed.ok) {
      // the honesty law: a non-compiling clause renders as a BROKEN stemline + VOID
      var failGeom = {
        stems: [{ tokens: [], segments: [], dots: [], labels: [] }],
        filaments: [{ y: 0, broken: true }],
        det: 'DREAM', detGeom: emitDet('DREAM', 4.4), maxX: 6.4,
        error: parsed.error,
      };
      return { ok: false, error: parsed.error, geometry: failGeom, spoken: '(the filament breaks — no references)' };
    }
    var g = compileGeometry(parsed);
    var lint = lintSegments(collectSegments(g));
    return { ok: lint.ok, lint: lint, geometry: g, parsed: parsed, error: lint.ok ? null : 'straight-line lint failed' };
  }

  function collectSegments(g) {
    var all = [];
    g.stems.forEach(function (s) { all = all.concat(s.segments); });
    if (g.detGeom.segments) all = all.concat(g.detGeom.segments);
    return all;
  }

  var API = {
    FAMILIES: FAMILIES, SLOPES: SLOPES, NUMERALS: NUMERALS, TAGS: TAGS,
    parse: parseClause, compile: compile, lint: lintSegments,
    PHRASES: {
      bearing: 'KA·KA·RA·RA·RA·OM -VOID',
      approach: 'SA·KI | KAR·FA -GRAVE',
      lock: 'KA·KA·KA·KA·PEL -GATE',
      dreamfield: 'FA·RU -DREAM',
      deplete: 'KAR·OM | PEL -HULL',
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (global) global.AetherScript = API;
})(typeof window !== 'undefined' ? window : this);