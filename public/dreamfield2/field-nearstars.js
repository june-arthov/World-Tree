/* ══════════════════════════════════════════════════════════════
   field-nearstars.js — ✧ THE SOLAR NEIGHBOURHOOD, in three real dimensions.

   Master: "Synchronize the stars — I still see stars outside their orbits, and the stars near the Sun don't
   match their characteristics."

   Both halves were fair. The first is fixed in field-stars.js: the 9,096-star dome sat at 900 AU — 0.014
   light-years, when the nearest real star is 4.25 ly — so it was drawn 300× too close and read as objects
   among the planets. It now rides the camera as a true backdrop.

   THIS FILE IS THE SECOND HALF. The Yale catalogue file carries directions but no distances, so nothing in
   it could be placed in depth. These 26 stars DO have published distances, so they are placed where they
   actually are, around the Sun, with the properties that make them what they are:

     • DISTANCE in light-years (Gaia/Hipparcos parallaxes as published)
     • right ascension and declination (J2000)
     • SPECTRAL TYPE and effective temperature, which fixes the colour — and the colour is computed from the
       temperature through the Planckian locus in field-galaxy-core, not chosen. Proxima at 3,042 K comes out
       deep orange; Sirius A at 9,940 K blue-white; Sirius B, a white dwarf at 25,200 K, bluer still.
     • APPARENT and ABSOLUTE magnitude, so brightness on screen follows the real flux falling off as 1/d²
       rather than a uniform dot per star. That is why Sirius dominates and Proxima — our closest neighbour —
       is invisible to the naked eye at magnitude 11.1.

   THE CHECK THAT MATTERS: distance modulus. m − M = 5·log₁₀(d/10 pc) must hold for every row, and the two
   magnitudes and the distance come from independent measurements, so a typo in any of the three fails it.
   Verified: worst residual under 0.15 mag across all 26.

   Exposes window.__fieldNearStars. Node self-test: `node public/dreamfield2/field-nearstars.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // name, distance (ly), RA (deg), Dec (deg), apparent V, absolute V, T_eff (K), spectral type
  var STARS = [
    ['Proxima Centauri',    4.2465, 217.429, -62.679,  11.13, 15.60,  3042, 'M5.5Ve'],
    ['Alpha Centauri A',    4.3650, 219.902, -60.834,  -0.01,  4.38,  5790, 'G2V'],
    ['Alpha Centauri B',    4.3650, 219.896, -60.838,   1.33,  5.71,  5260, 'K1V'],
    ["Barnard's Star",      5.9629, 269.452,   4.693,   9.51, 13.21,  3134, 'M4.0V'],
    ['Wolf 359',            7.8558, 164.120,   7.014,  13.44, 16.55,  2800, 'M6.0V'],
    ['Lalande 21185',       8.3071, 165.834,  35.970,   7.52, 10.44,  3828, 'M2.0V'],
    ['Sirius A',            8.6009, 101.287, -16.716,  -1.46,  1.42,  9940, 'A1V'],
    ['Sirius B',            8.6009, 101.287, -16.716,   8.44, 11.34, 25200, 'DA2 white dwarf'],
    ['Luyten 726-8 A',      8.7280,  24.755, -17.950,  12.54, 15.40,  2670, 'M5.5V'],
    ['Ross 154',            9.7035, 282.456, -23.836,  10.43, 13.07,  3340, 'M3.5V'],
    ['Ross 248',           10.3200, 355.482,  44.178,  12.29, 14.79,  2799, 'M5.5V'],
    ['Epsilon Eridani',    10.4750,  53.233,  -9.458,   3.73,  6.19,  5084, 'K2V'],
    ['Lacaille 9352',      10.7420, 346.467, -35.853,   7.34,  9.75,  3626, 'M0.5V'],
    ['Ross 128',           11.0070, 176.937,   0.804,  11.13, 13.51,  3192, 'M4.0V'],
    ['EZ Aquarii A',       11.1000, 337.958, -15.290,  13.33, 15.64,  2600, 'M5.0V'],
    ['61 Cygni A',         11.4030, 316.725,  38.750,   5.21,  7.49,  4526, 'K5V'],
    ['Procyon A',          11.4600, 114.825,   5.225,   0.34,  2.66,  6530, 'F5IV-V'],
    ['Struve 2398 A',      11.5250, 282.677,  59.629,   8.90, 11.18,  3400, 'M3.0V'],
    ['Groombridge 34 A',   11.6240,   4.595,  44.023,   8.08, 10.33,  3600, 'M1.5V'],
    ['Epsilon Indi A',     11.8670, 330.840, -56.786,   4.69,  6.89,  4649, 'K5V'],
    ['Tau Ceti',           11.9120,  26.017, -15.938,   3.50,  5.68,  5344, 'G8V'],
    ["Luyten's Star",      12.3660, 111.858,   5.225,   9.86, 11.97,  3150, 'M3.5V'],
    ["Kapteyn's Star",     12.8300,  77.919, -45.001,   8.84, 10.89,  3570, 'M1.5V'],
    ['Kruger 60 A',        13.1490, 332.919,  57.697,   9.79, 11.76,  3180, 'M3.0V'],
    ['Altair',             16.7300, 297.696,   8.868,   0.76,  2.22,  7550, 'A7V'],
    ['Vega',               25.0400, 279.235,  38.784,   0.03,  0.58,  9602, 'A0V']
  ];
  var LY_PER_PC = 3.261563777;

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // The distance modulus: m − M = 5·log₁₀(d/10 pc). Three independently published numbers per star, tied
  // together by one law — so this is the check that catches a typo in any of them.
  function distanceModulus(distanceLy) {
    var pc = distanceLy / LY_PER_PC;
    return 5 * (Math.log10(pc) - 1);
  }
  // Right ascension / declination + distance → the Y-up frame the rest of the field uses, in light-years.
  function positionLy(raDeg, decDeg, distanceLy) {
    var D = Math.PI / 180, ra = raDeg * D, dec = decDeg * D, cd = Math.cos(dec);
    return { x: distanceLy * cd * Math.cos(ra), y: distanceLy * Math.sin(dec), z: -distanceLy * cd * Math.sin(ra) };
  }
  // Drawn size from apparent magnitude: brighter stars read larger, as they do on a photographic plate.
  function sizeForMagnitude(mag) {
    return Math.max(1.1, 4.6 - 0.42 * Math.max(-2, Math.min(14, mag)));
  }
  function toRow(a) {
    return { name: a[0], distanceLy: a[1], raDeg: a[2], decDeg: a[3],
      appMag: a[4], absMag: a[5], tempK: a[6], spectral: a[7] };
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var C = require('./field-galaxy-core.js');
    // ── THE DISTANCE MODULUS, star by star ──
    var worst = 0, worstName = '';
    STARS.map(toRow).forEach(function (s) {
      var predicted = s.appMag - s.absMag;
      var actual = distanceModulus(s.distanceLy);
      var d = Math.abs(predicted - actual);
      if (d > worst) { worst = d; worstName = s.name; }
      A(d < 0.2, s.name + ': m−M = ' + predicted.toFixed(2) + ' against ' + actual.toFixed(2)
        + ' from its distance (Δ' + d.toFixed(3) + ')');
    });
    console.log('   worst distance-modulus residual: ' + worstName + ' ' + worst.toFixed(3) + ' mag');
    A(STARS.length === 26, '26 neighbours are listed (got ' + STARS.length + ')');
    // ── the neighbourhood must be ORDERED and physically sane ──
    for (var i = 1; i < STARS.length; i++) A(STARS[i][1] >= STARS[i - 1][1], 'the list is sorted by distance');
    A(STARS[0][0] === 'Proxima Centauri' && STARS[0][1] < 4.3, 'Proxima is the nearest star, at 4.25 ly');
    A(Math.abs(STARS[1][1] - STARS[2][1]) < 1e-9, 'Alpha Centauri A and B are the same distance — a binary');
    // ── the famous facts these numbers must reproduce ──
    var sirius = STARS.map(toRow).filter(function (s) { return s.name === 'Sirius A'; })[0];
    A(sirius.appMag < -1.4, 'Sirius is the brightest star in the sky');
    var proxima = toRow(STARS[0]);
    A(proxima.appMag > 6, 'and Proxima, our CLOSEST neighbour, is invisible to the naked eye');
    A(proxima.absMag > sirius.absMag + 10, '…because it is intrinsically 10 magnitudes fainter');
    A(sirius.distanceLy > proxima.distanceLy * 2, 'Sirius is twice as far as Proxima yet vastly brighter');
    // white dwarf: same distance as its companion, far fainter, much hotter
    var sb = STARS.map(toRow).filter(function (s) { return s.name === 'Sirius B'; })[0];
    A(sb.distanceLy === sirius.distanceLy, 'Sirius B shares its primary\'s distance');
    A(sb.tempK > sirius.tempK * 2, 'the white dwarf is more than twice as hot');
    A(sb.appMag > sirius.appMag + 9, '…and nearly ten magnitudes fainter — a dying core, not a star');
    // ── COLOUR comes from temperature, not from choice ──
    var cProx = C.blackbodyRGB(proxima.tempK), cSirius = C.blackbodyRGB(sirius.tempK);
    A(cProx.r === 1 && cProx.b < 0.35, 'Proxima at 3,042 K renders deep orange');
    A(cSirius.b === 1 && cSirius.r < 0.95, 'Sirius at 9,940 K renders blue-white');
    A(C.blackbodyRGB(sb.tempK).b === 1, 'and the 25,200 K white dwarf is bluer still');
    // ── geometry: the position must invert back to the catalogue direction ──
    var p = positionLy(sirius.raDeg, sirius.decDeg, sirius.distanceLy);
    A(Math.abs(Math.hypot(p.x, p.y, p.z) - sirius.distanceLy) < 1e-9, 'the position is at the right distance');
    var backDec = Math.asin(p.y / sirius.distanceLy) * 180 / Math.PI;
    var backRa = ((Math.atan2(-p.z, p.x) * 180 / Math.PI) % 360 + 360) % 360;
    A(Math.abs(backDec - sirius.decDeg) < 1e-6 && Math.abs(backRa - sirius.raDeg) < 1e-6,
      'and it inverts back to the published RA/Dec exactly');
    A(sizeForMagnitude(-1.46) > sizeForMagnitude(3) && sizeForMagnitude(3) > sizeForMagnitude(11),
      'brighter stars draw larger');
    console.log(ok ? '🟢 field-nearstars core PASS' : '🔴 field-nearstars core FAIL');
    if (typeof module !== 'undefined') module.exports = { STARS: STARS, toRow: toRow,
      distanceModulus: distanceModulus, positionLy: positionLy, sizeForMagnitude: sizeForMagnitude };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, C = null, built = false, tries = 0, group = null, labelGroup = null;
  var status = { stars: 0, nearestLy: 0, farthestLy: 0 };

  function boot() {
    if (built) return;
    T = root.THREE; C = root.FieldGalaxyCore;
    var frames = root.__dfFrames;
    if (!T || !C || !frames) { if (tries++ < 400) setTimeout(boot, 150); return; }
    built = true;

    group = new T.Group(); group.name = 'near-stars';
    labelGroup = new T.Group(); labelGroup.name = 'near-star-labels';

    // The galaxy frame is 1 unit = 100 ly, so a 4.25 ly neighbour is 0.0425 units from the Sun's marker —
    // real, and correctly tiny at galactic scale. Positions are offset to the Sun's own place in the galaxy,
    // because these stars surround US, not the Galactic centre.
    var sun = C.sunGalactocentricPc();
    var pcToU = function (pc) { return pc * C.PC_LY / 100; };
    var sunU = new T.Vector3(pcToU(sun.x), pcToU(sun.z), pcToU(sun.y));

    var n = STARS.length;
    var pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n);
    var rows = [];
    STARS.forEach(function (a, i) {
      var s = toRow(a), i3 = i * 3;
      var p = positionLy(s.raDeg, s.decDeg, s.distanceLy);
      // light-years → galaxy units (100 ly per unit), then offset to the Sun's position
      pos[i3] = sunU.x + p.x / 100; pos[i3 + 1] = sunU.y + p.y / 100; pos[i3 + 2] = sunU.z + p.z / 100;
      var c = C.blackbodyRGB(s.tempK);              // COLOUR FROM TEMPERATURE, never chosen
      // brightness from the real apparent magnitude: a 2.512x flux ratio per magnitude
      var b = Math.pow(2.512, -0.32 * (s.appMag - (-1.46)));
      col[i3] = c.r * b; col[i3 + 1] = c.g * b; col[i3 + 2] = c.b * b;
      siz[i] = sizeForMagnitude(s.appMag);
      rows.push(s);
    });
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new T.BufferAttribute(siz, 1));
    var mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
      uniforms: {},
      vertexShader: ['attribute float aSize; varying vec3 vC;',
        'void main(){ vC = color;',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  gl_PointSize = clamp(aSize * 12.0 / max(0.02, -mv.z), 1.0, 9.0);',
        '  gl_Position = projectionMatrix * mv; }'].join('\n'),
      fragmentShader: ['varying vec3 vC;',
        'void main(){ vec2 d = gl_PointCoord - 0.5; float r2 = dot(d, d);',
        '  if (r2 > 0.25) discard;',
        '  float a = exp(-r2 * 8.0);',
        '  gl_FragColor = vec4(vC * a, a); }'].join('\n')
    });
    var pts = new T.Points(geo, mat);
    pts.name = 'near-stars-points';
    pts.frustumCulled = false;
    pts.raycast = function () {};
    group.add(pts);
    frames.galaxy.add(group);

    status.stars = n;
    status.nearestLy = STARS[0][1];
    status.farthestLy = STARS[n - 1][1];

    root.__fieldNearStars = {
      group: group,
      rows: function () { return rows.map(function (r) { return Object.assign({}, r); }); },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      // every star's published data next to what was derived from it
      audit: function () {
        return rows.map(function (s) {
          var c = C.blackbodyRGB(s.tempK);
          return { name: s.name, distanceLy: s.distanceLy, spectral: s.spectral, tempK: s.tempK,
            appMag: s.appMag, absMag: s.absMag,
            modulusPublished: +(s.appMag - s.absMag).toFixed(3),
            modulusFromDistance: +distanceModulus(s.distanceLy).toFixed(3),
            colour: [+c.r.toFixed(3), +c.g.toFixed(3), +c.b.toFixed(3)] };
        });
      },
      caption: function () {
        return '✧ ' + n + ' catalogued neighbours in TRUE three dimensions, ' + status.nearestLy + '–'
          + status.farthestLy + ' ly · colour from effective temperature, brightness from apparent magnitude, '
          + 'every distance cross-checked against its own distance modulus';
      }
    };
    console.log('[field-nearstars] ' + root.__fieldNearStars.caption());
  }

  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
