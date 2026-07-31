/* ══════════════════════════════════════════════════════════════
   field-galaxy-core.js — THE GALAXY, and the ladder of scales.
   Pure maths and published constants for the rebuilt dreamfield: where the
   Milky Way's structure is, where the Sun sits inside it, what the Sun
   physically is, and how one scene can hold both a 100,000-light-year galaxy
   and a 696,000-kilometre star without either becoming a rounding error.

   Master's instruction (2026-07-30): clear the dreamfield, recreate the
   galaxy, and create the Sun first. This is the foundation for both.

   THE LADDER. A single set of world units cannot hold this range: the galaxy
   is 9.5e17 km across and the Sun is 1.4e6 km, a ratio of 7e11, while
   float32 depth precision runs out around 1e7. So the scene is built as
   NESTED FRAMES, each with its own unit, and the camera moves between them:

     GALAXY   1 unit = 100 light-years    → the Milky Way spans 1000 units
     SYSTEM   1 unit = 1 AU               → Neptune's orbit spans 60 units
     BODY     1 unit = 1000 km            → the Sun's radius is 696 units

   Nothing is faked by this: every frame states its unit, and a position in
   one converts exactly into another. It is the same approach Celestia and
   Space Engine take, for the same reason.

   SOURCES — every constant below is published; none are estimated:
   • R₀, Sun to the Galactic centre: 8.178 ± 0.026 kpc (GRAVITY Collab. 2019)
   • Sun's height above the plane: 20.8 ± 0.3 pc (Bennett & Bovy 2019)
   • Sgr A* mass: 4.297e6 M☉ (GRAVITY Collab. 2022)
   • circular velocity at R₀: 229 km/s (GRAVITY 2019); galactic year ~225 Myr
   • thin/thick disc scale heights: 300 pc / 900 pc; stellar disc ~100,000 ly
   • spiral pitch angle: ~13° (Vallée 2015), four major arms + the Orion spur
   • Solar radius 695,700 km, T_eff 5772 K, luminosity 3.828e26 W (IAU 2015
     nominal values), Carrington sidereal rotation 25.38 d
   • solar differential rotation: ω = 14.713 − 2.396 sin²φ − 1.787 sin⁴φ °/day
     (Snodgrass & Ulrich 1990)
   • solar limb darkening at 550 nm: I(μ)/I(1) = 1 − 0.93(1−μ) + 0.23(1−μ)²
     (Cox, Allen's Astrophysical Quantities) → the limb is 30% of centre

   Node self-test: `node public/dreamfield/field-galaxy-core.js`
   Full verifier:  `node tools/check-galaxy.node.js`
   ══════════════════════════════════════════════════════════════ */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FieldGalaxyCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var D2R = Math.PI / 180, R2D = 180 / Math.PI;

  // ── UNITS, exact ────────────────────────────────────────────────────────────────────────────
  var AU_KM = 149597870.7;                       // IAU 2012, exact by definition
  var LY_KM = 9.4607304725808e12;               // exact: c × Julian year
  var PC_KM = 3.0856775814913673e13;            // exact: AU / tan(1")
  var PC_LY = PC_KM / LY_KM;                    // 3.261563777…
  var PC_AU = PC_KM / AU_KM;                    // 206264.806…

  // ── THE LADDER ──────────────────────────────────────────────────────────────────────────────
  // km per scene unit at each level. Chosen so each level's contents land in the 1e0-1e4 range,
  // where float32 depth is comfortable.
  var FRAMES = {
    galaxy: { kmPerUnit: 100 * LY_KM, label: '1 unit = 100 ly' },
    system: { kmPerUnit: AU_KM,       label: '1 unit = 1 AU' },
    body:   { kmPerUnit: 1000,        label: '1 unit = 1000 km' },
    // The moon rung shares the body unit deliberately: 1000 km is the only scale at which a planet's
    // radius AND its moons' orbits are both the published numbers, so nothing there is magnified.
    local:  { kmPerUnit: 1000,        label: '1 unit = 1000 km · TRUE scale, no magnification' }
  };
  function kmPerUnit(frame) { var f = FRAMES[frame]; return f ? f.kmPerUnit : 1; }
  function toUnits(km, frame) { return km / kmPerUnit(frame); }
  function toKm(units, frame) { return units * kmPerUnit(frame); }
  // Convert a length between frames without going through a lossy intermediate.
  function convert(value, fromFrame, toFrame) { return value * (kmPerUnit(fromFrame) / kmPerUnit(toFrame)); }

  // ── THE MILKY WAY ───────────────────────────────────────────────────────────────────────────
  var GALAXY = {
    name: 'Milky Way',
    type: 'SBbc barred spiral',
    discDiameterLy: 100000,        // stellar disc, the conventional figure
    thinDiscScaleHeightPc: 300,
    thickDiscScaleHeightPc: 900,
    bulgeRadiusPc: 2000,
    barLengthPc: 4500,             // half-length of the bar, ~4.5 kpc
    barAngleDeg: 25,               // bar's angle to the Sun-centre line
    armCount: 4,
    pitchDeg: 13,                  // Vallée 2015
    R0Pc: 8178,                    // GRAVITY Collaboration 2019: 8.178 kpc
    R0PcError: 26,
    sunHeightPc: 20.8,             // Bennett & Bovy 2019, above the plane
    vCircKmS: 229,                 // circular velocity at R0
    galacticYearMyr: 225,
    sgrAMassSolar: 4.297e6         // GRAVITY Collaboration 2022
  };
  // The four major arms plus the local spur. phi0 = the arm's reference angle, in the galactic
  // plane, measured from the Sun-centre line; radii in parsecs at that reference.
  var ARMS = [
    { name: 'Norma-Outer',        phi0Deg: 18,  rRefPc: 4600 },
    { name: 'Scutum-Centaurus',   phi0Deg: 108, rRefPc: 4600 },
    { name: 'Sagittarius-Carina', phi0Deg: 198, rRefPc: 4600 },
    { name: 'Perseus',            phi0Deg: 288, rRefPc: 4600 },
    { name: 'Orion Spur',         phi0Deg: 250, rRefPc: 8000, spur: true }
  ];

  // A logarithmic spiral is the shape a real arm follows: r = rRef · e^(θ tan i).
  // Returns the galactocentric radius, in parsecs, at a given angle along the arm.
  function armRadiusPc(arm, thetaDeg, pitchDeg) {
    var i = (pitchDeg == null ? GALAXY.pitchDeg : pitchDeg) * D2R;
    return arm.rRefPc * Math.exp((thetaDeg * D2R) * Math.tan(i));
  }
  // The Sun's position in galactocentric cartesian parsecs: x toward the Galactic centre is the
  // conventional sign choice, so the Sun sits at −R₀ with the centre at the origin, lifted by z₀.
  function sunGalactocentricPc() {
    return { x: -GALAXY.R0Pc, y: 0, z: GALAXY.sunHeightPc };
  }
  // Galactic (l, b) + distance → galactocentric parsecs. This is how a real catalogue entry lands.
  function galacticToGalactocentricPc(lDeg, bDeg, distPc) {
    var l = lDeg * D2R, b = bDeg * D2R, s = sunGalactocentricPc();
    return {
      x: s.x + distPc * Math.cos(b) * Math.cos(l),
      y: s.y + distPc * Math.cos(b) * Math.sin(l),
      z: s.z + distPc * Math.sin(b)
    };
  }
  // How long one galactic orbit takes, from the circular velocity and R₀ — a derived cross-check
  // on two independently published numbers.
  function galacticYearMyrFromKinematics() {
    var circumferenceKm = 2 * Math.PI * GALAXY.R0Pc * PC_KM;
    var seconds = circumferenceKm / GALAXY.vCircKmS;
    return seconds / (1e6 * 365.25 * 86400);
  }

  // ── THE SUN ─────────────────────────────────────────────────────────────────────────────────
  var SUN = {
    name: 'Sun', designation: 'Sol',
    radiusKm: 695700,              // IAU 2015 nominal
    massKg: 1.98892e30,
    teffK: 5772,                   // IAU 2015 nominal
    luminosityW: 3.828e26,         // IAU 2015 nominal
    spectralType: 'G2V',
    absMagV: 4.83,
    carringtonPeriodDays: 25.38,   // sidereal, the IAU rotation element for the Sun
    obliquityToEclipticDeg: 7.25,  // the solar equator's tilt to the ecliptic
    coronaTempK: 1.5e6,
    ageGyr: 4.603
  };
  // Differential rotation — the Sun's surface does NOT turn as a solid body. Snodgrass & Ulrich
  // (1990), sidereal, degrees per day.
  function siderealRotationDegPerDay(latDeg) {
    var s2 = Math.pow(Math.sin(latDeg * D2R), 2);
    return 14.713 - 2.396 * s2 - 1.787 * s2 * s2;
  }
  function rotationPeriodDays(latDeg) { return 360 / siderealRotationDegPerDay(latDeg); }
  // Limb darkening at 550 nm: the disc is not a flat circle of light. μ = cos(angle from centre).
  function limbDarkening(mu) {
    var m = Math.max(0, Math.min(1, mu)), x = 1 - m;
    return 1 - 0.93 * x + 0.23 * x * x;
  }
  // ── THE COLOUR OF A TEMPERATURE ──────────────────────────────────────────────────────────────
  // Done the way colour science does it, not by sampling Planck at three wavelengths. My first attempt
  // did exactly that and its own test caught the mistake: at 5772 K the Planck peak sits at 502 nm, so
  // raw spectral radiance is HIGHER at 450 nm than at 650 nm, and the "colour" came out bluish. Spectral
  // radiance ratios are not a colour — the eye's response has to be in it.
  // So: the Planckian locus chromaticity (Kim et al. cubic approximation, the standard one), then
  // xyY → XYZ → linear sRGB. Pinned in the verifier against published locus coordinates.
  function planckianLocusXY(tempK) {
    var T = Math.max(1667, Math.min(25000, tempK)), x;
    if (T <= 4000) {
      x = -0.2661239e9 / (T * T * T) - 0.2343589e6 / (T * T) + 0.8776956e3 / T + 0.179910;
    } else {
      x = -3.0258469e9 / (T * T * T) + 2.1070379e6 / (T * T) + 0.2226347e3 / T + 0.240390;
    }
    var y;
    if (T <= 2222) {
      y = -1.1063814 * x * x * x - 1.34811020 * x * x + 2.18555832 * x - 0.20219683;
    } else if (T <= 4000) {
      y = -0.9549476 * x * x * x - 1.37418593 * x * x + 2.09137015 * x - 0.16748867;
    } else {
      y = 3.0817580 * x * x * x - 5.87338670 * x * x + 3.75112997 * x - 0.37001483;
    }
    return { x: x, y: y };
  }
  // Linear sRGB for a blackbody, normalised so the brightest channel is 1 (a renderer supplies the
  // intensity separately — this is hue only).
  function blackbodyRGB(tempK) {
    var c = planckianLocusXY(tempK);
    var Y = 1, X = (c.x / c.y) * Y, Z = ((1 - c.x - c.y) / c.y) * Y;
    // sRGB / Rec.709 primaries, D65 white
    var r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
    var g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
    var b = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
    r = Math.max(0, r); g = Math.max(0, g); b = Math.max(0, b);
    var m = Math.max(r, g, b) || 1;
    return { r: r / m, g: g / m, b: b / m, x: c.x, y: c.y };
  }
  // Angular diameter of a body of radius rKm seen from distKm, in degrees.
  function angularDiameterDeg(rKm, distKm) { return 2 * Math.atan(rKm / distKm) * R2D; }
  // Apparent magnitude of the Sun from a given distance — how bright home looks from out there.
  function sunApparentMagnitude(distPc) {
    if (!(distPc > 0)) return -Infinity;
    return SUN.absMagV + 5 * (Math.log10(distPc) - 1);
  }

  // ── which frame should the camera be in? ─────────────────────────────────────────────────────
  // The ladder is chosen by what you are looking at, not by taste: below a few solar radii you are
  // in the BODY frame, out to a few thousand AU the SYSTEM frame, beyond that the GALAXY.
  // ── ONE SCALE FOR ALL CRAFT ON THE SYSTEM RUNG ──────────────────────────────────────────────
  // A 24 m craft is 1.6e-10 AU and cannot be drawn honestly beside a planet already magnified ×50, so craft
  // are exaggerated. The trap is exaggerating each one SEPARATELY: the jelbean was sized to 0.30 of Earth's
  // drawn radius and XELA to 0.42, which drew a 46 m ship at 1.40× a 24 m one instead of 1.92× — 27% wrong.
  // Apart at L4 and L5 nobody could tell. Parked together it is the first thing you see, and it is the same
  // fault that once drew the Sun 62× too small beside Jupiter: a magnification applied to one subject and
  // not to its neighbour.
  // So there is ONE reference. A craft of CRAFT_REFERENCE_METRES is drawn at CRAFT_REFERENCE_FRACTION of
  // Earth's drawn radius, and every other craft scales LINEARLY from it — so their relative sizes are
  // exactly their real relative sizes, whatever the shared exaggeration happens to be.
  // ── LABELS MUST NOT SWALLOW A NARROW SCREEN ─────────────────────────────────────────────────
  // A label sprite has a fixed WORLD width, so how much of the screen it covers depends entirely on the
  // camera's HORIZONTAL field of view — and that is the number nobody checks. On a 1000×760 desktop the
  // horizontal fov is 68.8°; on a 390×844 phone it is 41.0°, so the identical label fills 1.68× more of the
  // screen. Labels are 5.5 wide by 1.4 tall, so it is the horizontal axis that dominates, which is exactly
  // the axis a portrait phone is short of. On master's own phone "Earth" spanned the entire width and the
  // tilt line was cut off at both edges, sitting on top of the wordmark.
  // This returns the factor that keeps a label subtending the SAME fraction of the screen at any aspect,
  // referenced to the desktop framing it was designed against. It is not a phone special-case: a narrow
  // desktop window gets the same correction, and a wide one is left alone (capped at 1).
  var LABEL_REFERENCE_HFOV_DEG = 68.8;
  function labelScaleForCamera(vfovDeg, viewportW, viewportH) {
    if (!(vfovDeg > 0) || !(viewportW > 0) || !(viewportH > 0)) return 1;
    var h = 2 * Math.atan(Math.tan(vfovDeg * Math.PI / 360) * (viewportW / viewportH)) * 180 / Math.PI;
    return Math.min(1, h / LABEL_REFERENCE_HFOV_DEG);
  }

  var CRAFT_REFERENCE_METRES = 46;         // XELA, the larger of the two, sets the reference
  var CRAFT_REFERENCE_FRACTION = 0.42;     // of Earth's DRAWN radius on the system rung
  function craftDrawnSpanAU(lengthMetres, earthDrawnRadiusAU) {
    var eR = earthDrawnRadiusAU > 0 ? earthDrawnRadiusAU : 0.00213;
    if (!(lengthMetres > 0)) return 0;
    return eR * CRAFT_REFERENCE_FRACTION * (lengthMetres / CRAFT_REFERENCE_METRES);
  }
  // A real separation between two craft, drawn at that SAME exaggeration — the gap and the hulls magnified
  // together, so the formation's proportions stay true even though its absolute size does not.
  function craftStandoffAU(metres, earthDrawnRadiusAU) {
    return craftDrawnSpanAU(metres, earthDrawnRadiusAU);
  }

  function frameForDistanceKm(distKm) {
    if (distKm < 50 * SUN.radiusKm) return 'body';
    if (distKm < 5000 * AU_KM) return 'system';
    return 'galaxy';
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    A(Math.abs(PC_LY - 3.261563777) < 1e-6, '1 parsec = 3.2616 light-years');
    A(Math.abs(PC_AU - 206264.806) < 0.01, '1 parsec = 206,265 AU');
    A(Math.abs(toUnits(LY_KM * 100, 'galaxy') - 1) < 1e-12, '100 ly is 1 galaxy unit');
    A(Math.abs(toUnits(AU_KM, 'system') - 1) < 1e-12, '1 AU is 1 system unit');
    A(Math.abs(toUnits(SUN.radiusKm, 'body') - 695.7) < 1e-9, "the Sun's radius is 695.7 body units");
    A(Math.abs(convert(1, 'galaxy', 'system') - LY_KM * 100 / AU_KM) < 1, 'frames convert exactly');
    A(kmPerUnit('local') === kmPerUnit('body'), 'the moon rung shares the body unit exactly');
    A(FRAMES.local.label.indexOf('TRUE scale') > 0, "…and says so, since it is the one rung that is not magnified");
    A(frameForDistanceKm(1e6) === 'body' && frameForDistanceKm(1e9) === 'system'
      && frameForDistanceKm(1e15) === 'galaxy', 'the ladder picks a frame by distance');
    A(Math.abs(rotationPeriodDays(0) - 24.47) < 0.05, 'the solar equator turns in 24.5 d');
    A(rotationPeriodDays(60) > rotationPeriodDays(0), 'high latitudes lag — differential rotation');
    A(Math.abs(limbDarkening(1) - 1) < 1e-12, 'disc centre is full brightness');
    A(Math.abs(limbDarkening(0) - 0.30) < 0.001, 'the limb is 30% of centre at 550 nm');
    A(Math.abs(angularDiameterDeg(SUN.radiusKm, AU_KM) - 0.5327) < 0.002, "the Sun's disc is 0.533° from Earth");
    A(Math.abs(sunApparentMagnitude(1) + 0.17) < 0.02, 'the Sun at 1 pc would be magnitude −0.17');
    A(Math.abs(sunApparentMagnitude(1.3009) - 0.4) < 0.05, 'from Alpha Centauri it is a magnitude 0.4 star');
    var sg = sunGalactocentricPc();
    A(Math.abs(Math.hypot(sg.x, sg.y) - 8178) < 1, 'the Sun is 8.178 kpc from the centre');
    A(Math.abs(sg.z - 20.8) < 0.01, '…and 20.8 pc above the plane');
    var gc = galacticToGalactocentricPc(0, 0, 8178);
    A(Math.abs(Math.hypot(gc.x, gc.y)) < 1, 'l=0, b=0 at R₀ lands on the Galactic centre');
    A(Math.abs(galacticYearMyrFromKinematics() - 214) < 15, 'a galactic year is ~215-230 Myr from R₀ and v_circ');
    var c = blackbodyRGB(5772);
    A(Math.abs(c.x - 0.3254) < 0.004 && Math.abs(c.y - 0.3345) < 0.004,
      "the Sun's chromaticity is on the Planckian locus at 5772 K (x 0.325, y 0.335)");
    // Relative to a D65 display white (6504 K), a 5772 K source IS warm — r = 1 > g > b, with blue at
    // about 0.82. That is not an artefact: it is why photographs of the Sun from space look faintly
    // cream on a screen calibrated to D65, and why 6500 K comes out neutral below. My first two guesses
    // at this assertion were both wrong (bluish, then near-neutral); the colour maths settled it.
    A(c.r === 1 && c.g > 0.85 && c.g < 0.92 && c.b > 0.78 && c.b < 0.86,
      'a 5772 K Sun is warm-white against a D65 white point (r 1, g 0.88, b 0.82)');
    var d65 = blackbodyRGB(6500);
    A(Math.abs(d65.x - 0.3135) < 0.004, 'the locus at 6500 K sits at x 0.3135');
    A(d65.g > 0.93 && d65.b > 0.97, '…and 6500 K renders essentially neutral, as D65 must');
    var warm = blackbodyRGB(3000), hot = blackbodyRGB(9000);
    A(warm.b < 0.25 && warm.r === 1, 'a 3000 K star is deep orange (blue almost gone)');
    A(hot.b === 1 && hot.r < 0.85, 'a 9000 K star is blue-white');
    A(blackbodyRGB(3000).x > blackbodyRGB(9000).x, 'cooler is redder along the locus');
    // ── LABEL SCALE vs SCREEN ASPECT ────────────────────────────────────────────────────────────
    // the fault, reproduced: the same label on a phone against a desktop
    var deskK = labelScaleForCamera(55, 1000, 760);
    var phoneK = labelScaleForCamera(78, 390, 844);
    A(Math.abs(deskK - 1) < 1e-9, 'the desktop framing is the reference, so it is left exactly alone');
    A(phoneK < 1, 'and a portrait phone shrinks its labels');
    A(Math.abs(deskK / phoneK - 1.68) < 0.02,
      'by the measured 1.68× — the factor by which a phone label was overflowing');
    A(labelScaleForCamera(55, 2560, 1440) === 1,
      'a very WIDE screen is capped at 1, so labels never grow beyond their design size');
    A(labelScaleForCamera(55, 500, 900) < labelScaleForCamera(55, 900, 500),
      'portrait shrinks more than landscape at the same fov — the aspect is what matters, not the device');
    A(labelScaleForCamera(78, 390, 844) > labelScaleForCamera(55, 390, 844),
      'a wider fov shows more, so the same label may be drawn larger again');
    A(labelScaleForCamera(0, 390, 844) === 1 && labelScaleForCamera(55, 390, 0) === 1,
      'a degenerate camera or viewport returns 1 rather than collapsing every label to nothing');

    // ── THE SHARED CRAFT SCALE ──────────────────────────────────────────────────────────────────
    // The single property that matters: relative drawn size must equal relative REAL size, exactly.
    var eR = 0.00213;
    var jb = craftDrawnSpanAU(24, eR), xl = craftDrawnSpanAU(46, eR);
    A(Math.abs((xl / jb) - (46 / 24)) < 1e-12,
      'a 46 m ship is drawn exactly 1.9167× a 24 m one — their real ratio, not 1.40×');
    A(Math.abs(xl - eR * 0.42) < 1e-15, 'the reference craft sits at 0.42 of Earth’s drawn radius');
    // the exaggeration must be IDENTICAL for both, which is what "one scale" means
    var exJ = jb * 149597870.7 * 1000 / 24, exX = xl * 149597870.7 * 1000 / 46;
    A(Math.abs(exJ - exX) / exX < 1e-12, 'both craft carry the same magnification factor');
    A(craftDrawnSpanAU(0, eR) === 0 && craftDrawnSpanAU(-5, eR) === 0,
      'a zero or negative length draws nothing rather than something absurd');
    A(craftDrawnSpanAU(46, 0) === 0.00213 * 0.42,
      'with no Earth radius supplied it falls back to the published drawn radius');
    // linearity, so a third craft added later is automatically in proportion with both
    A(Math.abs(craftDrawnSpanAU(92, eR) - 2 * xl) < 1e-15, 'twice the length is twice the drawn span');
    // a standoff is magnified with the hulls, so gap-to-hull is a true ratio
    A(Math.abs(craftStandoffAU(46, eR) / xl - 1) < 1e-12,
      'a standoff of one ship-length draws as exactly one ship-span');
    A(Math.abs(craftStandoffAU(120, eR) / xl - 120 / 46) < 1e-12,
      'and 120 m draws as 2.61 XELA-spans — the true ratio of gap to hull');
    console.log(ok ? '🟢 field-galaxy-core PASS' : '🔴 field-galaxy-core FAIL');
    if (!ok) process.exit(1);
  }

  return {
    AU_KM: AU_KM, LY_KM: LY_KM, PC_KM: PC_KM, PC_LY: PC_LY, PC_AU: PC_AU,
    craftDrawnSpanAU: craftDrawnSpanAU, craftStandoffAU: craftStandoffAU,
    labelScaleForCamera: labelScaleForCamera, LABEL_REFERENCE_HFOV_DEG: LABEL_REFERENCE_HFOV_DEG,
    CRAFT_REFERENCE_METRES: CRAFT_REFERENCE_METRES,
    FRAMES: FRAMES, kmPerUnit: kmPerUnit, toUnits: toUnits, toKm: toKm, convert: convert,
    frameForDistanceKm: frameForDistanceKm,
    GALAXY: GALAXY, ARMS: ARMS, armRadiusPc: armRadiusPc,
    sunGalactocentricPc: sunGalactocentricPc, galacticToGalactocentricPc: galacticToGalactocentricPc,
    galacticYearMyrFromKinematics: galacticYearMyrFromKinematics,
    SUN: SUN, siderealRotationDegPerDay: siderealRotationDegPerDay, rotationPeriodDays: rotationPeriodDays,
    limbDarkening: limbDarkening, blackbodyRGB: blackbodyRGB, planckianLocusXY: planckianLocusXY,
    angularDiameterDeg: angularDiameterDeg, sunApparentMagnitude: sunApparentMagnitude,
    caption: function () {
      return GALAXY.name + ' · ' + GALAXY.type + ' · Sun at ' + (GALAXY.R0Pc / 1000).toFixed(3)
        + ' kpc from Sgr A*, ' + GALAXY.sunHeightPc + ' pc above the plane';
    }
  };
});
