// constellation.js — the sovereign chart as a STAR MAP.
//
// The oracle chart was text (arcana title, star, phase, day-sign). The x10: render it as a
// CONSTELLATION — the nine stars of the Lo Shu square as a star map, the traveler's star glowing
// gold, the arcana + day-sign + tone as the caption, the Wu Xing phase as the tint. Pure
// `constellation(chart)` → SVG string (node-testable); the card face drops it in.
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // Lo Shu magic square — star number → [col, row] in the 3×3 grid (4 9 2 / 3 5 7 / 8 1 6)
  var LO_SHU = { 4: [0, 0], 9: [1, 0], 2: [2, 0], 3: [0, 1], 5: [1, 1], 7: [2, 1], 8: [0, 2], 1: [1, 2], 6: [2, 2] };

  // pure — the chart as an SVG star map
  function constellation(chart) {
    chart = chart || {};
    var star = chart.star || 5;
    var phaseColor = chart.phaseColor || '#c8c8d0';
    var gx = 64, gy = 64, gap = 50, R = 7;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 224" role="img" aria-label="sovereign chart">';
    s += '<rect x="0" y="0" width="200" height="224" fill="#05070c"/>';
    s += '<circle cx="100" cy="114" r="92" fill="' + phaseColor + '" opacity="0.06"/>';
    for (var i = 1; i <= 9; i++) {
      var p = LO_SHU[i];
      var cx = gx + p[0] * gap, cy = gy + p[1] * gap;
      var self = (i === star);
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (self ? 10 : R) + '" fill="' + (self ? '#d4af37' : 'rgba(255,255,255,0.12)') + '"' + (self ? ' stroke="#d4af37" stroke-width="1.5"' : '') + '/>';
      if (self) s += '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" font-size="10" font-family="monospace" fill="#111">' + i + '</text>';
    }
    s += '<text x="100" y="202" text-anchor="middle" font-size="12" font-family="monospace" fill="' + phaseColor + '">' + esc(chart.arcana || '') + '</text>';
    s += '<text x="100" y="217" text-anchor="middle" font-size="10" font-family="monospace" fill="#666">★' + star + ' ' + esc(chart.starName || '') + ' · ' + esc(chart.daySign || '') + ' t' + chart.tone + '</text>';
    s += '</svg>';
    return s;
  }

  root.Constellation = { constellation: constellation };
  if (typeof module !== 'undefined' && module.exports) module.exports = { constellation: constellation };

  // node self-test
  if (typeof require !== 'undefined' && require.main === module) {
    var c = constellation({ star: 6, starName: 'the Heaven', phase: 'metal', phaseColor: '#c8c8d0', arcana: 'the Empress', daySign: 'Oc', tone: 4 });
    var ok = /<svg/.test(c) && /#d4af37/.test(c) && /the Empress/.test(c) && /★6/.test(c) && /Oc/.test(c);
    var c2 = constellation({ star: 5 });
    ok = ok && /★5/.test(c2) && (c2.match(/<circle/g) || []).length >= 9;
    console.log(ok ? '🟢 constellation PASS — 9 stars, the traveler glows gold' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
