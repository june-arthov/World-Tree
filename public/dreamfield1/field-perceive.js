/* field-perceive.js — Percy answers WHERE (pure, dual-mode).
 *
 * Implements SpatialBot's portable idea — RGB⊕depth → spatial Q&A — WITHOUT the PyTorch model. A
 * small query grammar that answers spatial questions by COMPUTING ground truth through the geometry
 * modules (field-camera for depth/size, field-spatial for distance/bearing/containment), never by
 * guessing. This is the "ground-truth first, vision second" split from SUPERVISION-CV-INGEST.md:
 * the depth and position are real numbers, so Percy reads them instead of hallucinating them.
 */
(function (root) {
  'use strict';

  var FC, FS;
  function deps() {
    if (FC && FS) return;
    if (typeof module !== 'undefined' && module.exports) {
      FC = require('./field-camera.js');
      FS = require('./field-spatial.js');
    } else {
      FC = root.FieldCamera; FS = root.FieldSpatial;
    }
  }

  function deg2rad(d) { return d * Math.PI / 180; }
  function rad2deg(r) { return r * 180 / Math.PI; }

  // initial great-circle bearing (degrees from north) — the graticule's "which way"
  function bearing(lat1, lon1, lat2, lon2) {
    var p1 = deg2rad(lat1), p2 = deg2rad(lat2), dl = deg2rad(lon2 - lon1);
    var y = Math.sin(dl) * Math.cos(p2);
    var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return (rad2deg(Math.atan2(y, x)) + 360) % 360;
  }

  // ── the spatial ops (each computes ground truth) ───────────────────────────
  var OPS = {
    // "what is the depth value of point <u,v>?" — the SpatialBot headline question
    depth: function (q) {
      var d = q.depth;
      if (d == null || !(d > 0)) return { value: null, text: 'no depth here' };
      var p = FC.unproject(q.u, q.v, d, q.K);
      return { value: +d.toFixed(3), unit: 'units', point: p, text: 'depth ' + (+d).toFixed(3) + ' at pixel <' + q.u + ',' + q.v + '>' };
    },
    // "how big does that thing look?" — angular size from its true size + distance
    size: function (q) {
      var a = FC.angularSize(q.size, q.dist);
      return { value: +a.deg.toFixed(2), unit: 'deg', rad: +a.rad.toFixed(4), text: 'spans ' + a.deg.toFixed(2) + '° (' + a.rad.toFixed(4) + ' rad)' };
    },
    // "how far?" — geo (lat/lon → haversine) or field (x/y → units + km)
    distance: function (q) {
      if (q.lat != null) {
        var km = FS.haversineKm(q.lat, q.lon, q.lat2, q.lon2);
        return { value: +km.toFixed(2), unit: 'km', text: km.toFixed(2) + ' km away' };
      }
      var u = FS.fieldDist(q.x, q.y, q.x2, q.y2);
      var km = FS.unitsToKm(u);
      return { value: +u.toFixed(3), unit: 'units', km: +km.toFixed(2), text: u.toFixed(3) + ' units (' + km.toFixed(1) + ' km)' };
    },
    // "which way?" — great-circle bearing (degrees from north)
    bearing: function (q) {
      var b = bearing(q.lat, q.lon, q.lat2, q.lon2);
      return { value: +b.toFixed(2), unit: 'deg', text: b.toFixed(2) + '° from north' };
    },
    // "is it inside?" — point-in-shape (circle/rect), field or geo
    contains: function (q) {
      var hit = FS.contains(q.shape, q.point, q.model);
      return { value: !!hit, text: hit ? 'inside' : 'outside' };
    }
  };

  function query(q) {
    deps();
    var op = OPS[q && q.op];
    if (!op) return { ok: false, op: q && q.op, text: 'unknown spatial op: ' + (q && q.op) };
    var r = op(q);
    r.ok = true; r.op = q.op;
    return r;
  }

  var API = { query: query, ops: Object.keys(OPS), bearing: bearing };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      deps();
      var K = FC.intrinsics(90, 1).K;

      // depth: the SpatialBot question — a point 2 units out on the axis reads depth 2
      var d = query({ op: 'depth', u: 0.5, v: 0.5, depth: 2, K: K });
      assert.strictEqual(d.ok, true, 'depth op resolves');
      assert.strictEqual(d.value, 2, 'depth value at the principal pixel');
      assert.ok(Math.abs(d.point.z - 2) < 1e-9, 'unprojected point sits at depth 2');

      // size: 1 m at 1 m ≈ 53.13°
      var s = query({ op: 'size', size: 1, dist: 1 });
      assert.ok(Math.abs(s.value - 53.13) < 0.05, 'angular size 1 m at 1 m');

      // distance geo: London → Paris ≈ 344 km
      var dist = query({ op: 'distance', lat: 51.5074, lon: -0.1278, lat2: 48.8566, lon2: 2.3522 });
      assert.ok(Math.abs(dist.value - 344) < 10, 'geo distance London→Paris ≈ 344 km');

      // distance field: a 3-4-5 triangle
      var fd = query({ op: 'distance', x: 0, y: 0, x2: 3, y2: 4 });
      assert.strictEqual(fd.value, 5, 'field distance 3-4-5 → 5 units');
      assert.ok(Math.abs(fd.km - 318.55) < 0.5, '5 units ≈ 318.55 km (the bridge)');

      // bearing: London → Paris is roughly SSE (≈148°, not the ~120° of a flat map)
      var b = query({ op: 'bearing', lat: 51.5074, lon: -0.1278, lat2: 48.8566, lon2: 2.3522 });
      assert.ok(b.value > 140 && b.value < 155, 'bearing London→Paris ≈148° from north');

      // contains: point (3,4) is inside circle r=5 at the origin
      var c = query({ op: 'contains', shape: FS.circle(0, 0, 5), point: FS.point(3, 4) });
      assert.strictEqual(c.value, true, 'point inside circle');

      // geo containment: Paris is outside a 100 km circle around London
      var g = query({ op: 'contains', model: 'geo', shape: { lat: 51.5074, lon: -0.1278, r: 100 }, point: { lat: 48.8566, lon: 2.3522 } });
      assert.strictEqual(g.value, false, 'Paris outside a 100 km circle');

      // unknown op is rejected, not guessed
      assert.strictEqual(query({ op: 'nope' }).ok, false, 'unknown op rejected');

      console.log('🟢 field-perceive PASS — Percy answers WHERE: depth, size, distance, bearing, containment (computed, not guessed)');
      return;
    }
  }

  if (typeof window !== 'undefined') root.FieldPerceive = API;
})(typeof window !== 'undefined' ? window : globalThis);
