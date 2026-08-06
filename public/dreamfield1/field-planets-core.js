/* ══════════════════════════════════════════════════════════════
   field-planets-core.js — THE SOLAR SYSTEM, officially.
   Pure maths for the eight IAU-recognised planets and the Sun: where they
   are, how big they look from here, and — master's point — how they SPIN.

   WHY THIS SHAPE (master, 2026-07-29): "when a planet rotates … there must be
   officially identified planetary bodies, including the Sun." A planet is not
   a ball with a spin speed invented to look nice. Its rotation is an OFFICIAL
   quantity: the IAU/IAG Working Group on Cartographic Coordinates and
   Rotational Elements publishes, for every body, the right ascension and
   declination of its north pole (α₀, δ₀) and its prime-meridian angle
   W = W₀ + Ẇ·d. Those three numbers define the spin axis AND the spin rate,
   and they are why Venus turns backwards, why Uranus rolls on its side, and
   why Jupiter's day is 9h55m. This file carries those published values and
   nothing invented.

   SOURCES (every number below is from one of these — none are estimated):
   • Orbits: JPL Solar System Dynamics, "Keplerian Elements for Approximate
     Positions of the Major Planets" (Standish & Williams) — elements at
     J2000 plus per-century rates, valid 1800–2050, good to ~10 arcmin for the
     inner planets. This is an APPROXIMATION, not JPL's DE ephemeris: it omits
     the planetary mutual perturbations that Horizons integrates. Honest label,
     same policy as the satellite propagator: fine for pointing a camera and
     showing a phase, NOT for an occultation prediction.
   • Rotation: IAU WGCCRE report (Archinal et al.), α₀/δ₀/W₀/Ẇ. Giant-planet
     values are System III (magnetic-field) rotation, which is the IAU standard.
   • Radii + obliquity cross-checks: NASA planetary fact sheets.

   Node self-test: `node public/dreamfield1/field-planets-core.js`
   Full verifier:  `node tools/check-planets.node.js`
   ══════════════════════════════════════════════════════════════ */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FieldPlanetsCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var D2R = Math.PI / 180, R2D = 180 / Math.PI;
  var AU_KM = 149597870.7;                 // IAU 2012 definition, exact
  var OBLIQ_J2000 = 23.4392911;            // obliquity of the ecliptic at J2000, degrees

  // ── ORBITS: JPL approximate elements. [a(AU), e, I(deg), L(deg), longPeri(deg), longNode(deg)]
  //    and the same six as rates per Julian century. L = mean longitude, longPeri = ϖ, longNode = Ω.
  var ORBITS = {
    mercury: { el: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593],
               rate: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081] },
    venus:   { el: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255],
               rate: [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418] },
    earth:   { el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0],
               rate: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0] },
    mars:    { el: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
               rate: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343] },
    jupiter: { el: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
               rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106] },
    saturn:  { el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
               rate: [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794] },
    uranus:  { el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503],
               rate: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589] },
    neptune: { el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
               rate: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664] }
  };

  // ── ROTATION: IAU WGCCRE rotational elements. pole = [α₀, δ₀] in degrees (ICRF), W0 = prime
  //    meridian at J2000, wDot = degrees per DAY (negative = RETROGRADE spin). radiusKm = mean
  //    equatorial radius; flattening f = (Re−Rp)/Re from the NASA fact sheets.
  //    designation = the official IAU name; the planets are numbered by the order they orbit.
  var BODIES = {
    sun:     { name: 'Sun',     designation: 'Sol',        pole: [286.13, 63.87],   W0: 84.176,  wDot: 14.1844000,  radiusKm: 695700,  f: 0.00005, colour: 0xfff4e0 },
    mercury: { name: 'Mercury', designation: 'Mercury (I)', pole: [281.0103, 61.4155], W0: 329.5988, wDot: 6.1385108, radiusKm: 2439.7, f: 0.0009,  colour: 0x9c8d83 },
    venus:   { name: 'Venus',   designation: 'Venus (II)',  pole: [272.76, 67.16],   W0: 160.20,  wDot: -1.4813688,  radiusKm: 6051.8,  f: 0.0,     colour: 0xd9c47a },
    earth:   { name: 'Earth',   designation: 'Earth (III)', pole: [0.0, 90.0],       W0: 190.147, wDot: 360.9856235, radiusKm: 6378.137, f: 0.0033528, colour: 0x3a6ea5 },
    mars:    { name: 'Mars',    designation: 'Mars (IV)',   pole: [317.68143, 52.88650], W0: 176.630, wDot: 350.89198226, radiusKm: 3396.19, f: 0.00589, colour: 0xc1663c },
    jupiter: { name: 'Jupiter', designation: 'Jupiter (V)', pole: [268.056595, 64.495303], W0: 284.95, wDot: 870.5360000, radiusKm: 71492, f: 0.06487, colour: 0xd8b48c },
    saturn:  { name: 'Saturn',  designation: 'Saturn (VI)', pole: [40.589, 83.537],  W0: 38.90,   wDot: 810.7939024,  radiusKm: 60268,  f: 0.09796, colour: 0xe3d9a5 },
    uranus:  { name: 'Uranus',  designation: 'Uranus (VII)', pole: [257.311, -15.175], W0: 203.81, wDot: -501.1600928, radiusKm: 25559, f: 0.02293, colour: 0xa5e5e8 },
    neptune: { name: 'Neptune', designation: 'Neptune (VIII)', pole: [299.36, 43.46], W0: 253.18, wDot: 536.3128492,  radiusKm: 24764,  f: 0.01708, colour: 0x4b70dd }
  };

  var ORDER = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];

  // ── time ────────────────────────────────────────────────────────────────────────────────────
  function julianDay(when) { return when.getTime() / 86400000 + 2440587.5; }
  function centuriesJ2000(when) { return (julianDay(when) - 2451545.0) / 36525.0; }
  function daysJ2000(when) { return julianDay(when) - 2451545.0; }
  function wrap360(d) { return ((d % 360) + 360) % 360; }
  function wrap180(d) { return wrap360(d + 180) - 180; }

  // ── orbit → heliocentric ecliptic rectangular coordinates (AU) ──────────────────────────────
  function elementsAt(key, when) {
    var o = ORBITS[key]; if (!o) return null;
    var T = centuriesJ2000(when), e = o.el, r = o.rate;
    return {
      a: e[0] + r[0] * T, e: e[1] + r[1] * T, I: e[2] + r[2] * T,
      L: e[3] + r[3] * T, peri: e[4] + r[4] * T, node: e[5] + r[5] * T
    };
  }
  // Newton solve of M = E − e·sin E.
  function keplerE(M, e) {
    M = Math.atan2(Math.sin(M), Math.cos(M));
    var E = M;
    for (var i = 0; i < 60; i++) {
      var f = E - e * Math.sin(E) - M;
      if (Math.abs(f) < 1e-14) break;
      E -= f / (1 - e * Math.cos(E));
    }
    return E;
  }
  function heliocentricEcliptic(key, when) {
    var k = elementsAt(key, when); if (!k) return null;
    var argPeri = k.peri - k.node;                       // ω = ϖ − Ω
    var M = wrap180(k.L - k.peri) * D2R;
    var E = keplerE(M, k.e);
    // heliocentric coordinates in the orbital plane
    var xp = k.a * (Math.cos(E) - k.e);
    var yp = k.a * Math.sqrt(1 - k.e * k.e) * Math.sin(E);
    var cw = Math.cos(argPeri * D2R), sw = Math.sin(argPeri * D2R);
    var co = Math.cos(k.node * D2R), so = Math.sin(k.node * D2R);
    var ci = Math.cos(k.I * D2R), si = Math.sin(k.I * D2R);
    var xe = xp * cw - yp * sw, ye = xp * sw + yp * cw;   // rotate by ω in the orbital plane
    return {                                             // then by I about x, then by Ω about z
      x: xe * co - ye * ci * so,
      y: xe * so + ye * ci * co,
      z: ye * si,
      r: Math.hypot(xp, yp),                             // heliocentric distance, AU
      trueAnomDeg: Math.atan2(yp, xp) * R2D
    };
  }
  // Ecliptic → equatorial (ICRF-aligned), rotation about x by the obliquity.
  function eclipticToEquatorial(v) {
    var e = OBLIQ_J2000 * D2R, c = Math.cos(e), s = Math.sin(e);
    return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
  }
  // Geocentric vector to a planet (AU, equatorial) + what an observer actually measures.
  function geocentric(key, when) {
    if (key === 'sun') {
      var es = heliocentricEcliptic('earth', when);
      var sv = eclipticToEquatorial({ x: -es.x, y: -es.y, z: -es.z });
      return finish(sv, 'sun', when, es.r);
    }
    // You cannot observe Earth from Earth: the geocentric vector is identically zero, and RA/Dec/
    // angular diameter are undefined (they came out NaN, which the verifier caught). Say so instead.
    if (key === 'earth') return null;
    var p = heliocentricEcliptic(key, when), e2 = heliocentricEcliptic('earth', when);
    if (!p || !e2) return null;
    var g = eclipticToEquatorial({ x: p.x - e2.x, y: p.y - e2.y, z: p.z - e2.z });
    return finish(g, key, when, p.r);
  }
  function finish(g, key, when, helioR) {
    var d = Math.hypot(g.x, g.y, g.z);                   // geocentric distance, AU
    var b = BODIES[key];
    var angDiamDeg = 2 * Math.atan(b.radiusKm / (d * AU_KM)) * R2D;
    return {
      key: key, name: b.name, designation: b.designation,
      x: g.x, y: g.y, z: g.z,                            // equatorial rectangular, AU
      distAU: d, distKm: d * AU_KM, helioAU: helioR,
      raDeg: wrap360(Math.atan2(g.y, g.x) * R2D),
      decDeg: Math.asin(g.z / d) * R2D,
      angDiamDeg: angDiamDeg, angDiamArcsec: angDiamDeg * 3600,
      phase: phaseFraction(key, when)
    };
  }
  // Illuminated fraction — why Venus is a crescent. Uses the Sun–planet–Earth angle.
  function phaseFraction(key, when) {
    if (key === 'sun') return 1;
    var p = heliocentricEcliptic(key, when), e = heliocentricEcliptic('earth', when);
    if (!p || !e) return 1;
    var r = p.r, R = e.r;                                 // planet–Sun, Earth–Sun
    var dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z;
    var D = Math.hypot(dx, dy, dz);                       // planet–Earth
    var cosI = (r * r + D * D - R * R) / (2 * r * D);     // phase angle at the planet
    cosI = Math.max(-1, Math.min(1, cosI));
    return (1 + cosI) / 2;
  }

  // ── ROTATION, the official way ──────────────────────────────────────────────────────────────
  // W is the angle from the body's ascending node on the ICRF equator to its prime meridian.
  function primeMeridianDeg(key, when) {
    var b = BODIES[key]; if (!b) return null;
    return wrap360(b.W0 + b.wDot * daysJ2000(when));
  }
  // Sidereal rotation period in hours, straight from Ẇ (sign = spin direction).
  function rotationPeriodHours(key) {
    var b = BODIES[key]; if (!b || !b.wDot) return null;
    return 360 / Math.abs(b.wDot) * 24;
  }
  function isRetrograde(key) { return !!BODIES[key] && BODIES[key].wDot < 0; }
  // The IAU north-pole unit vector in equatorial coordinates.
  // NOTE THE CONVENTION: the IAU defines a planet's north pole by POSITION — the pole lying on the
  // north side of the invariable plane — NOT by the right-hand rule of its rotation. For a retrograde
  // rotator the body therefore spins CLOCKWISE about this vector, so the right-hand spin axis is the
  // NEGATIVE of it. Conflating the two is what made this file first report Venus as 2.64° tilted
  // (instead of 177.36°) and Uranus as 82.23° (instead of 97.77°) — both exactly 180° − truth.
  function poleVector(key) {
    var b = BODIES[key]; if (!b) return null;
    var a = b.pole[0] * D2R, d = b.pole[1] * D2R, cd = Math.cos(d);
    return { x: cd * Math.cos(a), y: cd * Math.sin(a), z: Math.sin(d) };
  }
  // The RIGHT-HAND rotation axis: the IAU pole for a prograde body, its negation for a retrograde one.
  // This is the vector a renderer must spin about, and the one obliquity is measured from.
  function spinAxis(key) {
    var p = poleVector(key); if (!p) return null;
    return isRetrograde(key) ? { x: -p.x, y: -p.y, z: -p.z } : p;
  }
  // Obliquity = angle between the spin axis and the ORBIT normal. Uranus ≈ 98°, Venus ≈ 177°.
  function obliquityDeg(key, when) {
    var pv = spinAxis(key); if (!pv) return null;
    var n = orbitNormal(key === 'sun' ? 'earth' : key, when || new Date(2000, 0, 1));
    if (!n) return null;
    var dot = pv.x * n.x + pv.y * n.y + pv.z * n.z;
    return Math.acos(Math.max(-1, Math.min(1, dot))) * R2D;
  }
  // Orbit-plane normal, in the same equatorial frame as the poles.
  function orbitNormal(key, when) {
    var k = elementsAt(key, when || new Date(Date.UTC(2000, 0, 1, 12))); if (!k) return null;
    var I = k.I * D2R, O = k.node * D2R;
    // normal of a plane inclined I, ascending node Ω, in ECLIPTIC coordinates
    var n = { x: Math.sin(I) * Math.sin(O), y: -Math.sin(I) * Math.cos(O), z: Math.cos(I) };
    return eclipticToEquatorial(n);
  }
  // Sidereal orbital period from Kepler's third law: T² = a³ (years, AU) for a solar orbit.
  function orbitalPeriodDays(key, when) {
    var k = elementsAt(key, when || new Date(Date.UTC(2000, 0, 1, 12))); if (!k) return null;
    return Math.pow(k.a, 1.5) * 365.256363004;
  }

  var api = {
    AU_KM: AU_KM, OBLIQ_J2000: OBLIQ_J2000, ORDER: ORDER, BODIES: BODIES, ORBITS: ORBITS,
    julianDay: julianDay, daysJ2000: daysJ2000, centuriesJ2000: centuriesJ2000,
    elementsAt: elementsAt, keplerE: keplerE,
    heliocentricEcliptic: heliocentricEcliptic, eclipticToEquatorial: eclipticToEquatorial,
    geocentric: geocentric, phaseFraction: phaseFraction,
    primeMeridianDeg: primeMeridianDeg, rotationPeriodHours: rotationPeriodHours,
    isRetrograde: isRetrograde, poleVector: poleVector, spinAxis: spinAxis, obliquityDeg: obliquityDeg,
    orbitNormal: orbitNormal, orbitalPeriodDays: orbitalPeriodDays,
    // one honest line for a HUD
    caption: function () {
      return '8 IAU planets + the Sun · orbits: JPL approximate elements (not the DE ephemeris) · '
        + 'rotation: IAU WGCCRE pole + prime meridian';
    }
  };
  return api;
});
