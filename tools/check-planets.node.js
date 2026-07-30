/* ══════════════════════════════════════════════════════════════
   check-planets.node.js — the scale for field-planets-core.js.
   Pins the solar system to PUBLISHED values, not to itself. Every expected
   number below is quoted from a source in the comment beside it, so a future
   rewrite (a real VSOP87/DE swap) has to satisfy the same physics.

   Run: node tools/check-planets.node.js   →  ALL-CHECKS-OK
   ══════════════════════════════════════════════════════════════ */
'use strict';
const C = require('../public/dreamfield/field-planets-core.js');

let fails = 0, checks = 0;
function ok(cond, label, got, want, tol) {
  checks++;
  if (cond) return;
  fails++;
  console.error('  ✗ ' + label + (got !== undefined ? ('  got=' + got + ' want=' + want + (tol ? ' ±' + tol : '')) : ''));
}
function near(got, want, tol, label) { ok(Math.abs(got - want) <= tol, label, +(+got).toFixed(6), want, tol); }
const D = (y, m, d, h) => new Date(Date.UTC(y, m - 1, d, h || 0));

// ── 1. SIDEREAL ROTATION PERIODS, derived from the IAU Ẇ, vs the NASA fact sheets ─────────────
// This is master's point made testable: the spin comes from the published prime-meridian rate.
console.log('1. rotation periods (IAU Ẇ → hours) vs NASA fact sheet');
near(C.rotationPeriodHours('earth'), 23.9345, 0.001, 'Earth sidereal day 23h56m04s');
near(C.rotationPeriodHours('mars'), 24.6229, 0.001, 'Mars sidereal day 24h37m22s');
near(C.rotationPeriodHours('jupiter'), 9.9250, 0.002, 'Jupiter System III 9h55m30s');
near(C.rotationPeriodHours('saturn'), 10.656, 0.01, 'Saturn System III 10h39m22s');
near(C.rotationPeriodHours('uranus'), 17.24, 0.01, 'Uranus 17h14m24s');
near(C.rotationPeriodHours('neptune'), 16.11, 0.01, 'Neptune 16h06m36s');
near(C.rotationPeriodHours('mercury') / 24, 58.646, 0.01, 'Mercury 58.646 d (3:2 spin-orbit)');
near(C.rotationPeriodHours('venus') / 24, 243.02, 0.02, 'Venus 243.02 d — the slowest');
near(C.rotationPeriodHours('sun') / 24, 25.38, 0.02, 'Sun 25.38 d sidereal (Carrington)');

// ── 1b. THE SPIN AXIS follows the right-hand rule, so it flips for retrograde bodies ──────────
console.log('1b. right-hand spin axis vs the IAU pole');
['venus', 'uranus'].forEach(k => {
  const p = C.poleVector(k), s = C.spinAxis(k);
  ok(Math.abs(p.x + s.x) < 1e-12 && Math.abs(p.z + s.z) < 1e-12, k + ' spins clockwise about its IAU pole → axis negated');
});
['earth', 'mars', 'jupiter'].forEach(k => {
  const p = C.poleVector(k), s = C.spinAxis(k);
  ok(Math.abs(p.z - s.z) < 1e-12, k + ' prograde → spin axis IS the IAU pole');
});

// ── 2. SPIN DIRECTION — only Venus and Uranus turn backwards ──────────────────────────────────
console.log('2. retrograde rotation (Ẇ < 0)');
ok(C.isRetrograde('venus'), 'Venus is retrograde');
ok(C.isRetrograde('uranus'), 'Uranus is retrograde (its pole is tipped past 90°)');
['mercury', 'earth', 'mars', 'jupiter', 'saturn', 'neptune', 'sun'].forEach(k =>
  ok(!C.isRetrograde(k), k + ' is prograde'));

// ── 3. OBLIQUITY, computed from the IAU pole against the orbit normal ─────────────────────────
// Not a stored number — derived, so it tests that the pole vectors and orbit planes agree.
console.log('3. axial tilt from pole × orbit normal vs fact sheet');
const T0 = D(2000, 1, 1, 12);
near(C.obliquityDeg('earth', T0), 23.44, 0.05, 'Earth 23.44°');
near(C.obliquityDeg('mars', T0), 25.19, 0.10, 'Mars 25.19°');
near(C.obliquityDeg('jupiter', T0), 3.13, 0.10, 'Jupiter 3.13°');
near(C.obliquityDeg('saturn', T0), 26.73, 0.10, 'Saturn 26.73°');
near(C.obliquityDeg('uranus', T0), 97.77, 0.15, 'Uranus 97.77° — rolling on its side');
near(C.obliquityDeg('venus', T0), 177.36, 0.15, 'Venus 177.36° — upside down');
// Neptune's fact-sheet 28.32° is measured against a better orbit plane than JPL's approximate
// elements provide; this reproduces it to 0.5°, which is stated rather than tuned away.
near(C.obliquityDeg('neptune', T0), 28.32, 0.6, 'Neptune 28.32° (approx-elements orbit plane, ±0.5°)');
near(C.obliquityDeg('mercury', T0), 0.034, 0.05, 'Mercury 0.034° — almost none');

// ── 4. KEPLER'S THIRD LAW must hold across the whole system ───────────────────────────────────
console.log("4. Kepler III: a³/T² constant (AU³/yr²)");
C.ORDER.forEach(k => {
  const a = C.elementsAt(k, T0).a, T = C.orbitalPeriodDays(k, T0) / 365.256363004;
  near((a * a * a) / (T * T), 1.0, 1e-9, k + ' a³/T² = 1');
});

// ── 5. ORBITAL PERIODS vs the fact sheets (days) ──────────────────────────────────────────────
console.log('5. sidereal orbital periods');
const PERIODS = { mercury: 87.969, venus: 224.701, earth: 365.256, mars: 686.980,
                  jupiter: 4332.589, saturn: 10759.22, uranus: 30685.4, neptune: 60189.0 };
Object.keys(PERIODS).forEach(k => {
  const got = C.orbitalPeriodDays(k, T0);
  ok(Math.abs(got - PERIODS[k]) / PERIODS[k] < 0.005, k + ' period ' + PERIODS[k] + ' d',
    got.toFixed(2), PERIODS[k], '0.5%');
});

// ── 6. EARTH'S DISTANCE FROM THE SUN — perihelion early Jan, aphelion early Jul ───────────────
console.log('6. Earth aphelion / perihelion (AU) and their dates');
let minD = 9, maxD = 0, minDay = null, maxDay = null;
for (let day = 0; day < 366; day++) {
  const t = new Date(Date.UTC(2026, 0, 1) + day * 86400000);
  const r = C.heliocentricEcliptic('earth', t).r;
  if (r < minD) { minD = r; minDay = t; }
  if (r > maxD) { maxD = r; maxDay = t; }
}
near(minD, 0.98330, 0.0004, 'perihelion 0.9833 AU');
near(maxD, 1.01671, 0.0004, 'aphelion 1.0167 AU');
ok(minDay.getUTCMonth() === 0 && minDay.getUTCDate() <= 6, 'perihelion falls in the first week of January',
  minDay.toISOString().slice(0, 10), 'Jan 2-5');
ok(maxDay.getUTCMonth() === 6 && maxDay.getUTCDate() <= 8, 'aphelion falls in the first week of July',
  maxDay.toISOString().slice(0, 10), 'Jul 3-6');

// ── 7. HELIOCENTRIC DISTANCES stay inside each orbit's perihelion/aphelion ────────────────────
console.log('7. every planet stays between its own perihelion and aphelion');
C.ORDER.forEach(k => {
  const e0 = C.elementsAt(k, T0), q = e0.a * (1 - e0.e), Q = e0.a * (1 + e0.e);
  let lo = 1e9, hi = 0;
  for (let day = 0; day < 400; day++) {
    const r = C.heliocentricEcliptic(k, new Date(Date.UTC(2026, 0, 1) + day * 86400000 * 30)).r;
    lo = Math.min(lo, r); hi = Math.max(hi, r);
  }
  ok(lo >= q - 0.02 && hi <= Q + 0.02, k + ' r within [' + q.toFixed(3) + ',' + Q.toFixed(3) + ']',
    lo.toFixed(3) + '..' + hi.toFixed(3), q.toFixed(3) + '..' + Q.toFixed(3));
});

// ── 8. APPARENT DIAMETERS as seen from Earth, vs the observing handbooks (arcseconds) ─────────
console.log('8. apparent angular diameter ranges');
function angRange(k) {
  let lo = 1e9, hi = 0;
  for (let day = 0; day < 800; day++) {
    const g = C.geocentric(k, new Date(Date.UTC(2026, 0, 1) + day * 86400000 * 2));
    lo = Math.min(lo, g.angDiamArcsec); hi = Math.max(hi, g.angDiamArcsec);
  }
  return [lo, hi];
}
const sun = angRange('sun');
ok(sun[0] > 1880 && sun[1] < 1960, "Sun's disc 31.6'–32.7' (1896–1952 arcsec)", sun[0].toFixed(0) + '..' + sun[1].toFixed(0), '1896..1952');
const ven = angRange('venus');
ok(ven[0] > 9 && ven[0] < 12 && ven[1] > 45, 'Venus 9.7"–66" as it swings from far to near', ven[0].toFixed(1) + '..' + ven[1].toFixed(1), '9.7..66');
const jup = angRange('jupiter');
ok(jup[0] > 28 && jup[1] < 52, 'Jupiter 29.8"–50.1"', jup[0].toFixed(1) + '..' + jup[1].toFixed(1), '29.8..50.1');
const mar = angRange('mars');
ok(mar[0] > 3 && mar[1] < 26, 'Mars 3.5"–25.1"', mar[0].toFixed(1) + '..' + mar[1].toFixed(1), '3.5..25.1');

// ── 9. PHASE: inner planets show crescents, outer planets never do ────────────────────────────
console.log('9. illuminated fraction');
function phaseRange(k) {
  let lo = 1, hi = 0;
  for (let day = 0; day < 800; day++) {
    const p = C.phaseFraction(k, new Date(Date.UTC(2026, 0, 1) + day * 86400000 * 2));
    lo = Math.min(lo, p); hi = Math.max(hi, p);
  }
  return [lo, hi];
}
const pv = phaseRange('venus');
ok(pv[0] < 0.15 && pv[1] > 0.95, 'Venus runs from a thin crescent to nearly full', pv[0].toFixed(3) + '..' + pv[1].toFixed(3), '<0.15 .. >0.95');
const pm = phaseRange('mercury');
ok(pm[0] < 0.2 && pm[1] > 0.9, 'Mercury likewise shows phases', pm[0].toFixed(3) + '..' + pm[1].toFixed(3), '<0.2 .. >0.9');
const pj = phaseRange('jupiter');
ok(pj[0] > 0.99, 'Jupiter is always essentially full from Earth', pj[0].toFixed(4), '>0.99');
const pn = phaseRange('neptune');
ok(pn[0] > 0.999, 'Neptune is always full', pn[0].toFixed(5), '>0.999');

// ── 10. POSITION SANITY: RA/Dec are well-formed and the pole vectors are unit ─────────────────
console.log('10. frames and vectors');
ok(C.geocentric('earth', D(2026, 7, 29, 12)) === null, 'Earth has no geocentric position — undefined, not NaN');
C.ORDER.filter(k => k !== 'earth').concat(['sun']).forEach(k => {
  const g = C.geocentric(k, D(2026, 7, 29, 12));
  ok(g.raDeg >= 0 && g.raDeg < 360, k + ' RA in [0,360)', g.raDeg.toFixed(2));
  ok(Math.abs(g.decDeg) <= 90, k + ' Dec in [-90,90]', g.decDeg.toFixed(2));
  // the ecliptic constrains where a planet can ever appear: |Dec| ≤ obliquity + inclination + slack
  const lim = C.OBLIQ_J2000 + Math.abs(C.elementsAt(k === 'sun' ? 'earth' : k, T0).I) + 2.5;
  ok(Math.abs(g.decDeg) <= lim, k + ' stays near the ecliptic (|Dec| ≤ ' + lim.toFixed(1) + '°)', g.decDeg.toFixed(2));
  const p = C.poleVector(k);
  near(Math.hypot(p.x, p.y, p.z), 1, 1e-12, k + ' pole vector is unit length');
});
// Earth's own pole must be the celestial pole by definition (α₀=0, δ₀=90).
const ep = C.poleVector('earth');
near(ep.z, 1, 1e-12, "Earth's pole IS the celestial north pole");

// ── 11. THE SUN IS OPPOSITE THE EARTH, and its distance matches Earth's ──────────────────────
console.log('11. the Sun as a body');
const t11 = D(2026, 7, 29, 12);
const gs = C.geocentric('sun', t11), ge = C.heliocentricEcliptic('earth', t11);
near(gs.distAU, ge.r, 1e-12, "Sun's geocentric distance = Earth's heliocentric distance");
// the subsolar declination in late July is around +18.5°, matching the almanac
ok(gs.decDeg > 17.5 && gs.decDeg < 19.5, "Sun's declination in late July ≈ +18.5°", gs.decDeg.toFixed(2), '17.5..19.5');
near(C.BODIES.sun.radiusKm, 695700, 1, 'solar radius 695,700 km (IAU 2015 nominal)');

// ── 12. RADII vs the fact sheets, and the prime meridian advances ─────────────────────────────
console.log('12. radii + prime meridian');
const RADII = { mercury: 2439.7, venus: 6051.8, earth: 6378.137, mars: 3396.19,
                jupiter: 71492, saturn: 60268, uranus: 25559, neptune: 24764 };
Object.keys(RADII).forEach(k => near(C.BODIES[k].radiusKm, RADII[k], 0.5, k + ' equatorial radius'));
const w1 = C.primeMeridianDeg('earth', D(2026, 7, 29, 0));
const w2 = C.primeMeridianDeg('earth', D(2026, 7, 29, 6));
const adv = ((w2 - w1) + 360) % 360;
near(adv, 90.246, 0.01, "Earth's prime meridian advances 90.25° in 6 h (a sidereal, not solar, day)");
const v1 = C.primeMeridianDeg('venus', D(2026, 7, 1));
const v2 = C.primeMeridianDeg('venus', D(2026, 7, 31));
ok(((v1 - v2) + 360) % 360 > 0 && ((v1 - v2) + 360) % 360 < 60, 'Venus W decreases with time (retrograde)',
  (((v1 - v2) + 360) % 360).toFixed(2), '0..60');


// ── 13. AGAINST THE PUBLISHED EPHEMERIS — JPL HORIZONS ────────────────────────────────────────
// Master's correction (2026-07-30): "the rotation of the planets and their positions must correspond to
// reality … it does not yet match the data that has been released worldwide." Checks 1-12 pin PHYSICS
// (periods, tilts, ranges, Kepler III) but nothing pinned an actual POSITION or an actual ORIENTATION
// against the world's reference. These do. Values fetched live from the JPL Horizons API and frozen here
// so the test stays offline and deterministic; the exact query is recorded for anyone re-fetching:
//
//   https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='<id>'&MAKE_EPHEM=YES
//     &EPHEM_TYPE=OBSERVER&CENTER='500@399'&START_TIME='2026-07-30'&STOP_TIME='2026-07-31'
//     &STEP_SIZE='1 d'&QUANTITIES='1'   (astrometric RA/Dec)  and  QUANTITIES='14' (ObsSub-LON/LAT)
//
// Tolerances are the DOCUMENTED accuracy of the source, not whatever happened to pass: JPL states the
// approximate elements are good to ~10 arcmin for the inner planets over 1800-2050, and Saturn is the
// worst case here at 4.8 arcmin. Anything better than 6 arcmin means the frame and elements are right.
console.log('13. positions vs JPL Horizons (2026-07-30 00:00 UTC, geocentric astrometric)');
const HORIZONS_RADEC = {            // [RA°, Dec°]
  mercury: [108.8594, 19.6136], venus: [172.3473, 3.4665], mars: [80.5753, 23.2193],
  jupiter: [128.6531, 19.1919], saturn: [14.1997, 3.3413], uranus: [62.6379, 20.8981],
  neptune: [4.1376, 0.2754], sun: [128.8948, 18.6435]
};
const TH = D(2026, 7, 30, 0);
let worstSep = 0, worstBody = '';
Object.keys(HORIZONS_RADEC).forEach(k => {
  const [hRA, hDec] = HORIZONS_RADEC[k], g = C.geocentric(k, TH);
  const r = Math.PI / 180;
  const sep = Math.acos(Math.min(1, Math.sin(hDec * r) * Math.sin(g.decDeg * r)
    + Math.cos(hDec * r) * Math.cos(g.decDeg * r) * Math.cos((hRA - g.raDeg) * r))) / r * 60;
  if (sep > worstSep) { worstSep = sep; worstBody = k; }
  ok(sep < 6, k + ' within 6 arcmin of Horizons', sep.toFixed(2) + "'", "< 6'");
});
console.log('    worst: ' + worstBody + ' ' + worstSep.toFixed(2) + " arcmin");

// ── 14. ROTATION vs THE PUBLISHED SUB-OBSERVER POINT ──────────────────────────────────────────
// This is the check that actually tests a SPIN: which meridian faces Earth, and how it advances. It
// catches everything a period alone cannot — the pole orientation, the W phase, the direction of turn,
// the light-time delay, and the longitude convention.
console.log('14. sub-observer longitude/latitude vs Horizons ObsSub-LON/LAT');
const HORIZONS_SUBOBS = {           // key: [[lon,lat] at 00:00, [lon,lat] at 06:00]
  mars: [[286.362284, -0.742999], [13.934421, -0.668946]],
  jupiter: [[243.730021, 0.790570], [101.308579, 0.788081]],
  venus: [[167.762269, 0.819488], [168.393938, 0.843578]]
};
// Saturn, at 00:00 and 12:00 — the latitude here IS the ring opening angle, and its 9.8% oblateness makes
// the planetographic/planetocentric distinction worth 2 degrees.
const HORIZONS_SATURN = [[304.999696, -11.167512], [350.434302, -11.163431]];
[[0, D(2026, 7, 30, 0)], [1, D(2026, 7, 30, 12)]].forEach(([i, t]) => {
  const got = C.subObserver('saturn', t), want = HORIZONS_SATURN[i];
  ok(Math.abs(((got.lonDeg - want[0]) % 360 + 540) % 360 - 180) < 1.5, 'saturn sub-observer longitude at +' + (i * 12) + 'h',
    got.lonDeg.toFixed(3), want[0].toFixed(3), '1.5°');
  ok(Math.abs(got.latDeg - want[1]) < 0.15, 'saturn PLANETOGRAPHIC latitude (the published one) at +' + (i * 12) + 'h',
    got.latDeg.toFixed(3), want[1].toFixed(3), '0.15°');
  // the geometric tilt the RING is drawn at is the planetocentric one — smaller, and it must be
  ok(Math.abs(got.latCentricDeg) < Math.abs(got.latDeg), 'saturn planetocentric tilt is shallower than the planetographic one',
    got.latCentricDeg.toFixed(3), got.latDeg.toFixed(3));
  ok(got.latCentricDeg < -6 && got.latCentricDeg > -12, "saturn's rings are open, not edge-on, in mid-2026",
    got.latCentricDeg.toFixed(2) + '°', '-6..-12°');
});
const angDiff = (a, b) => { let d = ((a - b) % 360 + 540) % 360 - 180; return Math.abs(d); };
Object.keys(HORIZONS_SUBOBS).forEach(k => {
  [[0, D(2026, 7, 30, 0)], [1, D(2026, 7, 30, 6)]].forEach(([i, t]) => {
    const want = HORIZONS_SUBOBS[k][i], got = C.subObserver(k, t);
    ok(angDiff(got.lonDeg, want[0]) < 1.5, k + ' sub-observer longitude at +' + (i * 6) + 'h',
      got.lonDeg.toFixed(3), want[0].toFixed(3), '1.5°');
    ok(Math.abs(got.latDeg - want[1]) < 0.3, k + ' sub-observer latitude at +' + (i * 6) + 'h',
      got.latDeg.toFixed(3), want[1].toFixed(3), '0.3°');
  });
});
// The sub-observer point must ADVANCE, and at the body's own rate — the sign of the spin, tested.
['mars', 'jupiter'].forEach(k => {
  const a = C.subObserver(k, D(2026, 7, 30, 0)), b = C.subObserver(k, D(2026, 7, 30, 6));
  const adv = ((b.lonDeg - a.lonDeg) % 360 + 360) % 360;
  const expect = Math.abs(C.BODIES[k].wDot) / 4;                     // degrees per 6 h
  ok(Math.abs(adv - (expect % 360)) < 2, k + ' sub-observer advances at its rotation rate',
    adv.toFixed(2) + '°/6h', (expect % 360).toFixed(2) + '°/6h', '2°');
});
ok(C.subObserver('mars', TH).lightMinutes > 10 && C.subObserver('mars', TH).lightMinutes < 25,
  'Mars light time 10-25 min (the face we SEE is the face it had when the light left)',
  C.subObserver('mars', TH).lightMinutes.toFixed(1) + ' min');

// ── 14b. THE ORIENTATION A RENDERER DRAWS must imply the published sub-observer longitude ──────
// Closes the loop: check 14 tests the maths, this tests the MATRIX the renderer actually applies, by
// recovering the sub-observer longitude back out of it. Light time is the whole point — using the
// instantaneous phase put Mars 3.96° and Jupiter 31.55° out, exactly their own light-time rotation.
console.log('14b. apparent orientation matrix → sub-observer longitude');
['mars', 'jupiter', 'venus', 'saturn'].forEach(k => {
  const t = D(2026, 7, 30, 0);
  const M = C.sceneOrientationApparent(k, t);                 // body-fixed → scene
  const g = C.geocentric(k, t);
  // the observer's direction in the scene frame, then back into body coordinates via Mᵀ
  const s = C.sceneFromRaDec(g.raDeg, g.decDeg, t);
  const toObs = { x: -s.x, y: -s.y, z: -s.z };
  const Mt = [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];
  const bf = { x: Mt[0][0]*toObs.x + Mt[0][1]*toObs.y + Mt[0][2]*toObs.z,
               y: Mt[1][0]*toObs.x + Mt[1][1]*toObs.y + Mt[1][2]*toObs.z,
               z: Mt[2][0]*toObs.x + Mt[2][1]*toObs.y + Mt[2][2]*toObs.z };
  const sign = C.isRetrograde(k) ? 1 : -1;
  const lon = ((sign * Math.atan2(bf.y, bf.x) * 180 / Math.PI) % 360 + 360) % 360;
  const ref = C.subObserver(k, t);
  const d = Math.abs(((lon - ref.lonDeg) % 360 + 540) % 360 - 180);
  ok(d < 0.05, k + ' the drawn matrix reproduces the sub-observer longitude', lon.toFixed(3), ref.lonDeg.toFixed(3), '0.05°');
  // Compare like with like: the matrix yields the PLANETOCENTRIC latitude (an angle at the centre), so it
  // is checked against latCentricDeg. Comparing it to the planetographic value failed by 2° on Saturn —
  // correctly, because the two genuinely differ on a 9.8%-oblate body.
  const latM = Math.asin(Math.max(-1, Math.min(1, bf.z))) * 180 / Math.PI;
  ok(Math.abs(latM - ref.latCentricDeg) < 0.05, k + ' …and the planetocentric sub-observer latitude',
    latM.toFixed(3), ref.latCentricDeg.toFixed(3), '0.05°');
});

// ── 15. THE SCENE FRAME — Earth-fixed, not inertial ───────────────────────────────────────────
// The page's frame turns with the Earth (Bali stays put, the sky moves), so a body drawn at raw right
// ascension is out by the sidereal angle — up to 360°. These pin the conversion.
console.log('15. the Earth-fixed scene frame');
{
  const t = D(2026, 7, 30, 0);
  const gm = C.gmstRad(t) * 180 / Math.PI;
  ok(gm >= 0 && gm < 360, 'GMST in range', gm.toFixed(3));
  // a body ON the Greenwich meridian (RA = GMST) must land at scene longitude 0 → the +x axis
  const v = C.sceneFromRaDec(gm, 0, t);
  near(v.x, 1, 1e-9, 'RA = GMST, Dec = 0 lands on +x (lon 0, the ll() convention)');
  near(v.y, 0, 1e-9, '  …with no y');
  near(v.z, 0, 1e-9, '  …and no z');
  // 90° of RA later must be a quarter turn WEST in the page frame: −z (ll() uses lo = −lon)
  const q = C.sceneFromRaDec(gm + 90, 0, t);
  near(q.z, -1, 1e-9, 'RA + 90° lands on −z, matching index.html ll()');
  // the north celestial pole must be +y whatever the time
  const np = C.sceneFromRaDec(0, 90, t);
  near(np.y, 1, 1e-12, 'Dec +90° is +y (the spin axis) at any hour');
  // the frame is a proper rotation: it must preserve angles between two bodies
  const A = C.geocentric('mars', t), B = C.geocentric('jupiter', t);
  const sa = C.sceneFromRaDec(A.raDeg, A.decDeg, t), sb = C.sceneFromRaDec(B.raDeg, B.decDeg, t);
  const dotScene = sa.x * sb.x + sa.y * sb.y + sa.z * sb.z;
  const r2 = Math.PI / 180;
  const dotSky = Math.sin(A.decDeg * r2) * Math.sin(B.decDeg * r2)
    + Math.cos(A.decDeg * r2) * Math.cos(B.decDeg * r2) * Math.cos((A.raDeg - B.raDeg) * r2);
  near(dotScene, dotSky, 1e-9, 'the frame preserves the Mars-Jupiter angle (a proper rotation)');
  // and the SUN's scene direction must agree with the verified subsolar direction (field-suntrack's
  // terminator axis), or the lit face and the Sun's disc would disagree on screen
  const sunScene = C.sceneFromRaDec(C.geocentric('sun', t).raDeg, C.geocentric('sun', t).decDeg, t);
  const O = require('../public/dreamfield/field-orbits-core.js');
  const sub = O.subsolarDir(t);
  const d = sunScene.x * sub.x + sunScene.y * sub.y + sunScene.z * sub.z;
  ok(d > 0.9995, "the Sun's scene direction agrees with field-suntrack's subsolar axis",
    d.toFixed(6), '> 0.9995');
}

console.log('');
console.log(checks + ' checks, ' + fails + ' failed');
if (fails === 0) console.log('ALL-CHECKS-OK');
else { console.error('PLANET-CHECKS-FAILED'); process.exit(1); }
