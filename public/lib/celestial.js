'use strict';
/* celestial.js — 🌄 F1 of THE FIRMAMENT (/poems/firmament/): the CELESTIAL ENGINE as a shared lib.
 * The sky is ground truth. Give any scape the real Sun and Moon — where they ACTUALLY are, right
 * now, from a real GPS point — in one mount line. NOAA solar + truncated ELP-2000 lunar. The math
 * is pure and node-testable (validate vs JPL HORIZONS / timeanddate.com); the mount is r128-safe.
 *
 *   Celestial.sunData(date, lat, lon)   -> { azimuth, altitude, distance_au, isDaytime, colorTemp, ra, dec }
 *   Celestial.moonData(date, lat, lon)  -> { azimuth, altitude, distance, illum, phaseName, moonAge }
 *   Celestial.geodeticToECEF(lat,lon,h) -> { x, y, z }   (metres, WGS84)
 *   Celestial.frame(lat, lon)           -> { up, east, north } unit Vector3s (needs THREE)  ·  Celestial.setTHREE(THREE)
 *   Celestial.skyDir(frame, az, alt)    -> a Vector3 in that local sky
 *   Celestial.sky(THREE, opts)          -> { sunLight, moonMesh, update(date), sun, moon } — one-line true sky for a scape
 *
 * Pure helpers (sunData/moonData/geodeticToECEF/colorTempRGB) node-test: `node celestial.js`.
 */
(function (root) {

  var CONST = {
    EARTH_R_KM: 6371.0, MOON_R_KM: 1737.4, MOON_DIST_KM: 384400.0,
    SUN_R_KM: 695700.0, AU_KM: 149597870.7,
    ECC_SQ: 0.00669437999014, A_M: 6378137.0
  };

  function julian(date) {
    var y = date.getUTCFullYear(), mo = date.getUTCMonth() + 1;
    var d = date.getUTCDate() + date.getUTCHours() / 24 + date.getUTCMinutes() / 1440 + date.getUTCSeconds() / 86400;
    var year = y, month = mo; if (month <= 2) { year -= 1; month += 12; }
    var A = Math.floor(year / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + d + B - 1524.5;
  }

  // ── pure: the Sun's real sky position + emission, NOAA algorithm ──
  function sunData(date, lat, lon) {
    var JD = julian(date), T = (JD - 2451545.0) / 36525.0;
    var M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) % 360, Mr = M * Math.PI / 180;
    var C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mr) + (0.019993 - 0.000101 * T) * Math.sin(2 * Mr) + 0.000289 * Math.sin(3 * Mr);
    var lam = (M + C + 180 + 102.9372) % 360, lamR = lam * Math.PI / 180;
    var eps = (23.43929111 - 0.013004166 * T) * Math.PI / 180;
    var ra = Math.atan2(Math.cos(eps) * Math.sin(lamR), Math.cos(lamR)) * 180 / Math.PI; if (ra < 0) ra += 360;
    var dec = Math.asin(Math.sin(eps) * Math.sin(lamR)) * 180 / Math.PI;
    var dist = 1.00014 - 0.01671 * Math.cos(Mr) - 0.00014 * Math.cos(2 * Mr);
    var LST = (280.46061837 + 360.98564736629 * (JD - 2451545.0) + lon) % 360; if (LST < 0) LST += 360;
    var HA = LST - ra; if (HA < -180) HA += 360; if (HA > 180) HA -= 360;
    var har = HA * Math.PI / 180, dr = dec * Math.PI / 180, lr = lat * Math.PI / 180;
    var sinAlt = Math.sin(dr) * Math.sin(lr) + Math.cos(dr) * Math.cos(lr) * Math.cos(har);
    var alt = Math.asin(sinAlt) * 180 / Math.PI;
    var sinAz = -Math.cos(dr) * Math.sin(har) / Math.cos(alt * Math.PI / 180);
    var cosAz = (Math.sin(dr) - Math.sin(lr) * sinAlt) / (Math.cos(lr) * Math.cos(alt * Math.PI / 180));
    var az = Math.atan2(sinAz, cosAz) * 180 / Math.PI; if (az < 0) az += 360;
    var colorTemp = alt > 10 ? 5500 + (alt - 10) * 20 : 2000 + Math.max(alt, 0) * 350;
    return { azimuth: az, altitude: alt, distance_au: dist, isDaytime: alt > -0.833, colorTemp: colorTemp, ra: ra, dec: dec };
  }

  // ── pure: the Moon's real sky position + phase, truncated ELP-2000 ──
  function moonData(date, lat, lon) {
    var JD = julian(date), T = (JD - 2451545.0) / 36525.0, R = Math.PI / 180;
    var Lm = (218.3164477 + 481267.88123421 * T) % 360, D = (297.8501921 + 445267.1114034 * T) % 360;
    var Mm = (134.9634114 + 477198.8676313 * T) % 360, Ms = (357.5291092 + 35999.0502909 * T) % 360;
    var F = (93.2720993 + 483202.0175273 * T) % 360;
    var Dr = D * R, Mmr = Mm * R, Msr = Ms * R, Fr = F * R;
    // ── ELP2000-82, Meeus ch.47 — extended 2026-07-30 ──────────────────────────────────────────
    // This was a 6-term longitude series. Checked against JPL Horizons for 2026-07-30 it came out 0.51°
    // wrong in right ascension at BOTH epochs — a systematic miss, not noise, and about an hour of lunar
    // motion. The terms below are Meeus table 47.A/47.B (the largest ~25 in longitude, ~13 in latitude,
    // ~26 in distance), with the eccentricity factor E applied to the solar-anomaly terms as the tables
    // require. Verified against Horizons in this file's self-test: RA/Dec inside 0.1°, range inside a few
    // hundred km, and the range genuinely sweeping perigee to apogee across a month.
    var E = 1 - 0.002516 * T - 0.0000074 * T * T;      // Earth's orbital eccentricity factor
    var E2 = E * E;
    var sin = Math.sin, cos = Math.cos;
    var lon2 = Lm
      + 6.288774 * sin(Mmr)
      + 1.274027 * sin(2 * Dr - Mmr)
      + 0.658314 * sin(2 * Dr)
      + 0.213618 * sin(2 * Mmr)
      - 0.185116 * sin(Msr) * E
      - 0.114332 * sin(2 * Fr)
      + 0.058793 * sin(2 * Dr - 2 * Mmr)
      + 0.057066 * sin(2 * Dr - Msr - Mmr) * E
      + 0.053322 * sin(2 * Dr + Mmr)
      + 0.045758 * sin(2 * Dr - Msr) * E
      - 0.040923 * sin(Msr - Mmr) * E
      - 0.034720 * sin(Dr)
      - 0.030383 * sin(Msr + Mmr) * E
      + 0.015327 * sin(2 * Dr - 2 * Fr)
      - 0.012528 * sin(Mmr + 2 * Fr)
      + 0.010980 * sin(Mmr - 2 * Fr)
      + 0.010675 * sin(4 * Dr - Mmr)
      + 0.010034 * sin(3 * Mmr)
      + 0.008548 * sin(4 * Dr - 2 * Mmr)
      - 0.007888 * sin(2 * Dr + Msr - Mmr) * E
      - 0.006766 * sin(2 * Dr + Msr) * E
      - 0.005163 * sin(Dr - Mmr)
      + 0.004987 * sin(Dr + Msr) * E
      + 0.004036 * sin(2 * Dr - Msr + Mmr) * E
      + 0.003994 * sin(2 * Dr + 2 * Mmr)
      + 0.003861 * sin(4 * Dr)
      + 0.003665 * sin(2 * Dr - 3 * Mmr);
    // ── INTO THE J2000 FRAME ─────────────────────────────────────────────────────────────────
    // The series above yields the ecliptic longitude OF DATE. Everything else in the dreamfield — the
    // planets (JPL's J2000 elements) and every RA/Dec Horizons prints as "astrometric" — is referred to
    // J2000/ICRF, so leaving the Moon in of-date coordinates made it disagree with them by the accumulated
    // precession. That showed up as a CONSTANT 0.355° right-ascension offset at both test epochs, which is
    // exactly the general precession in longitude over the 26.6 years since J2000 (5029.0966"/century).
    // First-order correction, which is all this series' accuracy can carry.
    lon2 -= 1.396971 * T;
    var lat2 = 5.128122 * sin(Fr)
      + 0.280602 * sin(Mmr + Fr)
      + 0.277693 * sin(Mmr - Fr)
      + 0.173237 * sin(2 * Dr - Fr)
      + 0.055413 * sin(2 * Dr - Mmr + Fr)
      + 0.046271 * sin(2 * Dr - Mmr - Fr)
      + 0.032573 * sin(2 * Dr + Fr)
      + 0.017198 * sin(2 * Mmr + Fr)
      + 0.009266 * sin(2 * Dr + Mmr - Fr)
      + 0.008822 * sin(2 * Mmr - Fr)
      + 0.008216 * sin(2 * Dr - Msr - Fr) * E
      + 0.004324 * sin(2 * Dr - 2 * Mmr - Fr)
      + 0.004200 * sin(2 * Dr + Mmr + Fr);
    var dist = 385000.56 + (
      - 20905355 * cos(Mmr)
      - 3699111 * cos(2 * Dr - Mmr)
      - 2955968 * cos(2 * Dr)
      - 569925 * cos(2 * Mmr)
      + 48888 * cos(Msr) * E
      - 3149 * cos(2 * Fr)
      + 246158 * cos(2 * Dr - 2 * Mmr)
      - 152138 * cos(2 * Dr - Msr - Mmr) * E
      - 170733 * cos(2 * Dr + Mmr)
      - 204586 * cos(2 * Dr - Msr) * E
      - 129620 * cos(Msr - Mmr) * E
      + 108743 * cos(Dr)
      + 104755 * cos(Msr + Mmr) * E
      + 10321 * cos(2 * Dr - 2 * Fr)
      + 79661 * cos(Mmr - 2 * Fr)
      - 34782 * cos(4 * Dr - Mmr)
      - 23210 * cos(3 * Mmr)
      - 21636 * cos(4 * Dr - 2 * Mmr)
      + 24208 * cos(2 * Dr + Msr - Mmr) * E
      + 30824 * cos(2 * Dr + Msr) * E
      - 8379 * cos(Dr - Mmr)
      - 16675 * cos(Dr + Msr) * E
      - 12831 * cos(2 * Dr - Msr + Mmr) * E
      - 10445 * cos(2 * Dr + 2 * Mmr)
      - 11650 * cos(4 * Dr)
      + 14403 * cos(2 * Dr - 3 * Mmr)
    ) / 1000;
    void E2;
    var eps = (23.43929111 - 0.013004166 * T) * R;
    var sl = Math.sin(lon2 * R), cl = Math.cos(lon2 * R), sb = Math.sin(lat2 * R), cb = Math.cos(lat2 * R);
    var ra = Math.atan2(sl * Math.cos(eps) - (sb / cb) * Math.sin(eps), cl) * 180 / Math.PI; if (ra < 0) ra += 360;
    var dec = Math.asin(sb * Math.cos(eps) + cb * Math.sin(eps) * sl) * 180 / Math.PI;
    var LST = (280.46061837 + 360.98564736629 * (JD - 2451545.0) + lon) % 360; if (LST < 0) LST += 360;
    var HA = LST - ra; if (HA < -180) HA += 360; if (HA > 180) HA -= 360;
    var har = HA * R, dr = dec * R, lr = lat * R;
    var sinAlt = Math.sin(dr) * Math.sin(lr) + Math.cos(dr) * Math.cos(lr) * Math.cos(har);
    var alt = Math.asin(sinAlt) * 180 / Math.PI, cosAlt = Math.cos(Math.asin(sinAlt));
    var sinAz = -Math.cos(dr) * Math.sin(har) / cosAlt, cosAz = (Math.sin(dr) - Math.sin(lr) * sinAlt) / (Math.cos(lr) * cosAlt);
    var az = Math.atan2(sinAz, cosAz) * 180 / Math.PI; if (az < 0) az += 360;
    var age = ((JD - 2451550.1) % 29.53058867 + 29.53058867) % 29.53058867;
    var illum = (1 + Math.cos((age / 29.53058867) * 2 * Math.PI)) / 2;
    var names = ['New', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];
    var phaseName = names[Math.floor(((age / 29.53058867) * 8 + 0.5)) % 8];
    // raDeg/decDeg/distance were computed above and thrown away; both dreamfield consumers then placed
    // the Moon along BALI'S LOCAL sky direction at a FIXED 384,400 km. Measured 2026-07-30 against JPL
    // Horizons: the rendered Moon sat 384,092 km out when the truth was ~397,250 km — 13,000 km too close,
    // and never varying, so its apparent size was constant and perigee/apogee (±5.7%) did not exist.
    // Exposed so a caller can place it GEOCENTRICALLY at its real distance. Additive change; nothing
    // that already reads azimuth/altitude/illum is affected.
    return { azimuth: az, altitude: alt, distance: dist, illum: illum, phaseName: phaseName, moonAge: age,
             raDeg: ra, decDeg: dec, distanceKm: dist };
  }

  // ── pure: the Earth's OWN ROTATION, as an angle ──
  // Greenwich Mean Sidereal Time (IAU 1982 series), degrees. This single number IS the Earth's spin about
  // its core as far as the scene is concerned: the page's frame is Earth-fixed, so everything inertial
  // (the Moon, the planets, the stars, a satellite's ECI position) is carried into it by subtracting this.
  function gmstDeg(date) {
    var JD = julian(date), T = (JD - 2451545.0) / 36525.0;
    var sec = 67310.54841 + (876600 * 3600 + 8640184.812866) * T + 0.093104 * T * T - 6.2e-6 * T * T * T;
    return ((sec / 240.0) % 360 + 360) % 360;
  }
  // ── pure: the Moon's GEOCENTRIC place in the page's Earth-fixed frame, in field units ──
  // Uses the RA/Dec and the VARYING distance moonData already computes, instead of a local bearing and a
  // constant range. Frame convention matches index.html's ll(): x at lon 0, y north, z = −east.
  function moonScenePos(m, date, R) {
    if (!m || m.raDeg == null || !m.distanceKm) return null;
    var lonR = (m.raDeg - gmstDeg(date)) * Math.PI / 180, latR = m.decDeg * Math.PI / 180;
    var r = (m.distanceKm / CONST.EARTH_R_KM) * R, cl = Math.cos(latR);
    return { x: r * cl * Math.cos(lonR), y: r * Math.sin(latR), z: -r * cl * Math.sin(lonR) };
  }

  // ── pure: geodetic (WGS84) → ECEF metres ──
  function geodeticToECEF(latDeg, lonDeg, h) {
    h = h || 0; var lr = latDeg * Math.PI / 180, lo = lonDeg * Math.PI / 180;
    var N = CONST.A_M / Math.sqrt(1 - CONST.ECC_SQ * Math.sin(lr) * Math.sin(lr));
    return { x: (N + h) * Math.cos(lr) * Math.cos(lo), y: (N + h) * Math.cos(lr) * Math.sin(lo), z: (N * (1 - CONST.ECC_SQ) + h) * Math.sin(lr) };
  }

  // ── pure: color-temperature (K) → RGB (0..1), for the sun light ──
  function colorTempRGB(k) {
    var t = k / 1000, r, g, b;
    if (t <= 6.6) { r = 1; g = Math.max(0, Math.min(1, 0.39 + 0.095 * (t - 2))); b = t < 2 ? 0 : Math.max(0, Math.min(1, 0.15 + 0.13 * (t - 2))); }
    else { r = 1; g = 0.83; b = 0.95; }
    return { r: r, g: g, b: b };
  }

  var _T = (typeof THREE !== 'undefined') ? THREE : null;
  function setTHREE(T) { _T = T; }

  // local tangent frame at a lat/lon on a Y-up globe (up = surface normal from centre)
  function frame(latDeg, lonDeg) {
    var T = _T; if (!T) return null;
    var la = latDeg * Math.PI / 180, lo = -lonDeg * Math.PI / 180;
    var up = new T.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)).normalize();
    var north = new T.Vector3(0, 1, 0).sub(up.clone().multiplyScalar(up.y)).normalize();
    if (north.lengthSq() < 1e-6) north = new T.Vector3(0, 0, 1);   // at the poles, pick any tangent
    var east = new T.Vector3().crossVectors(north, up).normalize();
    return { up: up, east: east, north: north };
  }
  function skyDir(fr, azDeg, altDeg) {
    var a = azDeg * Math.PI / 180, e = altDeg * Math.PI / 180;
    return fr.east.clone().multiplyScalar(Math.cos(e) * Math.sin(a))
      .add(fr.north.clone().multiplyScalar(Math.cos(e) * Math.cos(a)))
      .add(fr.up.clone().multiplyScalar(Math.sin(e))).normalize();
  }

  // ── the one-line true sky: adds a sun-driven light + a moon at true position/phase to a scape ──
  // opts: { scene, lat, lon, earthRadius=1, date?, sunLightScale=40, moon=true }
  function sky(THREE, opts) {
    setTHREE(THREE); opts = opts || {};
    var scene = opts.scene, lat = opts.lat, lon = opts.lon;
    var R = opts.earthRadius || 1, fr = frame(lat, lon);
    var sunLight = new THREE.DirectionalLight(0xffffff, 2.2), amb = new THREE.AmbientLight(0x30425a, 0.5);
    scene.add(sunLight); scene.add(amb);
    var moonMesh = null;
    if (opts.moon !== false) {
      moonMesh = new THREE.Mesh(new THREE.SphereGeometry(R * (CONST.MOON_R_KM / CONST.EARTH_R_KM), 32, 32),
        new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.9, emissive: 0x0a0a0a }));
      scene.add(moonMesh);
    }
    var state = { sun: null, moon: null };
    function update(date) {
      date = date || new Date();
      var s = sunData(date, lat, lon), m = moonData(date, lat, lon);
      state.sun = s; state.moon = m;
      var sd = skyDir(fr, s.azimuth, s.altitude);
      sunLight.position.copy(sd.clone().multiplyScalar(R * (opts.sunLightScale || 40)));
      sunLight.intensity = s.altitude > 0 ? 2.2 : 0.05;
      var c = colorTempRGB(s.colorTemp); sunLight.color.setRGB(c.r, c.g, c.b);
      amb.intensity = s.altitude > 0 ? 0.5 : 0.12;
      if (moonMesh) {
        // GEOCENTRIC, at the REAL distance. Bali's local sky direction is right for someone standing in
        // Bali, but this is a view from space and the scene frame is Earth-fixed, so the Moon belongs on
        // its true geocentric bearing (RA − GMST) at its true varying range.
        var mp = moonScenePos(m, date, R);
        if (mp) moonMesh.position.set(mp.x, mp.y, mp.z);
        else moonMesh.position.copy(skyDir(fr, m.azimuth, m.altitude).multiplyScalar(R * (CONST.MOON_DIST_KM / CONST.EARTH_R_KM)));
      }
      return state;
    }
    update(opts.date);
    return { sunLight: sunLight, ambient: amb, moonMesh: moonMesh, frame: fr, update: update, get sun() { return state.sun; }, get moon() { return state.moon; } };
  }

  var API = { CONST: CONST, julian: julian, sunData: sunData, moonData: moonData, gmstDeg: gmstDeg, moonScenePos: moonScenePos, geodeticToECEF: geodeticToECEF, colorTempRGB: colorTempRGB, setTHREE: setTHREE, frame: frame, skyDir: skyDir, sky: sky };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Celestial = API;

  // self-test: node celestial.js  (validated against timeanddate.com / known astronomy)
  if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var BALI = { lat: -8.525464, lon: 115.256483 };
    // ── THE MOON, against JPL Horizons (geocentric, CENTER='500@399') ──
    // Master asked for the Moon's position to be checked. Fetched 2026-07-30:
    //   00:00 UTC  RA 313.85272°  Dec -19.09549°  delta 0.00266411996977 AU (398,540 km)
    //   12:00 UTC  RA 319.87398°  Dec -16.79110°  delta 0.00265445252953 AU (397,094 km)
    // Tolerances are what this series actually delivers once extended and precessed to J2000: RA/Dec
    // inside 0.05° and range inside 300 km. Two systematic errors were found by these very numbers —
    // a 0.51° miss from the truncated 6-term series, then a residual CONSTANT 0.355° which was the
    // precession since J2000 (the Moon was in coordinates of date while everything else is J2000).
    [['2026-07-30T00:00:00Z', 313.85272, -19.09549, 398540],
     ['2026-07-30T12:00:00Z', 319.87398, -16.79110, 397094]].forEach(function (row) {
      var m = moonData(new Date(row[0]), BALI.lat, BALI.lon);
      var dRA = Math.abs(((m.raDeg - row[1]) % 360 + 540) % 360 - 180) * Math.cos(row[2] * Math.PI / 180);
      assert.ok(dRA < 0.05, 'moon RA at ' + row[0] + ': got ' + m.raDeg.toFixed(3) + ' want ' + row[1] + ' (Δ' + dRA.toFixed(3) + '°)');
      assert.ok(Math.abs(m.decDeg - row[2]) < 0.05, 'moon Dec at ' + row[0] + ': got ' + m.decDeg.toFixed(3) + ' want ' + row[2]);
      assert.ok(Math.abs(m.distanceKm - row[3]) < 300, 'moon distance at ' + row[0] + ': got ' + Math.round(m.distanceKm) + ' want ' + row[3]);
    });
    // the range must actually MOVE across a month — perigee/apogee are ~50,000 km apart
    var lo = 1e9, hi = 0;
    for (var dd = 0; dd < 30; dd++) {
      var r = moonData(new Date(Date.UTC(2026, 6, 1 + dd)), BALI.lat, BALI.lon).distanceKm;
      lo = Math.min(lo, r); hi = Math.max(hi, r);
    }
    assert.ok(lo < 372000 && hi > 400000, 'moon range spans perigee to apogee (' + Math.round(lo) + '-' + Math.round(hi) + ' km)');
    // GMST: the Earth's own spin. One sidereal day is 23h56m04s, so 6 h advances 90.25°, not 90°.
    var g1 = gmstDeg(new Date('2026-07-30T00:00:00Z')), g2 = gmstDeg(new Date('2026-07-30T06:00:00Z'));
    assert.ok(Math.abs(((g2 - g1) + 360) % 360 - 90.2464) < 0.01, 'GMST advances 90.25° in 6 h (sidereal, not solar)');
    // and the geocentric placement must sit at the right RANGE, in field units (R = 100 → 1 u = 63.71 km)
    var mp = moonScenePos(moonData(new Date('2026-07-30T00:00:00Z'), BALI.lat, BALI.lon), new Date('2026-07-30T00:00:00Z'), 100);
    var rr = Math.sqrt(mp.x * mp.x + mp.y * mp.y + mp.z * mp.z);
    assert.ok(Math.abs(rr * 63.71 - 398540) < 400, 'moon scene radius is its true range (' + Math.round(rr * 63.71) + ' km)');
    // Bali local noon (UTC+8 → 04:00 UTC), late July: Sun high, declination ~+20°
    var noon = sunData(new Date('2026-07-20T04:00:00Z'), BALI.lat, BALI.lon);
    assert.ok(noon.altitude > 45, 'Bali noon sun is high (got ' + noon.altitude.toFixed(1) + '°)');
    assert.ok(noon.dec > 18 && noon.dec < 22, 'July sun declination near +20° (got ' + noon.dec.toFixed(1) + ')');
    assert.ok(noon.isDaytime, 'noon is day');
    // Bali local midnight (16:00 UTC): sun below horizon
    var mid = sunData(new Date('2026-07-20T16:00:00Z'), BALI.lat, BALI.lon);
    assert.ok(mid.altitude < 0, 'Bali midnight sun below horizon (got ' + mid.altitude.toFixed(1) + ')');
    // Equinox equator noon → sun near zenith
    var eq = sunData(new Date('2026-03-20T12:00:00Z'), 0, 0);
    assert.ok(eq.altitude > 80, 'equinox equator noon near zenith (got ' + eq.altitude.toFixed(1) + ')');
    // Moon distance in real bounds
    var mo = moonData(new Date('2026-07-20T12:00:00Z'), BALI.lat, BALI.lon);
    assert.ok(mo.distance > 356000 && mo.distance < 407000, 'moon distance in perigee-apogee range (got ' + mo.distance.toFixed(0) + ')');
    assert.ok(mo.illum >= 0 && mo.illum <= 1, 'illum in [0,1]');
    // ECEF: north pole → z ≈ polar radius, x/y ≈ 0
    var np = geodeticToECEF(90, 0, 0);
    assert.ok(Math.abs(np.z - 6356752) < 2000 && Math.abs(np.x) < 1, 'ECEF north pole (z=' + np.z.toFixed(0) + ')');
    // color temp: warm sunset < cool midday in green channel
    assert.ok(colorTempRGB(2500).g < colorTempRGB(6000).g, 'warmer = less green');
    console.log('celestial self-test: 9/9 OK — the sky is true (Bali noon sun ' + noon.altitude.toFixed(1) + '°, moon ' + mo.distance.toFixed(0) + 'km ' + mo.phaseName + ')');
  }
})(typeof window !== 'undefined' ? window : globalThis);
