// earth-pulse.js — the living Earth: real quakes, fires, storms as markers on the planet.
//
// The OSIRIS adaptation's one adopted idea: the field's Earth stops being a static skin and becomes
// a live body. This fetches /api/earth/events (USGS quakes + NASA EONET fires/storms, keyless, cached)
// and registers each event as a spatial marker at its geo→field position — red for a quake, orange
// for a fire, violet for a storm. The existing spatial-marker overlay does the rest (projection,
// sigma fade, off-screen compass). The planet pulses with what is actually happening.
(function (root) {
  'use strict';

  var COLORS = { quake: '#e0554f', fire: '#ff8c42', storm: '#7170ff', place: '#55bb77' };

  function mount(opts) {
    opts = opts || {};
    fetch('/api/earth/events').then(function (r) { return r.json(); }).then(function (j) {
      if (!root.__spatialMarkers) return;
      (j.events || []).forEach(function (e, i) {
        if (!e.pos) return;
        var label = (e.kind === 'quake' ? 'M' + (e.mag || '?') + ' ' : '') + (e.place || e.kind);
        root.__spatialMarkers.register('earth:' + i, e.pos, COLORS[e.kind] || '#d4af37', label, e.mag || (e.kind === 'place' ? 1 : (e.kind === 'fire' ? 2 : 1)), e.kind === 'place' ? 'places' : 'event', {
          name: e.place || e.kind,
          kind: e.kind,
          magnitude: e.mag != null ? 'M' + e.mag : '—',
          location: (e.lat != null && e.lon != null) ? e.lat.toFixed(2) + '°, ' + e.lon.toFixed(2) + '°' : '—',
          time: e.time ? new Date(e.time).toISOString().slice(0, 16).replace('T', ' ') + 'Z' : '—'
        });
      });
    }).catch(function () {});
    return { refresh: function () { /* the planet is slow; the cache holds it */ } };
  }

  root.EarthPulse = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount };

  // self-boot once the marker overlay is up
  var _tries = 0;
  (function boot() {
    if (root.__spatialMarkers) { if (!root.__earthPulse) root.__earthPulse = mount({}); }
    else if (++_tries < 300) setTimeout(boot, 500);
  })();
})(typeof window !== 'undefined' ? window : globalThis);
