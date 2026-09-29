/* weather-layer.js — the LIVING WEATHER: current conditions at the dreamfield's anchor
   cities, as spatial markers on the field's Earth. Fetches /api/earth/weather (Open-Meteo,
   keyless, cached) and registers each city with the existing spatial-marker overlay —
   colour-coded by temperature (cold blue → hot red), titled with temp + condition + wind.

   Reuses window.__spatialMarkers (mounted by spatial-markers.js), so the markers inherit
   projection, off-screen clamping, pulses, and the layer toggle ('weather').
*/
(function () {
  'use strict';

  // -35°C → +45°C maps blue → green → yellow → red (hue 210° → 0°)
  function colorFor(temp) {
    if (temp == null || isNaN(temp)) return '#7a8ba0';
    var t = Math.max(-35, Math.min(45, temp));
    var v = (t + 35) / 80;
    var hue = 210 - v * 210;
    return 'hsl(' + hue + ', 85%, 60%)';
  }

  function labelFor(c) {
    if (c.temp == null) return c.name + ' · offline';
    return c.name + ' · ' + c.temp + '°C ' + c.cond.glyph + ' ' + c.cond.label + ' · wind ' + c.wind + ' km/h';
  }

  function render(j) {
    if (!j || !j.cities || !window.__spatialMarkers) return;
    j.cities.forEach(function (c) {
      if (!c || !c.pos) return;
      window.__spatialMarkers.register('weather:' + c.name, c.pos, colorFor(c.temp), labelFor(c), Math.max(1, (c.wind || 0) / 12), 'weather', {
        name: c.name,
        temp: c.temp == null ? '—' : c.temp + '°C',
        wind: c.wind == null ? '—' : c.wind + ' km/h' + (c.windDir != null ? ' @ ' + c.windDir + '°' : ''),
        condition: c.cond ? c.cond.glyph + ' ' + c.cond.label : '—'
      });
    });
  }

  function load() {
    if (typeof fetch !== 'function') return;
    fetch('/api/earth/weather').then(function (r) { return r.json(); }).then(render).catch(function () {});
  }

  var booted = false;
  function poll() {
    if (booted) return;
    if (window.__spatialMarkers) {
      booted = true;
      load();
      setInterval(load, 15 * 60 * 1000);
    }
  }

  function boot() { poll(); setInterval(poll, 1500); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
