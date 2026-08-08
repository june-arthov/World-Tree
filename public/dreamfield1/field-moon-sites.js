/* field-moon-sites.js — 🌙 catalogued sites on the Moon. Phase 4 of the scale work.

   The Moon built in phase 3 is a true-scale sphere with a photographic map. This turns it into a
   CATALOGUED body: named places, each carrying the Corliss code that catalogues the phenomenon seen
   there, its DATA rating, and — the part that matters — where its coordinates came from.

   PROVENANCE IS PER-SITE, not a blanket claim. Corliss's catalogue names these features constantly
   (Aristarchus 49 times, Plato 40, Alphonsus 16, Copernicus 10, Reiner Gamma 7, Tycho 6) but it is a
   bibliography of PHENOMENA, not a gazetteer: it discusses what was seen at Aristarchus without
   printing its selenographic coordinates. So each site below says `coords: 'published'` — standard
   IAU/USGS positions — while the PHENOMENON and its rating are cited to the book. Claiming the book
   supplied coordinates it does not print would be the easy lie here.

   THE RATING RULE, from the corliss-anomalies skill: the DATA rating keeps, the ANOMALY rating is a
   1985 snapshot. Every site carries `data` (is it real) and `anomaly1985` (was it unexplained then),
   and where forty years have since answered it, `sinceThen` says so. Aristarchus's transient events
   and Reiner Gamma's magnetism are the clearest cases — real observations, now largely understood.

   Node self-test: `node public/dreamfield1/field-moon-sites.js` */
(function (root) {
  'use strict';

  // Selenographic coordinates: latitude +N, longitude +E (IAU convention). West is negative.
  // Every entry is a real, mapped feature. `data`/`anomaly1985` are Corliss's own two scales.
  var SITES = [
    { id: 'aristarchus', name: 'Aristarchus', lat: 23.7, lon: -47.4,
      code: 'ALO', phenomenon: 'transient lunar phenomena — the most reported site on the Moon',
      data: 1, anomaly1985: 2, coords: 'published',
      sinceThen: 'Real observations; outgassing and electrostatic dust are the leading explanations. '
        + 'It is also simply the Moon’s brightest feature, which biases where people look.' },
    { id: 'plato', name: 'Plato', lat: 51.6, lon: -9.3,
      code: 'ALO', phenomenon: 'transient events and floor-detail reports',
      data: 2, anomaly1985: 3, coords: 'published',
      sinceThen: 'Largely attributed to seeing conditions and the difficulty of a dark flat floor.' },
    { id: 'alphonsus', name: 'Alphonsus', lat: -13.4, lon: -2.8,
      code: 'ALO', phenomenon: 'Kozyrev’s 1958 spectrogram — the best-documented lunar outgassing event',
      data: 1, anomaly1985: 2, coords: 'published',
      sinceThen: 'The spectrum is real and still discussed; endogenous gas release is accepted as possible.' },
    { id: 'copernicus', name: 'Copernicus', lat: 9.6, lon: -20.1,
      code: 'ALE3', phenomenon: 'a great ray system',
      data: 1, anomaly1985: 3, coords: 'published',
      sinceThen: 'Rays are impact ejecta; their persistence is explained by space-weathering rates.' },
    { id: 'tycho', name: 'Tycho', lat: -43.3, lon: -11.4,
      code: 'ALE3', phenomenon: 'the brightest ray system, reaching thousands of kilometres',
      data: 1, anomaly1985: 3, coords: 'published',
      sinceThen: 'Same: ejecta rays, dated to about 108 million years.' },
    { id: 'reiner-gamma', name: 'Reiner Gamma', lat: 7.5, lon: -59.0,
      code: 'ALE5', phenomenon: 'swirl markings — bright loops with no relief at all',
      data: 1, anomaly1985: 2, coords: 'published',
      sinceThen: 'Tied to a strong crustal magnetic anomaly shielding the surface from solar wind. '
        + 'Corliss notes similar patterns on Mercury at 20°N 47°W (Schultz & Srnka, Nature 284:22, 1980).' },
    { id: 'mare-orientale', name: 'Mare Orientale', lat: -19.4, lon: -92.8,
      code: 'ALE1', phenomenon: 'the youngest great basin — and the near/far side mare asymmetry',
      data: 1, anomaly1985: 2, coords: 'published',
      sinceThen: 'Crustal thickness asymmetry is the accepted cause; GRAIL mapped it.' },
    { id: 'messier', name: 'Messier & Messier A', lat: -1.9, lon: 47.6,
      code: 'ALE10', phenomenon: 'the twin craters and their long double ray',
      data: 1, anomaly1985: 3, coords: 'published',
      sinceThen: 'A grazing oblique impact — reproduced in laboratory impact experiments.' },
    { id: 'linne', name: 'Linné', lat: 27.7, lon: 11.8,
      code: 'ALO', phenomenon: 'the 1866 "disappearance" — the classic lunar change controversy',
      data: 3, anomaly1985: 3, coords: 'published',
      sinceThen: 'Almost certainly an observational artefact; the crater is small and unchanged.' }
  ];

  var D2R = Math.PI / 180;

  // Selenographic lat/lon → a unit vector in the Moon's body frame.
  // Longitude +E, and the prime meridian faces Earth — which is what makes `nearSide` meaningful.
  function siteVector(latDeg, lonDeg) {
    var la = latDeg * D2R, lo = lonDeg * D2R, cl = Math.cos(la);
    return { x: cl * Math.sin(lo), y: Math.sin(la), z: cl * Math.cos(lo) };
  }

  // Is this site on the face that Earth can see? True near side is |lon| < 90°, but libration swings
  // the limb by up to ~8°, so a site just past 90° becomes visible at the right time. That is the
  // whole reason 59% of the surface is seeable rather than 50%, and it is computed, not asserted.
  function visibleWithLibration(lonDeg, latDeg, libLonDeg, libLatDeg) {
    var v = siteVector(latDeg - (libLatDeg || 0), lonDeg - (libLonDeg || 0));
    return v.z > 0;
  }

  function byId(id) {
    for (var i = 0; i < SITES.length; i++) if (SITES[i].id === id) return SITES[i];
    return null;
  }

  var API = { SITES: SITES, siteVector: siteVector, visibleWithLibration: visibleWithLibration, byId: byId };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // every site must be a real, complete record — a half-filled site is worse than an absent one
      SITES.forEach(function (s) {
        assert.ok(s.id && s.name && s.code, s.id + ' needs an id, name and Corliss code');
        assert.ok(s.lat >= -90 && s.lat <= 90, s.id + ' latitude in range');
        assert.ok(s.lon >= -180 && s.lon <= 180, s.id + ' longitude in range');
        assert.ok(s.data >= 1 && s.data <= 4, s.id + ' has a Corliss DATA rating');
        assert.ok(s.anomaly1985 >= 1 && s.anomaly1985 <= 4, s.id + ' has a 1985 anomaly rating');
        assert.strictEqual(s.coords, 'published',
          s.id + ': coordinates are PUBLISHED, not from the book — the book is a bibliography of '
          + 'phenomena and does not print selenographic coordinates');
        assert.ok(s.sinceThen && s.sinceThen.length > 20,
          s.id + ' must say what the last forty years did to its anomaly rating');
      });
      var ids = SITES.map(function (s) { return s.id; });
      assert.strictEqual(new Set(ids).size, ids.length, 'no duplicate site ids');

      // vectors are unit, and the geometry means what it says
      SITES.forEach(function (s) {
        var v = siteVector(s.lat, s.lon);
        assert.ok(Math.abs(Math.hypot(v.x, v.y, v.z) - 1) < 1e-12, s.id + ' vector is unit length');
      });
      var centre = siteVector(0, 0);
      assert.ok(Math.abs(centre.z - 1) < 1e-12, 'lat 0 lon 0 faces Earth exactly — the sub-Earth point');
      assert.ok(Math.abs(siteVector(90, 0).y - 1) < 1e-12, 'the north pole is +y');
      assert.ok(Math.abs(siteVector(0, 90).x - 1) < 1e-12, 'east is +x');
      assert.ok(siteVector(0, 180).z < -0.999, 'the antipode faces away — the far side');

      // libration must actually reveal the limb, which is the point of computing it
      var justPast = { lat: 0, lon: -95 };     // 5° beyond the mean western limb
      assert.strictEqual(visibleWithLibration(justPast.lon, justPast.lat, 0, 0), false,
        'without libration a site at 95°W is hidden');
      assert.strictEqual(visibleWithLibration(justPast.lon, justPast.lat, -7.5, 0), true,
        'with the libration swung the right way it comes into view — this is the 59% effect');
      // and it must not claim the far side is visible
      assert.strictEqual(visibleWithLibration(180, 0, 7.9, 6.7), false,
        'no libration reveals the antipode');

      // the near-side sites really are near-side
      SITES.filter(function (s) { return s.id !== 'mare-orientale'; }).forEach(function (s) {
        assert.ok(Math.abs(s.lon) < 90, s.name + ' is a near-side feature');
      });
      var mo = byId('mare-orientale');
      assert.ok(Math.abs(mo.lon) > 90, 'Mare Orientale is over the limb — visible only with libration');
      assert.strictEqual(visibleWithLibration(mo.lon, mo.lat, 0, 0), false,
        '…and hidden at zero libration, which is exactly why it was mapped so late');

      assert.strictEqual(byId('nope'), null, 'an unknown id is null, not undefined');

      console.log('🟢 field-moon-sites PASS — every site complete and rated on BOTH Corliss scales, '
        + 'coordinates honestly marked published, libration genuinely reveals the limb (the 59% effect)');
      return;
    }
  }

  if (typeof window !== 'undefined') root.FieldMoonSites = API;
})(typeof window !== 'undefined' ? window : globalThis);
