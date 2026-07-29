/* ══════════════════════════════════════════════════════════════
   field-orbits-core.js — the ORBITAL MATHS, pure and testable.
   Split out of field-orbits.js so node can verify it without a DOM
   (tools/check-orbits.node.js → ALL-CHECKS-OK).

   HONEST LABEL — read this before trusting a position:
   rnd/SPLAT-EARTH-RESEARCH.md:46 specifies SGP4. This is NOT SGP4.
   It is Keplerian propagation from the TLE mean elements plus the J2
   SECULAR terms (node regression, apsidal precession, mean-motion
   correction) — the dominant perturbation. It omits drag (the TLE's
   own B*), lunisolar terms, and SGP4's short-period corrections, so
   expect kilometre-scale error growing over days from epoch, not the
   metre-class truth a real SGP4 gives. For a slow constellation drawn
   at planet scale that is honest and enough; for anything load-bearing
   (a pass prediction, a conjunction) it is NOT. The verifier pins it to
   physical invariants (GPS 20,180 km / 11h58m / 55°, ISS 420 km /
   92.9 min / 51.6°, prograde node MUST regress) so a future swap to
   real SGP4 has to satisfy the same tests.
   ══════════════════════════════════════════════════════════════ */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FieldOrbitsCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var MU = 398600.4418;      // Earth gravitational parameter, km³/s²
  var RE_KM = 6378.137;      // WGS-84 equatorial radius, km
  var J2 = 1.08262668e-3;    // Earth's oblateness coefficient
  var D2R = Math.PI / 180, R2D = 180 / Math.PI;

  // ── TLE parsing ─────────────────────────────────────────────────────────────────────────────
  // Fixed-column format (NORAD spec). Line 2 columns: inclination 9-16, RAAN 18-25, ecc 27-33
  // (leading decimal implied), argp 35-42, mean anomaly 44-51, mean motion 53-63 (rev/day).
  function parseTLE(nameLine, l1, l2) {
    if (!l1 || !l2) return null;
    var num = function (s) { var v = parseFloat(s); return isFinite(v) ? v : 0; };
    var epochYY = parseInt(l1.substring(18, 20), 10);
    var epochDay = num(l1.substring(20, 32));
    var year = epochYY < 57 ? 2000 + epochYY : 1900 + epochYY;   // NORAD's 57 pivot
    var epoch = new Date(Date.UTC(year, 0, 1) + (epochDay - 1) * 86400000);
    return {
      name: String(nameLine || '').trim().replace(/\s+/g, ' '),
      norad: parseInt(l1.substring(2, 7), 10) || 0,
      epoch: epoch,
      incDeg: num(l2.substring(8, 16)),
      raanDeg: num(l2.substring(17, 25)),
      ecc: num('0.' + l2.substring(26, 33).trim()),
      argpDeg: num(l2.substring(34, 42)),
      maDeg: num(l2.substring(43, 51)),
      meanMotion: num(l2.substring(52, 63)),                     // revolutions per day
      bstar: num(l1.substring(53, 61))                           // kept for a future SGP4 upgrade
    };
  }
  // Parse a whole 3-line-per-object TLE blob (what /api/dreamfield/orbits returns).
  function parseTLESet(text, limit) {
    var lines = String(text || '').split(/\r?\n/).filter(function (l) { return l.trim().length; });
    var out = [];
    for (var i = 0; i + 2 < lines.length + 1 && (!limit || out.length < limit); i += 3) {
      if (!/^1 /.test(lines[i + 1] || '') || !/^2 /.test(lines[i + 2] || '')) continue;
      var s = parseTLE(lines[i], lines[i + 1], lines[i + 2]);
      if (s && s.meanMotion > 0) out.push(s);
    }
    return out;
  }

  // ── orbit geometry ──────────────────────────────────────────────────────────────────────────
  function periodMin(meanMotionRevPerDay) { return 1440 / meanMotionRevPerDay; }
  // Kepler's third law: n = sqrt(mu/a³) → a = (mu/n²)^(1/3), with n in rad/s.
  function semiMajorKm(meanMotionRevPerDay) {
    var n = meanMotionRevPerDay * 2 * Math.PI / 86400;
    return Math.cbrt(MU / (n * n));
  }
  // Newton–Raphson on M = E − e·sinE. Converges in a handful of steps for e < 0.9.
  function solveKepler(M, e) {
    M = Math.atan2(Math.sin(M), Math.cos(M));                    // wrap to (−π, π]
    var E = e < 0.8 ? M : Math.PI;
    for (var k = 0; k < 60; k++) {
      var f = E - e * Math.sin(E) - M;
      if (Math.abs(f) < 1e-14) break;
      E -= f / (1 - e * Math.cos(E));
    }
    return E;
  }
  // J2 secular rates (standard first-order expressions), degrees per day.
  //   dΩ/dt = −3/2·J2·(RE/p)²·n·cos i          (node regresses for prograde orbits)
  //   dω/dt =  3/4·J2·(RE/p)²·n·(5cos²i − 1)   (zero at the critical 63.4349°)
  function j2Rates(meanMotionRevPerDay, ecc, incDeg) {
    var n = meanMotionRevPerDay * 360;                           // deg/day
    var a = semiMajorKm(meanMotionRevPerDay);
    var p = a * (1 - ecc * ecc);
    var f = J2 * (RE_KM / p) * (RE_KM / p);
    var ci = Math.cos(incDeg * D2R);
    return {
      raanDotDegPerDay: -1.5 * f * n * ci,
      argpDotDegPerDay: 0.75 * f * n * (5 * ci * ci - 1),
      mDotDegPerDay: 0.75 * f * n * Math.sqrt(1 - ecc * ecc) * (3 * ci * ci - 1)
    };
  }

  // ── propagation → ECI kilometres ────────────────────────────────────────────────────────────
  function propagate(sat, when) {
    var days = (when.getTime() - sat.epoch.getTime()) / 86400000;
    var rates = j2Rates(sat.meanMotion, sat.ecc, sat.incDeg);
    var raan = (sat.raanDeg + rates.raanDotDegPerDay * days) * D2R;
    var argp = (sat.argpDeg + rates.argpDotDegPerDay * days) * D2R;
    var M = (sat.maDeg + (sat.meanMotion * 360 + rates.mDotDegPerDay) * days) * D2R;
    var e = sat.ecc, a = semiMajorKm(sat.meanMotion);
    var E = solveKepler(M, e);
    // perifocal coordinates
    var xp = a * (Math.cos(E) - e);
    var yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    // rotate perifocal → ECI: Rz(−Ω)·Rx(−i)·Rz(−ω)
    var cw = Math.cos(argp), sw = Math.sin(argp);
    var co = Math.cos(raan), so = Math.sin(raan);
    var inc = sat.incDeg * D2R, ci = Math.cos(inc), si = Math.sin(inc);
    var x1 = xp * cw - yp * sw, y1 = xp * sw + yp * cw;
    var y2 = y1 * ci, z2 = y1 * si;
    return {
      x: x1 * co - y2 * so,
      y: x1 * so + y2 * co,
      z: z2,
      altKm: Math.hypot(xp, yp) - RE_KM
    };
  }

  // Greenwich Mean Sidereal Time (IAU 1982 series) — needed to place an ECI point over real ground.
  function gmstRad(when) {
    var jd = when.getTime() / 86400000 + 2440587.5;
    var T = (jd - 2451545.0) / 36525.0;
    var s = 67310.54841 + (876600 * 3600 + 8640184.812866) * T + 0.093104 * T * T - 6.2e-6 * T * T * T;
    var deg = ((s / 240.0) % 360 + 360) % 360;                   // seconds of time → degrees
    return deg * D2R;
  }
  // ── THE SUBSOLAR DIRECTION — where the Sun actually stands over the Earth ─────────────────────
  // Needed because the globe shader's day/night terminator axis must be GEOCENTRIC. (The dreamfield
  // was feeding it Bali's LOCAL sky direction, so the Earth went black whenever it was night in
  // Bali — measured 2026-07-29. From space the Earth is always half-lit; only the local scene cares
  // about Bali's horizon.) Low-precision solar position, NOAA/Meeus form: good to ~0.01°, which is
  // far inside a pixel of terminator at planet scale.
  function subsolar(when) {
    var jd = when.getTime() / 86400000 + 2440587.5;
    var n = jd - 2451545.0;                                  // days from J2000.0
    var Ldeg = (280.460 + 0.9856474 * n) % 360;              // mean longitude
    var gDeg = (357.528 + 0.9856003 * n) % 360;              // mean anomaly
    var g = gDeg * D2R;
    var lam = (Ldeg + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R;   // ecliptic longitude
    var epsDeg = 23.439 - 0.0000004 * n;                     // obliquity of the ecliptic
    var eps = epsDeg * D2R;
    var decl = Math.asin(Math.sin(eps) * Math.sin(lam));     // declination = subsolar LATITUDE
    var ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));        // right ascension
    // subsolar longitude = RA − GMST (east-positive), wrapped to (−180, 180]
    var lonDeg = ((ra - gmstRad(when)) * R2D % 360 + 540) % 360 - 180;
    return { latDeg: decl * R2D, lonDeg: lonDeg, declDeg: decl * R2D, raDeg: ((ra * R2D) % 360 + 360) % 360 };
  }
  // The same thing as a unit vector in the page's Y-up frame (Y = spin axis, X at lat0/lon0) —
  // identical convention to field-orbits / field-ovation, so all three agree about where noon is.
  function subsolarDir(when) {
    var s = subsolar(when);
    var la = s.latDeg * D2R, lo = s.lonDeg * D2R, cl = Math.cos(la);
    return { x: cl * Math.cos(lo), y: Math.sin(la), z: -cl * Math.sin(lo), latDeg: s.latDeg, lonDeg: s.lonDeg };
  }

  // ECI → ECEF is a single rotation about z by −GMST.
  function eciToEcef(p, when) {
    var g = gmstRad(when), c = Math.cos(g), s = Math.sin(g);
    return { x: p.x * c + p.y * s, y: -p.x * s + p.y * c, z: p.z };
  }

  return {
    MU: MU, RE_KM: RE_KM, J2: J2,
    parseTLE: parseTLE, parseTLESet: parseTLESet,
    periodMin: periodMin, semiMajorKm: semiMajorKm, solveKepler: solveKepler,
    j2Rates: j2Rates, propagate: propagate, gmstRad: gmstRad, eciToEcef: eciToEcef,
    subsolar: subsolar, subsolarDir: subsolarDir
  };
});
