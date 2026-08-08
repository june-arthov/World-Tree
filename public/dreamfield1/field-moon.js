/* field-moon.js — 🌙 THE MOON, at TRUE distance and TRUE size. Phase 3 of the scale work.

   V01 had no Moon at all. The pre-rebuild line drew the eight planets and nothing else in orbit.

   WHY THIS ONE IS NOT ON THE SHELL. field-planets.js paints planets on a celestial shell at 4200 units,
   sized by angular diameter, because at 1 unit = 63.71 km Neptune would sit 70 million units out. The Moon
   is the exception the ladder's "moon rung" exists for: 384,400 km is 6034 units and 1737.4 km is 27.3
   units — both comfortably drawable. So it is placed WHERE IT IS, at the size it IS.
   It could not go on the shell in any case: 6034 > 4200, it is outside it. That single inequality is why
   the Moon needs its own module rather than another entry in the planet table.

   NOTHING HERE IS MAGNIFIED, and that claim is checkable: the drawn radius is MOON_RADIUS_KM / 63.71 and
   the drawn distance is the Meeus distance / 63.71, both computed at draw time from the same constants the
   readout displays. If the Moon looks small, that is because it is small.

   Maths: field-moon-core.js (Meeus ch. 47/48/53, tested against the book's worked examples).
   Frame + orientation helpers: field-planets-core.js, reused rather than reimplemented.
   Node self-test: `node public/dreamfield1/field-moon.js` */
(function (root) {
  'use strict';

  var KM_PER_UNIT = 63.71;            // rnd/WORLDSCALE.md — the dreamfield's one scale law
  var D2R = Math.PI / 180;

  // Pure: the drawing numbers, so they can be asserted without a renderer.
  function drawnRadiusUnits(radiusKm, kmPerUnit) { return radiusKm / (kmPerUnit || KM_PER_UNIT); }
  function drawnDistanceUnits(distKm, kmPerUnit) { return distKm / (kmPerUnit || KM_PER_UNIT); }

  // Ecliptic (of date) → equatorial RA/Dec, so the existing sceneFromRaDec can place it.
  function eclipticToRaDec(lonDeg, latDeg, oblDeg) {
    var l = lonDeg * D2R, b = latDeg * D2R, e = (oblDeg == null ? 23.4392911 : oblDeg) * D2R;
    var sinDec = Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l);
    var dec = Math.asin(Math.max(-1, Math.min(1, sinDec)));
    var ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
    var raDeg = ra * 180 / Math.PI; if (raDeg < 0) raDeg += 360;
    return { raDeg: raDeg, decDeg: dec * 180 / Math.PI };
  }

  var API = { KM_PER_UNIT: KM_PER_UNIT, drawnRadiusUnits: drawnRadiusUnits,
    drawnDistanceUnits: drawnDistanceUnits, eclipticToRaDec: eclipticToRaDec };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      var MC = require('./field-moon-core.js');

      // THE CLAIM OF THIS MODULE: true size, true distance, no magnification.
      var r = drawnRadiusUnits(MC.MOON_RADIUS_KM);
      assert.ok(Math.abs(r - 27.27) < 0.01, 'the Moon draws at 27.27 units, got ' + r.toFixed(3));
      var d = drawnDistanceUnits(384400);
      assert.ok(Math.abs(d - 6033.6) < 0.5, 'and sits at 6034 units, got ' + d.toFixed(1));
      // Earth is 100 units in this frame; the ratio of the two must be the REAL ratio
      var earthUnits = 6371 / KM_PER_UNIT;
      assert.ok(Math.abs(earthUnits - 100) < 0.01, 'Earth is 100 units — the frame anchor');
      assert.ok(Math.abs((r / earthUnits) - (MC.MOON_RADIUS_KM / 6371)) < 1e-12,
        'Moon:Earth drawn ratio EQUALS the real radius ratio — nothing is magnified');
      assert.ok(Math.abs((d / earthUnits) - (384400 / 6371)) < 1e-9,
        'and so does the distance ratio, 60.3 Earth radii');

      // the inequality that forced this module to exist
      assert.ok(d > 4200, 'the Moon at true distance is OUTSIDE the 4200-unit planet shell');

      // it must stay drawable across the real orbit, perigee to apogee
      for (var k = 0; k < 40; k++) {
        var e2 = MC.moonEcliptic(2451545 + k * 9.13);
        var du = drawnDistanceUnits(e2.distKm), ru = drawnRadiusUnits(MC.MOON_RADIUS_KM);
        assert.ok(du > 5500 && du < 6450, 'stays in a drawable band: ' + du.toFixed(0));
        assert.ok(du / ru > 200, 'and always far more distant than it is large');
      }

      // ecliptic → equatorial: the vernal point and the solstices are the checkable cases
      var v = eclipticToRaDec(0, 0);
      assert.ok(Math.abs(v.raDeg) < 1e-9 && Math.abs(v.decDeg) < 1e-9, 'lon 0 → RA 0, Dec 0');
      var s = eclipticToRaDec(90, 0);
      assert.ok(Math.abs(s.raDeg - 90) < 1e-9, 'lon 90 → RA 90');
      assert.ok(Math.abs(s.decDeg - 23.4392911) < 1e-6, '…at the obliquity, +23.44°');
      var w = eclipticToRaDec(270, 0);
      assert.ok(Math.abs(w.decDeg + 23.4392911) < 1e-6, 'lon 270 → -23.44°');
      // and every real Moon position must land in a sane declination band
      for (var j = 0; j < 60; j++) {
        var em = MC.moonEcliptic(2451545 + j * 6.1);
        var rd = eclipticToRaDec(em.lonDeg, em.latDeg);
        assert.ok(rd.raDeg >= 0 && rd.raDeg < 360, 'RA normalised');
        assert.ok(Math.abs(rd.decDeg) < 29, 'declination stays within ±28.7°, got ' + rd.decDeg.toFixed(2));
      }

      console.log('🟢 field-moon PASS — 27.27 units radius at 6034 units distance, drawn ratios EQUAL '
        + 'the real ratios (nothing magnified), outside the 4200 shell as the ladder predicted');
      return;
    }
  }

  if (typeof window === 'undefined') return;

  // ── browser ───────────────────────────────────────────────────────────────────────────────────
  var T = root.THREE;
  if (!T) { console.warn('[FieldMoon] THREE not found'); return; }

  var _scene = null, _mesh = null, _pivot = null, _mat = null, _core = null, _pc = null;
  var _last = 0, _status = null;

  // the same map field-planets.js uses — Solar System Scope, CC BY 4.0, NASA-derived
  function texUrl() { return '/assets/planets/2k_moon.jpg'; }

  API.mount = function (opts) {
    opts = opts || {};
    _scene = opts.scene;
    _core = root.FieldMoonCore;
    _pc = root.FieldPlanetsCore;
    if (!_scene || !_core) { console.warn('[FieldMoon] need a scene and FieldMoonCore'); return null; }

    var rUnits = drawnRadiusUnits(_core.MOON_RADIUS_KM, opts.kmPerUnit);
    var geo = new T.SphereGeometry(rUnits, 64, 48);
    _mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    // the texture is optional: a Moon with no map is grey, not absent
    try {
      var tl = new T.TextureLoader();
      tl.load(opts.texture || texUrl(), function (tx) { _mat.map = tx; _mat.needsUpdate = true; },
        undefined, function () { /* no map — the sphere stays grey rather than vanishing */ });
    } catch (e) { /* same */ }

    _mesh = new T.Mesh(geo, _mat);
    _mesh.name = 'the-moon';
    _pivot = new T.Group();
    _pivot.name = 'moon-pivot';
    _pivot.add(_mesh);
    _scene.add(_pivot);
    API.update(opts.when || new Date());
    if (opts.sites !== false) API.mountSites();
    return API;
  };

  API.update = function (when) {
    if (!_pivot || !_core) return null;
    var w = when || new Date();
    var jd = _core.julianDay(w);
    var e = _core.moonEcliptic(jd);
    var lb = _core.libration(jd);
    var ph = _core.phase(jd);

    var rd = eclipticToRaDec(e.lonDeg, e.latDeg);
    var distUnits = drawnDistanceUnits(e.distKm);

    // place it: the same scene convention the planets use, so the Moon sits among the same stars
    var dir = _pc && _pc.sceneFromRaDec
      ? _pc.sceneFromRaDec(rd.raDeg, rd.decDeg, w)
      : { x: Math.cos(rd.decDeg * D2R) * Math.cos(rd.raDeg * D2R),
          y: Math.cos(rd.decDeg * D2R) * Math.sin(rd.raDeg * D2R),
          z: Math.sin(rd.decDeg * D2R) };
    _pivot.position.set(dir.x * distUnits, dir.y * distUnits, dir.z * distUnits);

    // TIDAL LOCK + LIBRATION: the near side faces Earth (the origin), then the libration angles rock it.
    // Without the second step the Moon would be rigidly locked, which is the common wrong version — the
    // real Moon shows ~59% of its surface over time, not 50%, and that is entirely due to this rocking.
    _mesh.rotation.set(0, 0, 0);
    _pivot.lookAt(0, 0, 0);
    _mesh.rotation.y = lb.lonDeg * D2R;
    _mesh.rotation.x = -lb.latDeg * D2R;

    _status = {
      distanceKm: e.distKm,
      distanceUnits: distUnits,
      radiusKm: _core.MOON_RADIUS_KM,
      radiusUnits: drawnRadiusUnits(_core.MOON_RADIUS_KM),
      angularDiameterDeg: _core.angularDiameterDeg(e.distKm),
      raDeg: rd.raDeg, decDeg: rd.decDeg,
      librationLonDeg: lb.lonDeg, librationLatDeg: lb.latDeg, librationTotalDeg: lb.totalDeg,
      illuminated: ph.illuminated, phaseAngleDeg: ph.angleDeg,
      magnification: 1,                       // stated explicitly: this body is NOT magnified
      kmPerUnit: KM_PER_UNIT,
      note: 'true distance and true size in the observer frame; libration is optical only'
    };
    _last = jd;
    return _status;
  };

  // ── CATALOGUED SITES — phase 4 ────────────────────────────────────────────────────────────────
  // Small markers at real selenographic coordinates, each carrying a Corliss code and data rating.
  // They ride INSIDE the mesh, so the libration rocking applies to them exactly as it does to the
  // surface: a site near the limb slides in and out of view on its own, which is the 59% effect made
  // visible rather than described.
  var _sites = null, _siteGroup = null;

  API.mountSites = function () {
    var S = root.FieldMoonSites;
    if (!S || !_mesh) return null;
    if (_siteGroup) return _siteGroup;
    _siteGroup = new T.Group();
    _siteGroup.name = 'moon-sites';
    var rUnits = drawnRadiusUnits(_core.MOON_RADIUS_KM);
    _sites = S.SITES.map(function (site) {
      var v = S.siteVector(site.lat, site.lon);
      // data rating drives the mark: rating 1 (almost certainly real) is brightest
      var alpha = site.data === 1 ? 0.95 : site.data === 2 ? 0.6 : 0.35;
      var col = site.data === 1 ? 0xffd970 : site.data === 2 ? 0x84e0d0 : 0x63708c;
      var g = new T.SphereGeometry(rUnits * 0.035, 10, 8);
      var m = new T.Mesh(g, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: alpha }));
      m.position.set(v.x * rUnits * 1.01, v.y * rUnits * 1.01, v.z * rUnits * 1.01);
      m.name = 'site:' + site.id;
      m.userData.site = site;
      _siteGroup.add(m);
      return { site: site, mesh: m };
    });
    _mesh.add(_siteGroup);
    return _siteGroup;
  };

  // Which catalogued sites can actually be seen right now, given the current libration.
  API.visibleSites = function () {
    var S = root.FieldMoonSites;
    if (!S || !_status) return [];
    return S.SITES.filter(function (site) {
      return S.visibleWithLibration(site.lon, site.lat, _status.librationLonDeg, _status.librationLatDeg);
    }).map(function (site) { return site.id; });
  };
  API.sites = function () { return _sites ? _sites.map(function (x) { return x.site; }) : []; };

  API.status = function () { return _status; };
  API.object = function () { return _pivot; };
  API.unmount = function () {
    if (_pivot && _pivot.parent) _pivot.parent.remove(_pivot);
    _pivot = _mesh = _mat = null; _status = null;
  };

  root.FieldMoon = API;
})(typeof window !== 'undefined' ? window : globalThis);
