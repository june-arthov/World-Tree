/* coords.js — BDF three-layer coordinate stack (scroll §3).
 * Geodetic (WGS84) <-> ECEF <-> tile-relative, for planet-scale float32-safe rendering.
 * Dual-mode: browser global `CoordStack` or CommonJS require. Pure, no deps.
 */
(function (root) {
  'use strict';

  var WGS84 = {
    A: 6378137.0,               // semi-major axis (m)
    F: 1 / 298.257223563,       // flattening
    B: 6356752.314245,          // semi-minor axis (m)
    E2: 0.00669437999014,       // first eccentricity²
    E2_SECOND: 0.00673949674227 // second eccentricity²
  };
  var D2R = Math.PI / 180, R2D = 180 / Math.PI;
  var ORIGIN_SHIFT = 20037508.34; // half web-mercator extent, for tile indexing

  function N(sinPhi) { return WGS84.A / Math.sqrt(1 - WGS84.E2 * sinPhi * sinPhi); }

  // Geodetic (deg, deg, m) -> ECEF (m)
  function geoToECEF(lat, lng, h) {
    h = h || 0;
    var phi = lat * D2R, lam = lng * D2R, sp = Math.sin(phi), cp = Math.cos(phi);
    var n = N(sp);
    return {
      x: (n + h) * cp * Math.cos(lam),
      y: (n + h) * cp * Math.sin(lam),
      z: (n * (1 - WGS84.E2) + h) * sp
    };
  }

  // ECEF (m) -> Geodetic (deg, deg, m) via Bowring's method
  function ecefToGeo(x, y, z) {
    var p = Math.sqrt(x * x + y * y);
    if (p < 1e-9) return { lat: z >= 0 ? 90 : -90, lng: 0, alt: Math.abs(z) - WGS84.B };
    var theta = Math.atan2(z * WGS84.A, p * WGS84.B);
    var st = Math.sin(theta), ct = Math.cos(theta);
    var phi = Math.atan2(z + WGS84.E2_SECOND * WGS84.B * st * st * st,
                         p - WGS84.E2 * WGS84.A * ct * ct * ct);
    var lam = Math.atan2(y, x);
    var n = N(Math.sin(phi));
    var alt = p / Math.cos(phi) - n;
    return { lat: phi * R2D, lng: lam * R2D, alt: alt };
  }

  // tile sizing
  function tileSize(level) { return (2 * Math.PI * WGS84.A) / Math.pow(2, level); }
  function chooseTileLevel(alt) {
    if (alt > 100000) return 0; if (alt > 10000) return 4; if (alt > 1000) return 8;
    if (alt > 100) return 12; if (alt > 10) return 16; return 20;
  }
  // ECEF -> tile-relative (float32-safe local coords)
  function ecefToTileRelative(e, level) {
    var size = tileSize(level), half = size / 2;
    var tileX = Math.floor((e.x + ORIGIN_SHIFT) / size);
    var tileY = Math.floor((e.y + ORIGIN_SHIFT) / size);
    return {
      tileX: tileX, tileY: tileY, level: level,
      localX: e.x - (tileX * size - ORIGIN_SHIFT) - half,
      localY: e.y - (tileY * size - ORIGIN_SHIFT) - half,
      localZ: e.z
    };
  }

  var API = { WGS84: WGS84, geoToECEF: geoToECEF, ecefToGeo: ecefToGeo,
    tileSize: tileSize, chooseTileLevel: chooseTileLevel, ecefToTileRelative: ecefToTileRelative };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CoordStack = API;
})(typeof window !== 'undefined' ? window : globalThis);
