/* scale.js — the SCALE LADDER: one source of truth for the relative scale between the planet and
   everything living on/around it. The field renders ONE scale domain (R=100 units = Earth's
   6,371 km), so 1 unit = 63.7 km. That is why a head-sized ship reads as a country — the ladder
   makes the REAL size of every object legible, and is the foundation the log-depth + scale-domain
   phases build on. See rnd/SCALE-SYSTEMS-RND.md.
*/
(function (root) {
  'use strict';

  var R = 100;                          // Earth radius, field units
  var EARTH_RADIUS_M = 6371000;         // real mean Earth radius, metres
  var UNITS_PER_M = R / EARTH_RADIUS_M; // ~1.57e-5 units per metre

  var SCALE = {
    R: R,
    EARTH_RADIUS_M: EARTH_RADIUS_M,
    UNITS_PER_M: UNITS_PER_M,
    KM_PER_UNIT: (1 / UNITS_PER_M) / 1000, // 63.71 km per field unit

    unitsToMeters: function (u) { return u / UNITS_PER_M; },
    metersToUnits: function (m) { return m * UNITS_PER_M; },
    unitsToKm: function (u) { return u / UNITS_PER_M / 1000; },
    kmToUnits: function (km) { return km * 1000 * UNITS_PER_M; },

    // The registry: each object's REAL size in metres (the thing it *is*), independent of how big
    // it renders in the field. The compass/HUD use this to label the true scale.
    real: {
      earth: 2 * EARTH_RADIUS_M, // diameter
      moon: 3474000,
      xela: 18,                  // a small starship
      percy: 0.2,                // a human head
      scout: 0.4,                // a scout vessel
      dreamball: 0.05,           // a handheld orb
      human: 1.7
    },

    // the scale it *renders* at in the field (units) — for a real-size object this is
    // metersToUnits(real), but the field currently inflates objects for orbit visibility.
    renderUnits: function (name) {
      var m = this.real[name];
      return m == null ? null : m * UNITS_PER_M;
    },

    // human-readable size: 6371 km / 18 m / 20 cm
    formatSize: function (m) {
      if (m == null) return '—';
      if (m >= 1e6) return (m / 1e6).toFixed(1) + ' Mm';
      if (m >= 1000) return (m / 1000).toFixed(0) + ' km';
      if (m >= 1) return m.toFixed(1) + ' m';
      return (m * 100).toFixed(0) + ' cm';
    },

    // real metres that a given field-unit distance represents
    distanceUnitsToKm: function (u) { return u * this.KM_PER_UNIT; },

    // altitude of a world position above the surface, in km (negative = below/inside)
    altitudeKm: function (pos) {
      if (!pos) return null;
      return (pos.length() - R) * this.KM_PER_UNIT;
    }
  };

  root.SCALE = SCALE;
  if (typeof module !== 'undefined' && module.exports) module.exports = SCALE;

  // ── self-test (matches the field-scale-card/probe/lever pattern) ──────────
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.ok(Math.abs(SCALE.KM_PER_UNIT - 63.71) < 0.01, '1 unit = 63.71 km');
    assert.ok(Math.abs(SCALE.unitsToKm(1) - 63.71) < 0.01, 'unitsToKm(1) = 63.71 km');
    assert.ok(Math.abs(SCALE.kmToUnits(63.71) - 1) < 1e-6, 'kmToUnits round-trips');
    assert.ok(Math.abs(SCALE.metersToUnits(0.2) - 3.14e-6) < 1e-8, 'Percy 0.2 m = 3.14e-6 units (the real-size head)');
    assert.strictEqual(SCALE.formatSize(0.2), '20 cm', 'Percy renders "20 cm"');
    assert.strictEqual(SCALE.formatSize(18), '18.0 m', 'XELA renders "18.0 m"');
    assert.strictEqual(SCALE.formatSize(6371000), '6.4 Mm', 'Earth renders "6.4 Mm"');
    assert.strictEqual(SCALE.formatSize(null), '—');
    assert.strictEqual(SCALE.real.percy, 0.2);
    assert.strictEqual(SCALE.real.xela, 18);
    assert.ok(Math.abs(SCALE.distanceUnitsToKm(6.4) - 407.74) < 0.1, '6.4 units = 407.7 km');
    assert.ok(Math.abs(SCALE.altitudeKm({ length: function () { return 100; } })) < 1e-9, 'at surface = 0 km');
    assert.ok(Math.abs(SCALE.altitudeKm({ length: function () { return 200; } }) - 6371) < 1, '1R up = 6371 km');
    assert.strictEqual(SCALE.altitudeKm(null), null);
    console.log('🟢 scale.js PASS — 1u=63.71km, Percy 0.2m=20cm, XELA 18m, altitude(1R)=6371km, real-size registry');
  }
})(typeof window !== 'undefined' ? window : globalThis);
