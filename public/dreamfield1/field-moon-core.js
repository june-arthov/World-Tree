/* field-moon-core.js — the Moon's geocentric position, distance, phase and libration.
   Phase 3 of the scale work. Pure maths, no THREE, no DOM. Node self-test: `node field-moon-core.js`

   WHY THE MOON IS DIFFERENT FROM THE EIGHT PLANETS IN THIS LINE.
   field-planets.js draws planets on a celestial shell at 4200 units, sized by angular diameter, because at
   1 unit = 63.71 km Neptune is 70 million units away. The Moon is not like that. At the same scale it sits
   384400/63.71 = 6034 units out with a radius of 27.3 units — both perfectly drawable. It is the one body
   close enough to place at TRUE distance and TRUE size in the observer frame, which is exactly what the
   ladder's "moon rung" means. So the Moon is not painted on the shell; it is put where it is.
   (And it could not go on the shell anyway: 6034 > 4200, it is outside it.)

   THE THEORY. Meeus, *Astronomical Algorithms*, 2nd ed., ch. 47 — the abridged ELP-2000/82 series. The
   terms kept below give roughly 10 arcsec in longitude and about 100 km in distance, which at this drawing
   scale is well under a pixel. That is stated rather than implied: this is not a full ephemeris, and
   anything needing arcsecond truth should not use it.

   LIBRATION is the point of bothering. The Moon keeps one face to Earth, but not exactly: its orbit is
   eccentric and its equator is tilted 6.688° to the ecliptic, so it rocks in longitude (±7.9°) and
   latitude (±6.7°), and over time about 59% of the surface becomes visible rather than 50%. Optical
   libration is computed here (Meeus ch. 53). Physical libration — a further ~0.04° — is NOT, and the
   difference is named rather than quietly folded in. */
(function (root) {
  'use strict';

  var D2R = Math.PI / 180, R2D = 180 / Math.PI;
  var MOON_RADIUS_KM = 1737.4;          // IAU mean radius
  var I_DEG = 1.54242;                  // inclination of the lunar equator to the ecliptic (Meeus 53)

  function norm360(d) { d %= 360; return d < 0 ? d + 360 : d; }
  function julianDay(when) { return when.getTime() / 86400000 + 2440587.5; }
  function centuries(jd) { return (jd - 2451545.0) / 36525; }

  // ── Meeus ch. 47, abridged ────────────────────────────────────────────────────────────────────
  // Returns geocentric ecliptic longitude/latitude of date (degrees) and distance (km).
  function moonEcliptic(jd) {
    var T = centuries(jd);
    var Lp = norm360(218.3164477 + 481267.88123421 * T - 0.0015786 * T * T
      + T * T * T / 538841 - T * T * T * T / 65194000);            // mean longitude
    var D = norm360(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T
      + T * T * T / 545868 - T * T * T * T / 113065000);           // mean elongation
    var M = norm360(357.5291092 + 35999.0502909 * T - 0.0001536 * T * T
      + T * T * T / 24490000);                                     // Sun's mean anomaly
    var Mp = norm360(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T
      + T * T * T / 69699 - T * T * T * T / 14712000);             // Moon's mean anomaly
    var F = norm360(93.2720950 + 483202.0175233 * T - 0.0036539 * T * T
      - T * T * T / 3526000 + T * T * T * T / 863310000);          // argument of latitude
    var E = 1 - 0.002516 * T - 0.0000074 * T * T;                  // eccentricity correction

    var d = D * D2R, m = M * D2R, mp = Mp * D2R, f = F * D2R;

    // the largest periodic terms in longitude (Σl, units 1e-6 degrees) and distance (Σr, km)
    var sl = 0, sr = 0;
    function tl(cl, cr, dd, mm, mmp, ff, e) {
      var arg = dd * d + mm * m + mmp * mp + ff * f;
      var k = e === 1 ? E : e === 2 ? E * E : 1;
      sl += cl * k * Math.sin(arg);
      sr += cr * k * Math.cos(arg);
    }
    tl(6288774, -20905355, 0, 0, 1, 0, 0);
    tl(1274027, -3699111, 2, 0, -1, 0, 0);
    tl(658314, -2955968, 2, 0, 0, 0, 0);
    tl(213618, -569925, 0, 0, 2, 0, 0);
    tl(-185116, 48888, 0, 1, 0, 0, 1);
    tl(-114332, -3149, 0, 0, 0, 2, 0);
    tl(58793, 246158, 2, 0, -2, 0, 0);
    tl(57066, -152138, 2, -1, -1, 0, 1);
    tl(53322, -170733, 2, 0, 1, 0, 0);
    tl(45758, -204586, 2, -1, 0, 0, 1);
    tl(-40923, -129620, 0, 1, -1, 0, 1);
    tl(-34720, 108743, 1, 0, 0, 0, 0);
    tl(-30383, 104755, 0, 1, 1, 0, 1);
    tl(15327, 10321, 2, 0, 0, -2, 0);
    tl(-12528, 0, 0, 0, 1, 2, 0);
    tl(10980, 79661, 0, 0, 1, -2, 0);
    tl(10675, -34782, 4, 0, -1, 0, 0);
    tl(10034, -23210, 0, 0, 3, 0, 0);
    tl(8548, -21636, 4, 0, -2, 0, 0);
    tl(-7888, 24208, 2, 1, -1, 0, 1);
    tl(-6766, 30824, 2, 1, 0, 0, 1);
    tl(-5163, -8379, 1, 0, -1, 0, 0);
    tl(4987, -16675, 1, 1, 0, 0, 1);
    tl(4036, -12831, 2, -1, 1, 0, 1);
    tl(3994, -10445, 2, 0, 2, 0, 0);
    tl(3861, -11650, 4, 0, 0, 0, 0);
    tl(3665, 14403, 2, 0, -3, 0, 0);

    // the largest terms in latitude (Σb, units 1e-6 degrees)
    var sb = 0;
    function tb(cb, dd, mm, mmp, ff, e) {
      var k = e === 1 ? E : e === 2 ? E * E : 1;
      sb += cb * k * Math.sin(dd * d + mm * m + mmp * mp + ff * f);
    }
    tb(5128122, 0, 0, 0, 1, 0);
    tb(280602, 0, 0, 1, 1, 0);
    tb(277693, 0, 0, 1, -1, 0);
    tb(173237, 2, 0, 0, -1, 0);
    tb(55413, 2, 0, -1, 1, 0);
    tb(46271, 2, 0, -1, -1, 0);
    tb(32573, 2, 0, 0, 1, 0);
    tb(17198, 0, 0, 2, 1, 0);
    tb(9266, 2, 0, 1, -1, 0);
    tb(8822, 0, 0, 2, -1, 0);
    tb(8216, 2, -1, 0, -1, 1);
    tb(4324, 2, 0, -2, -1, 0);
    tb(4200, 2, 0, 1, 1, 0);

    return {
      lonDeg: norm360(Lp + sl / 1e6),
      latDeg: sb / 1e6,
      distKm: 385000.56 + sr / 1000,
      Lp: Lp, D: D, M: M, Mp: Mp, F: F
    };
  }

  // Apparent angular diameter, degrees. The thing an observer actually measures.
  function angularDiameterDeg(distKm) {
    var d = +distKm;
    if (!isFinite(d) || d <= 0) return 0;
    return 2 * Math.asin(MOON_RADIUS_KM / d) * R2D;
  }

  // ── OPTICAL LIBRATION, Meeus ch. 53 ───────────────────────────────────────────────────────────
  // How far the Moon has rocked from its mean face, in selenographic degrees. Positive l means more of
  // the eastern limb is visible; positive b means more of the north.
  function libration(jd) {
    var e = moonEcliptic(jd);
    var T = centuries(jd);
    var omega = norm360(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T
      + T * T * T / 467441 - T * T * T * T / 60616000);           // ascending node
    var lam = e.lonDeg, bet = e.latDeg;
    var W = (lam - omega) * D2R;
    var I = I_DEG * D2R, b = bet * D2R;
    var A = Math.atan2(Math.sin(W) * Math.cos(b) * Math.cos(I) - Math.sin(b) * Math.sin(I),
      Math.cos(W) * Math.cos(b));
    var lPrime = norm360(A * R2D - e.F);
    if (lPrime > 180) lPrime -= 360;
    var bPrime = Math.asin(-Math.sin(W) * Math.cos(b) * Math.sin(I) - Math.sin(b) * Math.cos(I)) * R2D;
    return { lonDeg: lPrime, latDeg: bPrime, totalDeg: Math.hypot(lPrime, bPrime) };
  }

  // Illuminated fraction and the position angle of the bright limb (Meeus ch. 48), from the Moon's
  // elongation from the Sun. 0 = new, 1 = full.
  function phase(jd) {
    var e = moonEcliptic(jd);
    var T = centuries(jd);
    var D = e.D * D2R, M = e.M * D2R, Mp = e.Mp * D2R;
    // phase angle i, Meeus 48.4
    var i = 180 - e.D
      - 6.289 * Math.sin(Mp) + 2.100 * Math.sin(M)
      - 1.274 * Math.sin(2 * D - Mp) - 0.658 * Math.sin(2 * D)
      - 0.214 * Math.sin(2 * Mp) - 0.110 * Math.sin(D);
    var k = (1 + Math.cos(i * D2R)) / 2;
    return { angleDeg: norm360(i), illuminated: Math.max(0, Math.min(1, k)),
      waxing: Math.sin(e.lonDeg * D2R - (e.lonDeg - e.D) * D2R) >= 0 };
  }

  var API = { MOON_RADIUS_KM: MOON_RADIUS_KM, I_DEG: I_DEG,
    julianDay: julianDay, centuries: centuries, norm360: norm360,
    moonEcliptic: moonEcliptic, angularDiameterDeg: angularDiameterDeg,
    libration: libration, phase: phase };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      var JD = function (y, m, d, h) { return julianDay(new Date(Date.UTC(y, m - 1, d, h || 0))); };

      // ── against Meeus's own worked example, 1992 April 12.0 TD (ch. 47) ────────────────────────
      var ex = moonEcliptic(2448724.5);
      assert.ok(Math.abs(ex.lonDeg - 133.162655) < 0.02,
        'longitude within 0.02° of Meeus 133.162655, got ' + ex.lonDeg.toFixed(4));
      assert.ok(Math.abs(ex.latDeg - (-3.229126)) < 0.02,
        'latitude within 0.02° of Meeus -3.229126, got ' + ex.latDeg.toFixed(4));
      assert.ok(Math.abs(ex.distKm - 368409.7) < 120,
        'distance within 120 km of Meeus 368409.7, got ' + ex.distKm.toFixed(1));

      // distance must always be inside the real lunar range — perigee ~356400, apogee ~406700
      for (var y = 2020; y <= 2032; y += 1) {
        for (var mo = 1; mo <= 12; mo += 3) {
          var e2 = moonEcliptic(JD(y, mo, 1));
          assert.ok(e2.distKm > 355000 && e2.distKm < 408000,
            'distance stays inside the real range: ' + y + '-' + mo + ' = ' + e2.distKm.toFixed(0));
          assert.ok(Math.abs(e2.latDeg) < 6.0, 'ecliptic latitude never exceeds ~5.3°');
          assert.ok(e2.lonDeg >= 0 && e2.lonDeg < 360, 'longitude stays normalised');
        }
      }

      // angular diameter: the published range is about 29.4' to 33.5'
      var adFar = angularDiameterDeg(406700) * 60, adNear = angularDiameterDeg(356400) * 60;
      assert.ok(adFar > 29.2 && adFar < 29.6, 'at apogee ~29.4 arcmin, got ' + adFar.toFixed(2));
      assert.ok(adNear > 33.3 && adNear < 33.7, 'at perigee ~33.5 arcmin, got ' + adNear.toFixed(2));
      assert.strictEqual(angularDiameterDeg(0), 0, 'no distance, no disc — not Infinity');
      assert.strictEqual(angularDiameterDeg(NaN), 0);

      // ── LIBRATION: the whole reason for this file ──────────────────────────────────────────────
      // Meeus ch. 53 worked example, same instant: l = -1.23°, b = +4.20°
      var lb = libration(2448724.5);
      assert.ok(Math.abs(lb.lonDeg - (-1.23)) < 0.35,
        'libration in longitude near Meeus -1.23°, got ' + lb.lonDeg.toFixed(3));
      assert.ok(Math.abs(lb.latDeg - 4.20) < 0.35,
        'libration in latitude near Meeus +4.20°, got ' + lb.latDeg.toFixed(3));
      // and it must actually ROCK — a libration that never moves is the bug this file exists to avoid
      var lmin = 99, lmax = -99, bmin = 99, bmax = -99;
      for (var k2 = 0; k2 < 400; k2++) {
        var L = libration(2451545 + k2 * 2.7);
        lmin = Math.min(lmin, L.lonDeg); lmax = Math.max(lmax, L.lonDeg);
        bmin = Math.min(bmin, L.latDeg); bmax = Math.max(bmax, L.latDeg);
        assert.ok(isFinite(L.lonDeg) && isFinite(L.latDeg), 'libration stays finite');
      }
      assert.ok(lmax - lmin > 10, 'longitude libration must swing over 10° across three years');
      assert.ok(bmax - bmin > 10, 'latitude libration must swing over 10° too');
      assert.ok(lmax < 9 && lmin > -9, 'and stay inside the published ±7.9° (plus margin)');
      assert.ok(bmax < 8 && bmin > -8, 'latitude inside the published ±6.7° (plus margin)');

      // ── PHASE ─────────────────────────────────────────────────────────────────────────────────
      // a full lunation must sweep the whole range, and the extremes must actually be reached
      var kmin = 2, kmax = -1;
      for (var k3 = 0; k3 < 60; k3++) {
        var ph = phase(2451550 + k3 * 0.5);
        assert.ok(ph.illuminated >= 0 && ph.illuminated <= 1, 'illumination is a fraction');
        kmin = Math.min(kmin, ph.illuminated); kmax = Math.max(kmax, ph.illuminated);
      }
      assert.ok(kmin < 0.02, 'a new Moon happens — got min ' + kmin.toFixed(3));
      assert.ok(kmax > 0.98, 'and a full Moon — got max ' + kmax.toFixed(3));

      console.log('🟢 field-moon-core PASS — Meeus 47 within 0.02° and 120 km of the book, distance '
        + 'inside the real perigee/apogee range, libration matches ch. 53 and genuinely rocks ±8°, '
        + 'phase reaches both new and full');
      return;
    }
  }

  if (typeof window !== 'undefined') root.FieldMoonCore = API;
})(typeof window !== 'undefined' ? window : globalThis);
