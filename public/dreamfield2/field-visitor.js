/* ══════════════════════════════════════════════════════════════
   field-visitor.js — ⌖ YOU. The view rotates to where the visitor actually is.

   Master: "Implement rotation based on visitors' IP addresses."

   WHAT ROTATES, precisely: the CAMERA, not the Earth. The globe's own rotation follows the clock and the IAU
   prime meridian — that is a physical fact and must not be bent to suit a viewer. What the visitor's location
   changes is where you are looking FROM: the camera swings around to put your own patch of the Earth under
   it, and a marker sits on it. So the planet is correct and the arrival is personal.

   THE LOOKUP is server-side and coarse by design — see server/services/visitor-place.js. Only the /24 prefix
   ever leaves the box, the browser never talks to a geolocation provider, and a private or unresolvable
   address falls back to Bali (master's own reference) flagged as such.

   Exposes window.__fieldVisitor. Node self-test: `node public/dreamfield2/field-visitor.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // A point on the globe, in the page's Y-up frame: x at lon 0, y north, z = −east. Same convention as
  // index.html's ll() in the legacy field and as everything else here.
  function surfaceUnit(latDeg, lonDeg) {
    var D = Math.PI / 180, la = latDeg * D, lo = lonDeg * D, cl = Math.cos(la);
    return { x: cl * Math.cos(lo), y: Math.sin(la), z: -cl * Math.sin(lo) };
  }
  // The camera angles that place a given surface point directly under the camera. Earth spins, so the
  // longitude has to be taken in the BODY frame; the caller supplies the body's current prime-meridian angle.
  function viewAnglesFor(latDeg, lonDeg, primeMeridianDeg) {
    var D = Math.PI / 180;
    var lonInFrame = lonDeg + (primeMeridianDeg || 0);
    return { yaw: Math.atan2(Math.cos(latDeg * D) * Math.sin(lonInFrame * D),
                             Math.cos(latDeg * D) * Math.cos(lonInFrame * D)),
             pitch: latDeg * D };
  }
  // Local time at a place, from a UTC instant and an offset in hours.
  function localTime(utcMs, offsetHours) {
    return new Date(utcMs + offsetHours * 3600000);
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var b = surfaceUnit(0, 0);
    A(Math.abs(b.x - 1) < 1e-12 && Math.abs(b.y) < 1e-12 && Math.abs(b.z) < 1e-12, 'lat 0 lon 0 is +x');
    var np = surfaceUnit(90, 0);
    A(Math.abs(np.y - 1) < 1e-12, 'the north pole is +y');
    var east = surfaceUnit(0, 90);
    A(Math.abs(east.z + 1) < 1e-12, '90 degrees east is -z, matching the field convention');
    ['x','y','z'].forEach(function(){});
    var bali = surfaceUnit(-8.525464, 115.256483);
    A(Math.abs(Math.hypot(bali.x, bali.y, bali.z) - 1) < 1e-12, 'every surface point is a unit vector');
    A(bali.y < 0, 'Bali is south of the equator');
    var ny = surfaceUnit(40.713, -74.006);
    A(ny.y > 0 && ny.z > 0, 'New York is north and west');
    var v = viewAnglesFor(-8.525464, 115.256483, 0);
    A(Math.abs(v.pitch - (-8.525464 * Math.PI / 180)) < 1e-12, 'the pitch is the latitude');
    A(Math.abs(viewAnglesFor(0, 0, 0).yaw) < 1e-12, 'lon 0 with W 0 looks along +x');
    A(Math.abs(viewAnglesFor(0, 90, 0).yaw - Math.PI / 2) < 1e-12, 'lon 90 turns a quarter');
    var withSpin = viewAnglesFor(0, 0, 90);
    A(Math.abs(withSpin.yaw - Math.PI / 2) < 1e-12, 'the planet\'s own rotation is carried into the angle');
    var t = localTime(Date.UTC(2026, 6, 31, 4, 0, 0), 8);
    A(t.getUTCHours() === 12, 'UTC 04:00 is noon in Bali (UTC+8)');
    A(localTime(Date.UTC(2026, 6, 31, 12, 0), -5).getUTCHours() === 7, 'and 07:00 in New York (UTC-5)');
    console.log(ok ? '🟢 field-visitor core PASS' : '🔴 field-visitor core FAIL');
    if (typeof module !== 'undefined') module.exports = { surfaceUnit: surfaceUnit, viewAnglesFor: viewAnglesFor, localTime: localTime };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, C = null, built = false, tries = 0, marker = null, place = null;

  function boot() {
    if (built) return;
    T = root.THREE; C = root.FieldPlanetsCore;
    if (!T || !C || !root.__fieldPlanets) { if (tries++ < 400) setTimeout(boot, 150); return; }
    built = true;

    fetch('/api/dreamfield/where').then(function (r) { return r.ok ? r.json() : null; }).then(function (p) {
      if (!p) return;
      place = p;
      var holder = root.__fieldPlanets.group.getObjectByName('planet-earth');
      var pivot = holder && holder.getObjectByName('pivot-earth');
      if (!pivot) return;

      // the marker sits ON the surface, inside the spinning pivot, so it turns with the ground it marks
      var rAU = root.__fieldPlanets.body('earth').drawnRadiusAU;
      var u = surfaceUnit(p.latDeg, p.lonDeg);
      marker = new T.Mesh(new T.SphereGeometry(rAU * 0.05, 12, 10),
        new T.MeshBasicMaterial({ color: 0x7fffd4 }));
      marker.name = 'visitor-marker';
      marker.position.set(u.x * rAU * 1.02, u.y * rAU * 1.02, u.z * rAU * 1.02);
      pivot.add(marker);

      // …and the CAMERA swings to put it under us. Through the page's own focus, so the follow keeps working.
      if (root.__dfFocusBody) root.__dfFocusBody('earth');
      if (root.__dfSetView) {
        var W = C.primeMeridianDeg('earth', root.__fieldPlanets.placedTime());
        var a = viewAnglesFor(p.latDeg, p.lonDeg, W);
        root.__dfSetView(a.yaw, a.pitch);
      }

      var lt = localTime(Date.now(), p.tzOffsetHours);
      root.__fieldVisitor = {
        place: function () { return JSON.parse(JSON.stringify(place)); },
        marker: function () { return marker; },
        localTime: function () { return localTime(Date.now(), place.tzOffsetHours); },
        caption: function () {
          return '⌖ you are near ' + (place.city || 'somewhere') + (place.country ? ', ' + place.country : '')
            + ' — ' + Math.abs(place.latDeg).toFixed(2) + '°' + (place.latDeg < 0 ? 'S' : 'N') + ' '
            + Math.abs(place.lonDeg).toFixed(2) + '°' + (place.lonDeg < 0 ? 'W' : 'E')
            + ' · local time ' + localTime(Date.now(), place.tzOffsetHours).toISOString().slice(11, 16)
            + ' (UTC' + (place.tzOffsetHours >= 0 ? '+' : '') + place.tzOffsetHours + ')'
            + ' · located from your /24 prefix only, server-side'
            + (place.source === 'default' ? ' — FALLBACK, your address could not be placed' : '');
        }
      };
      console.log('[field-visitor] ' + root.__fieldVisitor.caption());
      void lt;
    }).catch(function () { /* no location, no marker — the field simply stays where it was */ });
  }

  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
