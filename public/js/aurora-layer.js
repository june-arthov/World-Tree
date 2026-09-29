/* aurora-layer.js — the LIVING SKY: NOAA OVATION auroral oval as a glowing point
   cloud on the field's Earth. Fetches /api/earth/aurora (keyless, cached) and paints
   the lit cells as additive points, green → magenta by intensity — the planet's breath
   at the poles. Rides earthRoot so it turns with the globe.

   Self-boots: polls for THREE + earthRoot (both arrive async), then refreshes the oval
   every 15 minutes (the aurora is a slow beast).
*/
(function () {
  'use strict';
  var T = window.THREE || null;
  var points = null;
  var booted = false;
  var REFRESH_MS = 15 * 60 * 1000;

  // green → cyan → magenta by intensity (a real aurora's spectral climb)
  function colorFor(i) {
    i = Math.max(0, Math.min(1, i));
    return [0.15 + i * 0.85, 1.0 - i * 0.55, 0.45 + i * 0.45];
  }

  function render(j) {
    if (!j || !j.points || !j.points.length) return;
    var root = window.__earthRoot || window.__dfScene;
    if (!root || !T) return;
    if (points) { try { root.remove(points); points.geometry.dispose(); points.material.dispose(); } catch (e) {} }

    var n = j.points.length;
    var geo = new T.BufferGeometry();
    var pos = new Float32Array(n * 3);
    var col = new Float32Array(n * 3);
    for (var k = 0; k < n; k++) {
      var p = j.points[k];
      pos[k * 3] = p.x * 1.006;
      pos[k * 3 + 1] = p.y * 1.006;
      pos[k * 3 + 2] = p.z * 1.006;
      var c = colorFor(p.i);
      col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));

    var mat = new T.PointsMaterial({
      size: 1.7, sizeAttenuation: false, vertexColors: true,
      transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false
    });
    points = new T.Points(geo, mat);
    points.name = 'aurora-oval';
    root.add(points);
    window.__aurora = points;
    try { console.log('[aurora-layer] ' + n + ' lit cells · observed ' + (j.observed || '?') + (j.cached ? ' (cached)' : '')); } catch (e) {}
  }

  function load() {
    if (typeof fetch !== 'function') return;
    fetch('/api/earth/aurora').then(function (r) { return r.json(); }).then(render).catch(function () {});
  }

  function poll() {
    if (booted) return;
    if (window.__earthRoot && window.THREE) {
      booted = true;
      load();
      setInterval(load, REFRESH_MS);
    }
  }

  function boot() {
    poll();
    setInterval(poll, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
