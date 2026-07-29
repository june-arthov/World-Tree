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

console.log('');
console.log(checks + ' checks, ' + fails + ' failed');
if (fails === 0) console.log('ALL-CHECKS-OK');
else { console.error('PLANET-CHECKS-FAILED'); process.exit(1); }
