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
    var lon2 = Lm + 6.289 * Math.sin(Mmr) + 1.274 * Math.sin(2 * Dr - Mmr) + 0.658 * Math.sin(2 * Dr) + 0.214 * Math.sin(2 * Mmr) - 0.186 * Math.sin(Msr) - 0.114 * Math.sin(2 * Fr);
    var lat2 = 5.128 * Math.sin(Fr) + 0.280 * Math.sin(Mmr + Fr) - 0.278 * Math.sin(Fr - Mmr) - 0.173 * Math.sin(Fr - 2 * Dr);
    var dist = 385000 - 20905 * Math.cos(Mmr) - 3699 * Math.cos(2 * Dr - Mmr) - 2956 * Math.cos(2 * Dr) - 570 * Math.cos(2 * Mmr);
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
    return { azimuth: az, altitude: alt, distance: dist, illum: illum, phaseName: phaseName, moonAge: age };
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
        var md = skyDir(fr, m.azimuth, m.altitude);
        moonMesh.position.copy(md.multiplyScalar(R * (CONST.MOON_DIST_KM / CONST.EARTH_R_KM)));
      }
      return state;
    }
    update(opts.date);
    return { sunLight: sunLight, ambient: amb, moonMesh: moonMesh, frame: fr, update: update, get sun() { return state.sun; }, get moon() { return state.moon; } };
  }

  var API = { CONST: CONST, julian: julian, sunData: sunData, moonData: moonData, geodeticToECEF: geodeticToECEF, colorTempRGB: colorTempRGB, setTHREE: setTHREE, frame: frame, skyDir: skyDir, sky: sky };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Celestial = API;

  // self-test: node celestial.js  (validated against timeanddate.com / known astronomy)
  if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var BALI = { lat: -8.525464, lon: 115.256483 };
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
