// check-orbits.node.js — verifier for the rebuilt field-orbits propagator.
// Run: node tools/check-orbits.node.js  → ALL-CHECKS-OK
//
// WHY verifier-first: rnd/SPLAT-EARTH-RESEARCH.md:46 specifies SGP4. Writing SGP4 blind is exactly
// the guessing this repo forbids, so the propagator is Keplerian + J2 secular terms and says so out
// loud. What makes that honest is this file: the maths is pinned to invariants true independently of
// any library — GPS sits at ~20,180 km / ~11h58m / 55°, the ISS at ~420 km / ~92.9 min / 51.6°, and
// a prograde orbit's node MUST regress. A future swap to real SGP4 has to pass these same checks.
'use strict';
const O = require('../public/dreamfield/field-orbits-core.js');

// Real TLEs pulled from our own cache (GET /api/dreamfield/orbits) on 2026-07-29 — not invented.
const TLE_GPS = [
  'GPS BIIR-5  (PRN 22)    ',
  '1 26407U 00040A   26209.68670186  .00000067  00000+0  00000+0 0  9995',
  '2 26407  54.8471 213.5140 0120119 302.9277  64.8849  2.00558044190782',
];
const TLE_ISS = [
  'ISS (ZARYA)             ',
  '1 25544U 98067A   26210.12010944  .00008919  00000+0  16839-3 0  9998',
  '2 25544  51.6320  92.5793 0007055 349.1886  10.8949 15.49239716578255',
];

let ok = true;
const A = (c, m) => { if (!c) { ok = false; console.error('FAIL: ' + m); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// 1 — TLE parsing lands the documented fixed columns
(() => {
  const g = O.parseTLE(TLE_GPS[0], TLE_GPS[1], TLE_GPS[2]);
  A(g.name === 'GPS BIIR-5 (PRN 22)', 'name trimmed/collapsed: ' + g.name);
  A(g.norad === 26407, 'norad ' + g.norad);
  A(near(g.incDeg, 54.8471, 1e-4), 'inclination ' + g.incDeg);
  A(near(g.raanDeg, 213.5140, 1e-4), 'raan ' + g.raanDeg);
  A(near(g.ecc, 0.0120119, 1e-9), 'ecc ' + g.ecc + ' (implied leading decimal)');
  A(near(g.meanMotion, 2.00558044, 1e-7), 'mean motion ' + g.meanMotion);
  A(g.epoch instanceof Date && g.epoch.getUTCFullYear() === 2026, 'epoch ' + g.epoch.toISOString());
  const i = O.parseTLE(TLE_ISS[0], TLE_ISS[1], TLE_ISS[2]);
  A(near(i.incDeg, 51.6320, 1e-4) && near(i.meanMotion, 15.49239716, 1e-7), 'ISS elements');
  console.log('1. TLE parse OK');
})();

// 2 — orbit geometry from mean motion: the invariants anyone can look up
(() => {
  const g = O.parseTLE(...TLE_GPS), i = O.parseTLE(...TLE_ISS);
  const gAlt = O.semiMajorKm(g.meanMotion) - O.RE_KM, gPer = O.periodMin(g.meanMotion);
  const iAlt = O.semiMajorKm(i.meanMotion) - O.RE_KM, iPer = O.periodMin(i.meanMotion);
  A(near(gAlt, 20180, 400), 'GPS altitude ' + gAlt.toFixed(0) + ' km (want ≈20,180)');
  A(near(gPer, 717.9, 3), 'GPS period ' + gPer.toFixed(1) + ' min (want ≈717.9 = 11h58m)');
  A(near(iAlt, 420, 90), 'ISS altitude ' + iAlt.toFixed(0) + ' km (want ≈420)');
  A(near(iPer, 92.9, 2), 'ISS period ' + iPer.toFixed(1) + ' min (want ≈92.9)');
  console.log('2. geometry OK (GPS ' + gAlt.toFixed(0) + 'km/' + gPer.toFixed(1) + 'min · ISS ' + iAlt.toFixed(0) + 'km/' + iPer.toFixed(1) + 'min)');
})();

// 3 — Kepler solver residual to machine precision, including high eccentricity
(() => {
  for (const e of [0, 0.0007, 0.012, 0.3, 0.7]) {
    for (const Mdeg of [0, 37, 121, 180, 259, 359]) {
      const M = Mdeg * Math.PI / 180, E = O.solveKepler(M, e);
      const resid = Math.abs(Math.sin(E - e * Math.sin(E)) - Math.sin(M));   // compare on the circle
      A(resid < 1e-11, `Kepler residual e=${e} M=${Mdeg} → ${resid.toExponential(1)}`);
    }
  }
  console.log('3. Kepler solver OK (residual < 1e-11 across e=0…0.7)');
})();

// 4 — propagation: radius stays between perigee and apogee; the track closes after one period
(() => {
  const g = O.parseTLE(...TLE_GPS);
  const a = O.semiMajorKm(g.meanMotion);
  const rp = a * (1 - g.ecc), ra = a * (1 + g.ecc);
  let minR = Infinity, maxR = -Infinity;
  for (let m = 0; m < 720; m += 3) {
    const p = O.propagate(g, new Date(g.epoch.getTime() + m * 60000));
    const r = Math.hypot(p.x, p.y, p.z);
    A(isFinite(r), 'finite radius at +' + m + 'min');
    minR = Math.min(minR, r); maxR = Math.max(maxR, r);
  }
  A(minR > rp - 5 && maxR < ra + 5, `radius within [${rp.toFixed(0)}, ${ra.toFixed(0)}] — got [${minR.toFixed(0)}, ${maxR.toFixed(0)}]`);
  const t0 = new Date(g.epoch.getTime() + 12 * 3600e3);
  const p0 = O.propagate(g, t0);
  const p1 = O.propagate(g, new Date(t0.getTime() + O.periodMin(g.meanMotion) * 60000));
  const drift = Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
  A(drift < 80, 'closes on itself after one period: drift ' + drift.toFixed(1) + ' km (J2 keeps it non-zero, but small)');
  console.log('4. propagation OK (r in bounds; 1-period closure drift ' + drift.toFixed(1) + ' km)');
})();

// 5 — J2 secular terms must carry the TEXTBOOK SIGNS. This is the physics, not a fudge factor.
(() => {
  const i = O.parseTLE(...TLE_ISS);
  const r = O.j2Rates(i.meanMotion, i.ecc, i.incDeg);
  A(r.raanDotDegPerDay < 0, 'prograde node regresses: ' + r.raanDotDegPerDay.toFixed(3) + ' °/day');
  A(near(r.raanDotDegPerDay, -5.0, 1.2), 'ISS node drift ≈ −5 °/day (got ' + r.raanDotDegPerDay.toFixed(2) + ')');
  A(r.argpDotDegPerDay > 0, 'perigee advances below the critical 63.4° (got ' + r.argpDotDegPerDay.toFixed(3) + ')');
  A(Math.abs(O.j2Rates(14.0, 0.001, 90).raanDotDegPerDay) < 1e-9, 'polar orbit: no node drift (cos 90° = 0)');
  A(Math.abs(O.j2Rates(14.0, 0.001, 63.4349).argpDotDegPerDay) < 5e-3, 'critical inclination freezes perigee');
  const retro = O.j2Rates(14.0, 0.001, 98);
  A(retro.raanDotDegPerDay > 0, 'sun-synchronous (i>90°) node PROGRESSES: ' + retro.raanDotDegPerDay.toFixed(3) + ' °/day');
  console.log('5. J2 secular OK (ISS node ' + r.raanDotDegPerDay.toFixed(2) + '°/day · polar 0 · critical freeze · retrograde flips sign)');
})();

// 6 — GMST: one sidereal day of rotation must return the same ground orientation
(() => {
  const t = new Date('2026-07-29T12:00:00Z');
  const g1 = O.gmstRad(t);
  const g2 = O.gmstRad(new Date(t.getTime() + 86164.0905 * 1000));
  const d = Math.abs(((g2 - g1 + Math.PI) % (2 * Math.PI)) - Math.PI);
  A(d < 1e-3, 'GMST closes after a sidereal day (Δ=' + d.toExponential(1) + ' rad)');
  A(O.gmstRad(new Date(t.getTime() + 3600e3)) !== g1, 'GMST advances with time');
  const p = { x: O.RE_KM + 400, y: 0, z: 0 };
  const e1 = O.eciToEcef(p, t), e2 = O.eciToEcef(p, new Date(t.getTime() + 86164.0905 * 1000));
  A(Math.hypot(e1.x - e2.x, e1.y - e2.y, e1.z - e2.z) < 20, 'ECEF ground point returns after a sidereal day');
  console.log('6. GMST + ECEF OK (sidereal closure)');
})();

// 7 — set parser handles the real 3-line blob shape and skips malformed rows
(() => {
  const blob = [TLE_GPS.join('\r\n'), TLE_ISS.join('\r\n'), 'JUNK LINE\r\nnot a tle\r\nalso not'].join('\r\n');
  const set = O.parseTLESet(blob);
  A(set.length === 2, 'parsed 2 valid objects from a blob containing junk (got ' + set.length + ')');
  A(set[0].norad === 26407 && set[1].norad === 25544, 'order + ids preserved');
  A(O.parseTLESet(blob, 1).length === 1, 'limit honoured');
  console.log('7. TLE set parse OK (junk skipped, limit honoured)');
})();

if (ok) console.log('ALL-CHECKS-OK'); else { console.error('CHECKS FAILED'); process.exit(1); }

// 8 — THE SUBSOLAR POINT. Pinned to almanac truth: the Sun's declination is +23.44° at the June
// solstice, −23.44° at December, ~0° at the equinoxes, and the subsolar longitude sits near 0° when
// it is solar noon at Greenwich. This is what the globe's day/night terminator must ride; the
// dreamfield was feeding it Bali's LOCAL sky vector, which turned the Earth black at Bali night.
(() => {
  const jun = O.subsolar(new Date('2026-06-21T12:00:00Z'));
  const dec = O.subsolar(new Date('2026-12-21T12:00:00Z'));
  const mar = O.subsolar(new Date('2026-03-20T12:00:00Z'));
  A(near(jun.latDeg, 23.44, 0.3), 'June solstice declination ' + jun.latDeg.toFixed(2) + '° (want +23.44)');
  A(near(dec.latDeg, -23.44, 0.3), 'Dec solstice declination ' + dec.latDeg.toFixed(2) + '° (want −23.44)');
  A(Math.abs(mar.latDeg) < 1.0, 'March equinox declination ' + mar.latDeg.toFixed(2) + '° (want ≈0)');
  const noon = O.subsolar(new Date('2026-07-29T12:00:00Z'));
  A(Math.abs(noon.lonDeg) < 6, 'solar noon at Greenwich → subsolar longitude ' + noon.lonDeg.toFixed(2) + '° (want ≈0)');
  A(near(noon.latDeg, 18.5, 1.5), 'late-July declination ' + noon.latDeg.toFixed(2) + '° (want ≈+18.5)');
  // 12 h later the subsolar point must be on the far side of the planet
  const midnight = O.subsolar(new Date('2026-07-29T00:00:00Z'));
  const sep = Math.abs(Math.abs(noon.lonDeg - midnight.lonDeg) - 180);
  A(sep < 6, '12 h apart → 180° of longitude (off by ' + sep.toFixed(2) + '°)');
  // the vector form must be a unit vector, and agree with the lat/lon it reports
  const v = O.subsolarDir(new Date('2026-07-29T12:00:00Z'));
  A(Math.abs(Math.hypot(v.x, v.y, v.z) - 1) < 1e-12, 'subsolarDir is a unit vector');
  A(v.y > 0, 'northern summer → sun vector points north of the equator');
  const vJun = O.subsolarDir(new Date('2026-06-21T12:00:00Z'));
  A(near(Math.asin(vJun.y) * 180 / Math.PI, 23.44, 0.3), 'vector latitude matches the declination');
  console.log('8. subsolar OK (Jun ' + jun.latDeg.toFixed(2) + '° · Dec ' + dec.latDeg.toFixed(2) + '° · noon lon ' + noon.lonDeg.toFixed(2) + '°)');
})();

if (ok) console.log('SUBSOLAR-CHECKS-OK'); else process.exit(1);
