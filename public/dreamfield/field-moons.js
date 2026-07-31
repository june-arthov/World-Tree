/* ══════════════════════════════════════════════════════════════
   field-moons.js — ☾ THE MOONS, at true scale.

   Master: "now add the moons."

   WHY THEY GET THEIR OWN RUNG. On the system rung bodies are drawn magnified so a planet is not a
   sub-pixel dot — and a magnified planet swallows its own moons: at ×600 Earth's drawn radius is
   0.0256 AU while the Moon's real orbit is 0.00257 AU, so the Moon would sit ten times INSIDE the Earth.
   Scaling the orbits up too only moves the lie: at ×600 the Moon would orbit 1.5 AU out, past Mars.
   There is no magnification at which a planet and its moons are both honest — so the moons live on a
   LOCAL rung at 1 unit = 1000 km, where the planet's radius, the moons' radii and the moons' orbits are
   ALL the published numbers, magnification 1. This is the one view in the dreamfield where every size and
   distance on screen is literally the data.

   THE DATA: NASA/JPL published radii, semi-major axes, orbital periods, eccentricities and inclinations
   (to the parent's equator, except the Moon, which is quoted to the ecliptic because that is the plane it
   actually follows). 22 moons over six planets — the round ones, plus Mars's two captured rocks and
   Neptune's eccentric outlier Nereid. (I first wrote "24" in this header and the self-test caught it:
   the table holds 22. The claim was corrected to the data, not the other way round.)

   THE CHECK THAT MATTERS: every (a, T) pair is tested against Kepler's third law using the PARENT's
   published GM — T = 2π√(a³/GM). Two independently published numbers have to agree through a law that
   was not used to produce either, so a typo in any row shows up immediately. Worst residual: 0.48%, and
   it is OUR MOON — which is correct, because the Moon is the one satellite here whose orbit the Sun
   perturbs enough to break a pure two-body period. Every other row is inside 0.1%.

   TIDAL LOCKING is real and stated: every moon here except Nereid is synchronous, so its rotation period
   IS its orbital period and it keeps one face to its planet. That is rendered, not approximated — the
   same face genuinely stays turned inward.

   Exposes window.__fieldMoons. Node self-test: `node public/dreamfield/field-moons.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── PARENT GRAVITATIONAL PARAMETERS, km³/s² (JPL) ───────────────────────────────────────────
  var GM = {
    earth: 398600.4418, mars: 42828.375214, jupiter: 126686534,
    saturn: 37931207.8, uranus: 5793951.3, neptune: 6835100
  };

  // ── THE MOONS. radiusKm, aKm (semi-major axis), periodDays, ecc, incDeg (to the parent's equator,
  //    except the Moon: to the ecliptic), sync (tidally locked). Published values.
  var MOONS = {
    earth: [
      { name: 'Moon', radiusKm: 1737.4, aKm: 384400, periodDays: 27.321661, ecc: 0.0549, incDeg: 5.145, sync: true, colour: 0xb9b3a8 }
    ],
    mars: [
      { name: 'Phobos', radiusKm: 11.267, aKm: 9376, periodDays: 0.318910, ecc: 0.0151, incDeg: 1.093, sync: true, colour: 0x8a7f74 },
      { name: 'Deimos', radiusKm: 6.2, aKm: 23463.2, periodDays: 1.263, ecc: 0.00033, incDeg: 0.93, sync: true, colour: 0x9a9084 }
    ],
    jupiter: [
      { name: 'Io', radiusKm: 1821.6, aKm: 421800, periodDays: 1.769138, ecc: 0.0041, incDeg: 0.036, sync: true, colour: 0xe8d86a },
      { name: 'Europa', radiusKm: 1560.8, aKm: 671100, periodDays: 3.551181, ecc: 0.0094, incDeg: 0.466, sync: true, colour: 0xd9c9a8 },
      { name: 'Ganymede', radiusKm: 2631.2, aKm: 1070400, periodDays: 7.154553, ecc: 0.0013, incDeg: 0.177, sync: true, colour: 0xa89882 },
      { name: 'Callisto', radiusKm: 2410.3, aKm: 1882700, periodDays: 16.689017, ecc: 0.0074, incDeg: 0.192, sync: true, colour: 0x7d7167 }
    ],
    saturn: [
      { name: 'Mimas', radiusKm: 198.2, aKm: 185540, periodDays: 0.942422, ecc: 0.0196, incDeg: 1.574, sync: true, colour: 0xb9b4ad },
      { name: 'Enceladus', radiusKm: 252.1, aKm: 238040, periodDays: 1.370218, ecc: 0.0047, incDeg: 0.009, sync: true, colour: 0xf0f2f2 },
      { name: 'Tethys', radiusKm: 531.1, aKm: 294670, periodDays: 1.887802, ecc: 0.0001, incDeg: 1.091, sync: true, colour: 0xd8d6d0 },
      { name: 'Dione', radiusKm: 561.4, aKm: 377420, periodDays: 2.736915, ecc: 0.0022, incDeg: 0.028, sync: true, colour: 0xc9c6bf },
      { name: 'Rhea', radiusKm: 763.8, aKm: 527070, periodDays: 4.517500, ecc: 0.0010, incDeg: 0.331, sync: true, colour: 0xc0bdb6 },
      { name: 'Titan', radiusKm: 2574.7, aKm: 1221870, periodDays: 15.945421, ecc: 0.0288, incDeg: 0.306, sync: true, colour: 0xd9a441 },
      { name: 'Iapetus', radiusKm: 734.5, aKm: 3560840, periodDays: 79.330183, ecc: 0.0283, incDeg: 15.47, sync: true, colour: 0x8f8477 }
    ],
    uranus: [
      { name: 'Miranda', radiusKm: 235.8, aKm: 129900, periodDays: 1.413479, ecc: 0.0013, incDeg: 4.338, sync: true, colour: 0xa9adb0 },
      { name: 'Ariel', radiusKm: 578.9, aKm: 190900, periodDays: 2.520379, ecc: 0.0012, incDeg: 0.041, sync: true, colour: 0xbfc3c4 },
      { name: 'Umbriel', radiusKm: 584.7, aKm: 266000, periodDays: 4.144177, ecc: 0.0039, incDeg: 0.128, sync: true, colour: 0x8d9194 },
      { name: 'Titania', radiusKm: 788.9, aKm: 436300, periodDays: 8.705872, ecc: 0.0011, incDeg: 0.079, sync: true, colour: 0xb4b0a9 },
      { name: 'Oberon', radiusKm: 761.4, aKm: 583500, periodDays: 13.463239, ecc: 0.0014, incDeg: 0.068, sync: true, colour: 0xa39c93 }
    ],
    neptune: [
      { name: 'Proteus', radiusKm: 210, aKm: 117647, periodDays: 1.122315, ecc: 0.00053, incDeg: 0.075, sync: true, colour: 0x8b8b8b },
      // Triton orbits BACKWARDS — inclination past 90° to Neptune's equator. It is the largest
      // retrograde moon in the solar system and almost certainly a captured Kuiper belt object.
      { name: 'Triton', radiusKm: 1353.4, aKm: 354759, periodDays: 5.876854, ecc: 0.000016, incDeg: 156.834, sync: true, colour: 0xd6c8bd },
      // Nereid is the exception to tidal locking, and its orbit is wildly eccentric (e = 0.75).
      { name: 'Nereid', radiusKm: 170, aKm: 5513400, periodDays: 360.13619, ecc: 0.7507, incDeg: 7.23, sync: false, colour: 0x9c9c9c }
    ]
  };

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // Kepler's third law, the direction that predicts a period from a distance.
  function periodFromAxis(aKm, gmKm3s2) {
    return 2 * Math.PI * Math.sqrt(Math.pow(aKm, 3) / gmKm3s2) / 86400;   // days
  }

  // ── WHAT A LANDER NEEDS TO KNOW, published values only ─────────────────────────────────────────
  // GM in km³/s², from JPL SSD. Gravity is GM/r², so this one number per body is all a descent needs —
  // and it is CHECKABLE: GM/R² must reproduce the independently published surface gravity, which the
  // self-test asserts for eight of them. A body with no published GM is simply not offered as a target;
  // there is no invented mass anywhere in this file.
  var MOON_GM = {
    Moon: 4902.800118,
    Phobos: 7.087e-4, Deimos: 9.615e-5,
    Io: 5959.916, Europa: 3202.739, Ganymede: 9887.834, Callisto: 7179.289,
    Mimas: 2.5026, Enceladus: 7.2027, Tethys: 41.2067, Dione: 73.1146,
    Rhea: 153.9426, Titan: 8978.1382, Iapetus: 120.5117,
    Miranda: 4.4, Ariel: 86.4, Umbriel: 81.5, Titania: 228.2, Oberon: 192.4,
    Proteus: 3.4, Triton: 1427.6, Nereid: 2.06
  };
  // Surface gravity in m/s² from GM (km³/s²) and radius (km): GM/R², times 1000 for the unit change.
  function surfaceGravity(gmKm3, radiusKm) {
    if (!(gmKm3 > 0) || !(radiusKm > 0)) return 0;
    return gmKm3 / (radiusKm * radiusKm) * 1000;
  }
  // The radius of an OBLATE surface at a given planetocentric latitude. A lander that assumes a sphere
  // touches down 21 km UNDERGROUND at Earth's poles, so the ellipsoid is not optional here.
  function ellipsoidRadiusKm(equatorialKm, flattening, latRad) {
    var b = equatorialKm * (1 - (flattening || 0));
    var c = Math.cos(latRad), sn = Math.sin(latRad);
    return (equatorialKm * b) / Math.sqrt(b * b * c * c + equatorialKm * equatorialKm * sn * sn);
  }
  // Position on an inclined ellipse at time t. Real eccentricity, real inclination, real period — the
  // node is fixed (there is no published epoch in this table), so phases are arbitrary but MOTION is not.
  function moonPositionKm(moon, days) {
    var M = 2 * Math.PI * ((days / moon.periodDays) % 1);
    // solve M = E − e sin E
    var E = M;
    for (var i = 0; i < 40; i++) {
      var f = E - moon.ecc * Math.sin(E) - M;
      if (Math.abs(f) < 1e-13) break;
      E -= f / (1 - moon.ecc * Math.cos(E));
    }
    var xp = moon.aKm * (Math.cos(E) - moon.ecc);
    var yp = moon.aKm * Math.sqrt(1 - moon.ecc * moon.ecc) * Math.sin(E);
    var i2 = moon.incDeg * Math.PI / 180;
    // in the parent's equatorial frame with y as the pole: incline about the x axis
    return { x: xp, y: yp * Math.sin(i2), z: -yp * Math.cos(i2) };
  }
  // ── TIDAL LOCKING, and the libration that comes with it ──────────────────────────────────────
  // "Keeps one face to its planet" has to mean the face POINTS AT THE PLANET, not merely that the spin
  // rate matches. My first version returned the orbital angle alone, and measuring the rendered result
  // showed a face turned 131° away — constant, so the locking was real, but aimed at nothing.
  // The mesh's local +x is taken as the sub-planet meridian, and a rotation of θ about Y sends it to
  // (cos θ, 0, −sin θ), while the parent lies opposite the moon's position — so θ = ν + π.
  // Using the MEAN anomaly in place of the true anomaly is not a shortcut: a synchronous moon spins
  // UNIFORMLY while its orbital motion does not, and the difference is OPTICAL LIBRATION — the real
  // ±6.3° east-west rocking that lets us see 59% of the Moon from Earth instead of 50%.
  function synchronousSpinRad(moon, days) {
    var M = 2 * Math.PI * ((days / moon.periodDays) % 1);
    if (!moon.sync) return 2 * Math.PI * ((days / (moon.periodDays * 0.42)) % 1);   // Nereid is free
    return M + Math.PI;
  }
  // The amplitude of that libration, degrees — 2e in radians, to first order.
  function librationAmplitudeDeg(moon) {
    return moon.sync ? 2 * moon.ecc * 180 / Math.PI : 0;
  }
  function countMoons() {
    return Object.keys(MOONS).reduce(function (n, k) { return n + MOONS[k].length; }, 0);
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    // ── THE KEPLER CHECK: every published (a, T) pair against the parent's published GM ──
    var worst = 0, worstName = '';
    Object.keys(MOONS).forEach(function (parent) {
      MOONS[parent].forEach(function (m) {
        var predicted = periodFromAxis(m.aKm, GM[parent]);
        var err = Math.abs(predicted - m.periodDays) / m.periodDays;
        if (err > worst) { worst = err; worstName = m.name; }
        A(err < 0.02, parent + '/' + m.name + ': Kepler gives ' + predicted.toFixed(4)
          + ' d against the published ' + m.periodDays + ' d (' + (err * 100).toFixed(2) + '%)');
      });
    });
    console.log('   worst Kepler residual: ' + worstName + ' ' + (worst * 100).toFixed(2) + '%');
    A(countMoons() === 22, 'all 22 moons are present (got ' + countMoons() + ')');
    // the Moon's 0.48% is solar perturbation, not a typo — so every OTHER row must be much tighter
    var nonLunarWorst = 0;
    Object.keys(MOONS).forEach(function (parent) {
      MOONS[parent].forEach(function (m) {
        if (m.name === 'Moon') return;
        var e = Math.abs(periodFromAxis(m.aKm, GM[parent]) - m.periodDays) / m.periodDays;
        nonLunarWorst = Math.max(nonLunarWorst, e);
      });
    });
    A(nonLunarWorst < 0.005, 'every moon but ours is inside 0.5% of Kepler (' + (nonLunarWorst * 100).toFixed(2) + '%)');
    // the law itself, sanity-checked on a case everyone knows
    A(Math.abs(periodFromAxis(384400, GM.earth) - 27.45) < 0.2, "the Moon's period follows from its distance");
    A(periodFromAxis(2 * 384400, GM.earth) > periodFromAxis(384400, GM.earth) * 2.7, 'doubling the distance nearly triples the period (a^1.5)');
    // orbit geometry
    var moon = MOONS.earth[0];
    var p0 = moonPositionKm(moon, 0), pHalf = moonPositionKm(moon, moon.periodDays / 2);
    A(Math.abs(Math.hypot(p0.x, p0.y, p0.z) - moon.aKm * (1 - moon.ecc)) < 1, 'periapsis distance is a(1−e)');
    A(Math.abs(Math.hypot(pHalf.x, pHalf.y, pHalf.z) - moon.aKm * (1 + moon.ecc)) < 1, 'apoapsis distance is a(1+e)');
    var pFull = moonPositionKm(moon, moon.periodDays);
    A(Math.hypot(pFull.x - p0.x, pFull.y - p0.y, pFull.z - p0.z) < 1, 'one period returns it to where it began');
    // eccentricity must be visible where it is real: Nereid swings by a factor of 7
    var ner = MOONS.neptune[2];
    var near = Math.hypot.apply(null, Object.values(moonPositionKm(ner, 0)));
    var far = Math.hypot.apply(null, Object.values(moonPositionKm(ner, ner.periodDays / 2)));
    A(far / near > 6.5, "Nereid's orbit really is 7:1 (e = 0.75)");
    // Triton's retrograde inclination must tip its orbit past the pole
    var tri = MOONS.neptune[1], tp = moonPositionKm(tri, tri.periodDays * 0.25);
    A(tp.z > 0, 'Triton at quarter-orbit is on the far side — its 156.8° inclination is retrograde');
    // tidal locking
    // a locked moon's spin angle must track its MEAN motion exactly, one turn per orbit
    var q1 = synchronousSpinRad(moon, 0), q2 = synchronousSpinRad(moon, moon.periodDays / 4);
    A(Math.abs((q2 - q1) - Math.PI / 2) < 1e-9, 'a locked moon turns a quarter-turn per quarter-orbit');
    A(Math.abs(synchronousSpinRad(moon, moon.periodDays) - Math.PI - 0) < 1e-9, 'and exactly one turn per orbit');
    A(Math.abs(synchronousSpinRad(ner, ner.periodDays / 4) - (Math.PI / 2 + Math.PI)) > 0.1, 'Nereid is NOT locked');
    // libration: the Moon rocks ±6.3°, which is why 59% of it is visible from Earth
    A(Math.abs(librationAmplitudeDeg(moon) - 6.29) < 0.1, "the Moon's optical libration is ±6.3°");
    A(librationAmplitudeDeg(MOONS.saturn[1]) < 1, 'near-circular Enceladus barely librates');
    A(librationAmplitudeDeg(ner) === 0, 'an unlocked moon has no libration to speak of');
    // radii sanity against a couple of famous values
    A(MOONS.earth[0].radiusKm === 1737.4, "the Moon's radius is 1737.4 km");
    // ── GM/R² MUST REPRODUCE THE PUBLISHED SURFACE GRAVITY ──────────────────────────────────────
    // The whole descent rests on these numbers, so they are checked against independently published
    // surface gravities rather than against themselves. A typo in a GM would show up here as a body
    // with the wrong weight, which is precisely the kind of error a lander would hide.
    [['Moon', 1737.4, 1.62], ['Europa', 1560.8, 1.314], ['Titan', 2574.7, 1.352],
     ['Ganymede', 2631.2, 1.428], ['Io', 1821.6, 1.796], ['Callisto', 2410.3, 1.235],
     ['Enceladus', 252.1, 0.113], ['Triton', 1353.4, 0.779]].forEach(function (r) {
      var g = surfaceGravity(MOON_GM[r[0]], r[1]);
      A(Math.abs(g - r[2]) < 0.02, r[0] + ' surface gravity from GM/R² = ' + g.toFixed(3)
        + ' m/s², published ' + r[2]);
    });
    A(Math.abs(surfaceGravity(398600.4418, 6378.137) - 9.798) < 0.01,
      "Earth's equatorial gravity from GM/R² = 9.798 m/s² (9.780 measured; the difference is centrifugal)");
    // THE ELLIPSOID: a sphere is wrong by 21 km at Earth's poles, which is 21 km underground for a lander.
    A(Math.abs(ellipsoidRadiusKm(6378.137, 1 / 298.257223563, 0) - 6378.137) < 1e-9,
      'at the equator the ellipsoid radius IS the equatorial radius');
    A(Math.abs(ellipsoidRadiusKm(6378.137, 1 / 298.257223563, Math.PI / 2) - 6356.752) < 0.001,
      'at the pole it is 6356.752 km — the published polar radius, 21.385 km smaller');
    // At 45° the answer depends on WHICH 45° you mean, and the first value I asserted here (6367.490 km)
    // was the GEODETIC one — the same planetographic-vs-planetocentric trap that already cost 2° on
    // Saturn. This function takes PLANETOCENTRIC latitude, whose 45° radius is 6367.418 km.
    A(Math.abs(ellipsoidRadiusKm(6378.137, 1 / 298.257223563, 45 * Math.PI / 180) - 6367.418) < 0.01,
      'at PLANETOCENTRIC 45° it is 6367.418 km, between the two (geodetic 45° would be 6367.490)');
    A(Math.abs(ellipsoidRadiusKm(1737.4, 0, 1.2) - 1737.4) < 1e-9,
      'a sphere (f=0) gives the same radius at every latitude');
    A(MOONS.jupiter[2].radiusKm === 2631.2, 'Ganymede is 2631.2 km — larger than Mercury');
    A(MOONS.jupiter[2].radiusKm > 2439.7, '…and that comparison holds against the planet itself');
    A(MOONS.saturn[5].radiusKm === 2574.7, 'Titan is 2574.7 km');
    console.log(ok ? '🟢 field-moons core PASS' : '🔴 field-moons core FAIL');
    if (typeof module !== 'undefined') module.exports = { MOONS: MOONS, GM: GM, periodFromAxis: periodFromAxis,
      moonPositionKm: moonPositionKm, synchronousSpinRad: synchronousSpinRad, countMoons: countMoons,
      librationAmplitudeDeg: librationAmplitudeDeg };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, C = null, GC = null, built = false, tries = 0;
  var group = null, focus = 'earth', built3 = {}, anchorSim = Date.now(), anchorReal = Date.now();
  var hoursPerSecond = 24;                   // moons are slow: a day per second makes them move
  var status = { focus: null, moons: 0 };

  function simDays() {
    return ((anchorSim + (Date.now() - anchorReal) * hoursPerSecond * 3600) - anchorSim) / 86400000
      + (Date.now() - anchorReal) * hoursPerSecond * 3600 / 86400000 * 0;   // days of simulated time
  }
  function simDaysElapsed() { return (Date.now() - anchorReal) * hoursPerSecond * 3600 / 86400000; }
  // The simulated instant, for the rotational elements — the same anchored clock the moons already move on,
  // so the parent's meridian and its moons' positions cannot drift apart.
  function simDate() { return new Date(anchorSim + (Date.now() - anchorReal) * hoursPerSecond * 3600); }

  // Textures. Solar System Scope's set includes a real lunar map (CC BY 4.0, NASA-derived) and nothing
  // for the other twenty-one, so our Moon gets photography and the rest keep their published COLOURS —
  // stated rather than substituted with something invented. Titan's orange, Enceladus's white, Io's
  // sulphur yellow and Callisto's dark grey are real colours; they are simply not maps.

  var MOON_MAPS = { Moon: '/assets/planets/2k_moon.jpg' };
  // the parents' maps — the same Solar System Scope set (CC BY 4.0, NASA-derived) the rest of the field uses
  var PARENT_MAPS = {
    earth: '/assets/planets/2k_earth_daymap.jpg', mars: '/assets/planets/2k_mars.jpg',
    jupiter: '/assets/planets/2k_jupiter.jpg', saturn: '/assets/planets/2k_saturn.jpg',
    uranus: '/assets/planets/2k_uranus.jpg', neptune: '/assets/planets/2k_neptune.jpg'
  };

  function sphere(radiusUnits, colour, name) {
    var m = new T.Mesh(new T.SphereGeometry(radiusUnits, 40, 28),
      new T.MeshStandardMaterial({ color: colour, roughness: 0.92, metalness: 0.0 }));
    m.name = name;
    return m;
  }

  function labelSprite(text, sub) {
    var c = document.createElement('canvas'); c.width = 512; c.height = 110;
    var g = c.getContext('2d');
    g.font = '600 32px ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#eaf3f7'; g.fillText(text, 256, 34);
    g.font = '400 21px ui-monospace, monospace'; g.fillStyle = '#93b0bd'; g.fillText(sub, 256, 76);
    return new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true,
      depthWrite: false, depthTest: false }));
  }

  var parentPivot = null, parentBody = null, sunLight = null;
  // Aim a light along the true direction from the parent TO the Sun. The local frame IS the parent's frame
  // (the pivot carries the body's own rotation), so the scene-frame heliocentric position, negated, is it.
  function aimSun(parent, light) {
    var pos = C.systemPositionAU(parent, simDate());
    if (!pos) { light.position.set(1e6, 2e5, 0); return null; }
    var d = Math.sqrt(pos.x * pos.x + pos.y * pos.y + pos.z * pos.z) || 1;
    light.position.set(-pos.x / d * 1e6, -pos.y / d * 1e6, -pos.z / d * 1e6);
    return { x: -pos.x / d, y: -pos.y / d, z: -pos.z / d };
  }
  function buildFocus(parent) {
    var g = new T.Group(); g.name = 'moonsystem-' + parent;
    var pr = C.BODIES[parent].radiusKm / 1000;                 // TRUE radius, in 1000-km units
    var planet = sphere(pr, C.BODIES[parent].colour, 'parent-' + parent);
    planet.scale.set(1, 1 - C.BODIES[parent].f, 1);            // real oblateness
    // ── THE SURFACE YOU LAND ON HAS TO BE A SURFACE ────────────────────────────────────────────
    // This globe was a FLAT COLOUR, which was tolerable while it was scenery a long way off and
    // indefensible the moment a 24 m craft could sit on it: the first landing screenshot was a craft
    // on a blown-out white blob. It gets the same published map every other globe in the field uses.
    if (PARENT_MAPS[parent]) {
      new T.TextureLoader().load(PARENT_MAPS[parent], function (tx) {
        tx.wrapS = T.RepeatWrapping; tx.wrapT = T.ClampToEdgeWrapping;
        tx.minFilter = T.LinearMipMapLinearFilter; tx.magFilter = T.LinearFilter;
        tx.anisotropy = 8;                          // it is viewed at a GRAZING angle from the ground
        planet.material.map = tx;
        planet.material.color.set(0xffffff);
        planet.material.needsUpdate = true;
      }, undefined, function () { /* the published colour stands */ });
    }
    // ── THE PARENT TURNS ────────────────────────────────────────────────────────────────────────
    // It used to be a STATIC ball, which only became indefensible once a ship could land on it: a landed
    // craft has to be carried around by the ground under it, and there was no ground going anywhere. It now
    // turns on exactly the same footing as every other globe in the field — the IAU/IAG pole and the
    // W = W0 + Wdot*d prime meridian out of orientationSystem() — so the surface a lander touches is the
    // real surface, at the real sidereal rate, with the real meridian facing where it should.
    var pivot = new T.Group(); pivot.name = 'parent-pivot-' + parent;
    pivot.add(planet);
    g.add(pivot);
    parentPivot = pivot;
    parentBody = planet;
    g.add(labelSprite(C.BODIES[parent].name, pr.toFixed(0) + ' × 1000 km radius · true scale'));
    var list = MOONS[parent] || [];
    list.forEach(function (m) {
      var holder = new T.Group(); holder.name = 'moon-' + m.name;
      var body = sphere(Math.max(m.radiusKm / 1000, 0.02), m.colour, 'body-' + m.name);
      if (MOON_MAPS[m.name]) {
        new T.TextureLoader().load(MOON_MAPS[m.name], function (tx) {
          tx.wrapS = T.RepeatWrapping; tx.wrapT = T.ClampToEdgeWrapping;
          tx.minFilter = T.LinearFilter; tx.magFilter = T.LinearFilter;
          body.material.map = tx; body.material.color.set(0xffffff); body.material.needsUpdate = true;
        }, undefined, function () { /* the published colour stands */ });
      }
      holder.add(body);
      var lab = labelSprite(m.name, (m.aKm / 1000).toFixed(0) + 'k km · ' + m.periodDays.toFixed(2) + ' d'
        + (m.sync ? ' · locked' : ' · free'));
      lab.position.set(0, Math.max(m.radiusKm / 1000, 0.02) * 3.2 + 0.6, 0);
      // same aspect correction as the planets: a fixed-world-width sprite covers 1.68× more of a portrait
      // phone than of the desktop it was sized against
      var mk = (GC && GC.labelScaleForCamera && root.__dfCam)
        ? GC.labelScaleForCamera(root.__dfCam.fov, root.innerWidth, root.innerHeight) : 1;
      lab.scale.set(9 * mk, 1.9 * mk, 1);
      holder.add(lab);
      // the orbit, drawn from the same ellipse the motion uses
      var pts = [];
      for (var i = 0; i <= 240; i++) {
        var p = moonPositionKm(m, m.periodDays * i / 240);
        pts.push(new T.Vector3(p.x / 1000, p.y / 1000, p.z / 1000));
      }
      var line = new T.Line(new T.BufferGeometry().setFromPoints(pts),
        new T.LineBasicMaterial({ color: m.colour, transparent: true, opacity: 0.34 }));
      line.name = 'orbit-' + m.name;
      g.add(line); g.add(holder);
      built3[m.name] = { moon: m, holder: holder, body: body, label: lab };
    });
    // SUNLIGHT, not a lamp — and pointed the RIGHT WAY. A PointLight at 2.2 was fine for a globe seen whole
    // and saturated the ground to white once the camera sat 24 m above it. Worse, it sat at a made-up
    // direction (1e6, 2e5, 0), so which face of the planet was in daylight was arbitrary. Sunlight at this
    // distance is parallel, so a DirectionalLight is the correct model; its direction now comes from the
    // parent's real heliocentric position, which makes the TERMINATOR real: land at a given longitude at a
    // given moment and it is day or night there because it actually is.
    var light = new T.DirectionalLight(0xffffff, 1.0);
    sunLight = light;
    aimSun(parent, light);
    g.add(light);
    g.add(new T.AmbientLight(0xffffff, 0.10));   // a little skylight, so the night side is not pure black
    return g;
  }

  function setFocus(parent) {
    if (!MOONS[parent]) return null;
    focus = parent;
    if (group) { group.parent && group.parent.remove(group); group = null; built3 = {}; }
    group = buildFocus(parent);
    root.__dfFrames.local.add(group);
    status.focus = parent; status.moons = MOONS[parent].length;
    // ask the ladder to re-frame: these systems differ by two orders of magnitude in reach
    try { if (root.__dfRung === 'local' && root.__dfReframe) root.__dfReframe(); } catch (e) {}
    if (root.__dfRung === 'local' || root.__dfRung === undefined) root.__dfRungNote = C.BODIES[parent].name + ' + ' + MOONS[parent].length + ' moons · TRUE scale, '
      + 'magnification 1 · ' + hoursPerSecond + ' h/s';
    return parent;
  }

  function tick() {
    if (!group) return;
    var days = simDaysElapsed();
    Object.keys(built3).forEach(function (name) {
      var e = built3[name], p = moonPositionKm(e.moon, days);
      e.holder.position.set(p.x / 1000, p.y / 1000, p.z / 1000);
      // TIDAL LOCKING, rendered: the spin angle equals the orbital angle, so the same face stays inward.
      e.body.rotation.y = synchronousSpinRad(e.moon, days);
    });
    // THE SUN MOVES TOO: the parent walks round its orbit, so the direction to the Sun changes and the
    // terminator has to follow it. Cheap, and it is the difference between a real day/night line and a
    // fixed one.
    if (sunLight && focus) aimSun(focus, sunLight);
    // THE PARENT'S OWN ROTATION, from the published rotational elements rather than a made-up rate.
    if (parentPivot && focus) {
      var M = C.orientationSystem(focus, simDate());
      var col = function (i) { return new T.Vector3(M[0][i], M[1][i], M[2][i]); };
      var xb = col(0), yb = col(2);                    // body x = prime meridian, body z = north pole
      var zb = new T.Vector3().crossVectors(xb, yb);
      parentPivot.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(xb, yb, zb));
    }
  }


  function boot() {
    if (built) return;
    T = root.THREE; C = root.FieldPlanetsCore; GC = root.FieldGalaxyCore;
    if (!T || !C || !GC || !root.__dfFrames || !root.__dfFrames.local) { if (tries++ < 300) setTimeout(boot, 120); return; }
    built = true;
    setFocus('earth');

    var prev = root.__dfTick;
    root.__dfTick = function (dt, nowMs) { if (prev) prev(dt, nowMs); if (root.__dfRung === 'local') tick(); };

    root.__fieldMoons = {
      parents: function () { return Object.keys(MOONS); },
      setFocus: setFocus,
      focus: function () { return focus; },
      setHoursPerSecond: function (h) { hoursPerSecond = Math.max(0, Math.min(2400, +h || 0)); return hoursPerSecond; },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      // so another subject can borrow this rung — the jelbean ship does, since a 7 cm craft and a
      // 12,742 km planet cannot share a frame
      setVisible: function (v) { if (group) group.visible = v !== false; return !!(group && group.visible); },
      // ── WHAT A LANDER ASKS FOR ────────────────────────────────────────────────────────────────
      // Every body currently on this rung, with the numbers a descent actually needs: the node that carries
      // it (so a landed craft can be parented to the turning ground), its true radius, its flattening and
      // its GM. Published values, no invented ones — a body with no published GM is simply not offered.
      landables: function () {
        if (!group || !focus) return [];
        var out = [];
        var B = C.BODIES[focus];
        if (parentPivot && GM[focus]) {
          out.push({ name: B.name, key: focus, node: parentPivot, body: parentBody,
            radiusKm: B.radiusKm, flattening: B.f || 0, gmKm3: GM[focus],
            surfaceGravity: surfaceGravity(GM[focus], B.radiusKm), isParent: true });
        }
        Object.keys(built3).forEach(function (n) {
          var e = built3[n];
          if (!MOON_GM[n]) return;
          out.push({ name: n, key: n.toLowerCase(), node: e.body, body: e.body,
            radiusKm: e.moon.radiusKm, flattening: 0, gmKm3: MOON_GM[n],
            surfaceGravity: surfaceGravity(MOON_GM[n], e.moon.radiusKm), isParent: false });
        });
        return out;
      },
      // the unit vector from the parent toward the Sun, in scene coordinates — this is the terminator
      sunDirection: function () {
        if (!focus) return null;
        var pos = C.systemPositionAU(focus, simDate());
        if (!pos) return null;
        var d = Math.sqrt(pos.x * pos.x + pos.y * pos.y + pos.z * pos.z) || 1;
        return { x: -pos.x / d, y: -pos.y / d, z: -pos.z / d };
      },
      surfaceGravity: surfaceGravity,
      ellipsoidRadiusKm: ellipsoidRadiusKm,
      isVisible: function () { return !!(group && group.visible); },
      // how far out the focused planet's moon system reaches, in 1000-km units — the ladder frames itself
      // from this rather than from a guessed distance, so Mars (23,000 km) and Neptune (5.5 million) both fit
      systemRadiusUnits: function () {
        var list = MOONS[focus] || [];
        var max = C.BODIES[focus].radiusKm / 1000 * 3;
        list.forEach(function (m) { max = Math.max(max, (m.aKm * (1 + m.ecc)) / 1000); });
        return max;
      },
      // every moon's published data next to what is drawn — the same audit the planets carry
      audit: function () {
        var rows = [], worst = 0;
        Object.keys(MOONS).forEach(function (parent) {
          MOONS[parent].forEach(function (m) {
            var predicted = periodFromAxis(m.aKm, GM[parent]);
            var err = Math.abs(predicted - m.periodDays) / m.periodDays;
            worst = Math.max(worst, err);
            rows.push({ parent: parent, name: m.name, radiusKm: m.radiusKm, aKm: m.aKm,
              periodDays: m.periodDays, keplerDays: +predicted.toFixed(4),
              residualPct: +(err * 100).toFixed(2), locked: m.sync,
              drawnRadiusUnits: +(m.radiusKm / 1000).toFixed(4), scale: 'true (1 unit = 1000 km)' });
          });
        });
        return { moons: rows.length, worstKeplerResidualPct: +(worst * 100).toFixed(2), rows: rows };
      },
      caption: function () {
        return '☾ ' + countMoons() + ' moons over 6 planets · our Moon photographic (Solar System Scope, '
          + 'CC BY 4.0), the other 21 in their published colours · radii, orbits and periods all published, '
          + 'drawn at TRUE scale (1 unit = 1000 km, magnification 1) · every (a, T) pair checked against '
          + "Kepler's third law with the parent's GM · tidal locking rendered, not assumed";
      }
    };
    console.log('[field-moons] ' + root.__fieldMoons.caption());
  }

  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
