/* dreamfield1-presence.js — the swarm's differential presence (pure, dual-mode).
 *
 * spacexr P3 — the C-SIDE analog: spacexr learns cell-type-specific differential expression along a
 * covariate (spatial position); the dreamfield's covariate is the ALTITUDE BAND (the graticule).
 * This module buckets a fleet of scouts (class + altitude) into the named bands and reports the
 * class MIXTURE per band — "who is where", as a decomposition, not a head-count.
 *
 *   presenceByBand(entries)      -> { total, bands: { <band>: { total, classes: {<class>: {count, share}} } } }
 *   differential(presence, cls)  -> how one class's share shifts across bands (the C-SIDE readout)
 *   presenceText(presence)       -> a one-line "this fleet thins to <class> far out"
 *
 * Node self-test: `node public/dreamfield1/dreamfield1-presence.js`
 */
(function (root) {
  'use strict';
  var Grat = (typeof module !== 'undefined' && module.exports)
    ? require('./dreamfield1-graticule.js') : (root.Dreamfield1Graticule);

  // entries: [{ class, altKm }]; bandFor(altKm) -> band key (defaults to the graticule ladder)
  function presenceByBand(entries, bandForFn) {
    var bandFor = bandForFn || (Grat && Grat.bandFor) || (function () { return { key: 'unknown' }; });
    var bands = {};
    (entries || []).forEach(function (e) {
      var b0 = bandFor(e.altKm);
      var k = (b0 && b0.key) || String(b0) || 'unknown';
      var b = bands[k] = bands[k] || { total: 0, classes: {} };
      b.total++;
      b.classes[e.class] = (b.classes[e.class] || 0) + 1;
    });
    var keys = Object.keys(bands);
    keys.forEach(function (k) {
      var b = bands[k];
      Object.keys(b.classes).forEach(function (c) {
        b.classes[c] = { count: b.classes[c], share: +(b.classes[c] / b.total).toFixed(4) };
      });
    });
    return { total: (entries || []).length, bands: bands, bandKeys: keys };
  }

  // how one class's share shifts across the bands (differential presence — the C-SIDE shape)
  function differential(presence, className) {
    var rows = [];
    (presence && presence.bandKeys || []).forEach(function (k) {
      var b = presence.bands[k];
      var c = b.classes[className];
      rows.push({ band: k, share: c ? c.share : 0, count: c ? c.count : 0 });
    });
    return rows;
  }

  // a one-line readout: each band, its dominant class + share
  function presenceText(presence) {
    return (presence && presence.bandKeys || []).map(function (k) {
      var b = presence.bands[k];
      var keys = Object.keys(b.classes);
      if (!keys.length) return k + ': —';
      var top = keys.sort(function (a, x) { return b.classes[x].count - b.classes[a].count; })[0];
      return k + ': ' + top + ' ' + Math.round(b.classes[top].share * 100) + '%';
    }).join(' · ');
  }

  var API = { presenceByBand: presenceByBand, differential: differential, presenceText: presenceText };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') root.Dreamfield1Presence = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    // three bands, three classes — the fleet spreads across the ladder
    var entries = [
      { class: 'sentinel', altKm: 500 },        // orbit
      { class: 'sentinel', altKm: 600 },        // orbit
      { class: 'sentinel', altKm: 700 },        // orbit
      { class: 'warden',   altKm: 8000 },       // marble
      { class: 'honeypot', altKm: 400000 }      // cislunar
    ];
    var p = presenceByBand(entries);
    assert.strictEqual(p.total, 5, 'five scouts');
    assert.strictEqual(p.bands.orbit.total, 3, 'three in orbit');
    assert.strictEqual(p.bands.orbit.classes.sentinel.count, 3, 'all three are sentinels');
    assert.strictEqual(p.bands.orbit.classes.sentinel.share, 1, 'orbit is pure sentinel');
    assert.strictEqual(p.bands.marble.classes.warden.share, 1, 'marble is pure warden');
    assert.strictEqual(p.bands.cislunar.classes.honeypot.share, 1, 'cislunar is pure honeypot');

    // differential presence: the sentinel share is 1 in orbit, 0 elsewhere
    var d = differential(p, 'sentinel');
    var orbitRow = d.filter(function (r) { return r.band === 'orbit'; })[0];
    var marbleRow = d.filter(function (r) { return r.band === 'marble'; })[0];
    assert.strictEqual(orbitRow.share, 1, 'sentinel differential: 100% in orbit');
    assert.strictEqual(marbleRow.share, 0, 'sentinel differential: 0% in the marble band');

    // the one-liner
    assert.strictEqual(presenceText(p), 'orbit: sentinel 100% · marble: warden 100% · cislunar: honeypot 100%', 'one-line presence');

    // empty fleet is honest
    assert.strictEqual(presenceByBand([]).total, 0, 'empty fleet');

    console.log('🟢 dreamfield1-presence PASS — the swarm\'s differential presence: class mixture per altitude band');
  }
})(typeof window !== 'undefined' ? window : globalThis);
