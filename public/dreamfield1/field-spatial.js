/* field-spatial.js — the dreamfield's WHERE math (pure, dual-mode).
 *
 * Ports Spatial4j's spatial MODEL (not its Java code) into the dreamfield: a spatial context that
 * speaks BOTH the real world (lat/lon on a sphere) and the field's own scale (field units, 1 unit =
 * 63.71 km), great-circle distance, shapes (point / circle / rect), the four relationships, and a
 * geohash grid for "what is within reach" queries.
 *
 * The one design decision it encodes: a dreamfield address is EITHER a geopose (field units) OR a
 * GPS (lat/lon), and the bridge between them is the field-lexicon scale — so "what's within reach of
 * this scout" (field units) and "what's within 100 km of this point" (geo) are the same query.
 */
(function (root) {
  'use strict';

  var R_KM = 6371;              // mean Earth radius (matches the graticule + field-lexicon)
  var KM_PER_UNIT = 63.71;      // 6371 km / 100 units — the ONE scale law, never re-declared

  // ── distance ────────────────────────────────────────────────────────────────
  function rad(d) { return d * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }

  // great-circle distance (haversine), km — the geo model's distance
  function haversineKm(lat1, lon1, lat2, lon2) {
    var p1 = rad(lat1), p2 = rad(lat2), dp = rad(lat2 - lat1), dl = rad(lon2 - lon1);
    var a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  // the field-unit bridge (the two-coordinate-system seam)
  function unitsToKm(u) { return (+u || 0) * KM_PER_UNIT; }
  function kmToUnits(km) { return (+km || 0) / KM_PER_UNIT; }

  // 2D distance in field units (the field model's distance, in the world's own scale)
  function fieldDist(ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }

  // ── GPS ↔ field position (the missing bridge, golden-thread ADDRESS contract) ──
  // A GPS point maps INTO the field's Earth frame; a field point maps OUT. The spherical mapping is
  // EXACTLY the one the VM scouts use (meshIpToSphere): y = north pole, x/z = equatorial, geocentric
  // distance = R + altitude. One mapping, not two — a GPS-planted scape and a scout with the same
  // coordinate land on the same spot.
  function gpsToField(lat, lon, altKm, R) {
    R = R || 100;   // Earth radius in field units
    var la = (+lat || 0) * Math.PI / 180, lo = (+lon || 0) * Math.PI / 180;
    var geo = R + kmToUnits(+altKm || 0);
    return {
      x: geo * Math.cos(la) * Math.cos(lo),
      y: geo * Math.sin(la),
      z: geo * Math.cos(la) * Math.sin(lo)
    };
  }
  function fieldToGps(x, y, z, R) {
    R = R || 100;
    var r = Math.sqrt((+x || 0) * (+x || 0) + (+y || 0) * (+y || 0) + (+z || 0) * (+z || 0));
    if (!r) return { lat: 0, lon: 0, altKm: -R * KM_PER_UNIT };
    return {
      lat: Math.asin((+y || 0) / r) * 180 / Math.PI,
      lon: Math.atan2((+z || 0), (+x || 0)) * 180 / Math.PI,
      altKm: (r - R) * KM_PER_UNIT
    };
  }

  // ── shapes (points are {x,y} in field units, or {lat,lon} in geo) ────────────
  function point(x, y) { return { x: x, y: y }; }
  function circle(cx, cy, r) { return { x: cx, y: cy, r: Math.max(0, +r || 0) }; }
  function rect(x1, y1, x2, y2) { return { min: { x: Math.min(x1, x2), y: Math.min(y1, y2) }, max: { x: Math.max(x1, x2), y: Math.max(y1, y2) } }; }

  // ── relate (the four relationships: CONTAINS / WITHIN / DISJOINT / INTERSECTS) ──
  // field units (Euclidean). Geo containment of a point in a circle uses haversine against the
  // circle's km radius; a rect in geo is a lat/lon box.
  function circleContains(c, p) { return fieldDist(c.x, c.y, p.x, p.y) <= c.r; }
  function rectContains(r, p) { return p.x >= r.min.x && p.x <= r.max.x && p.y >= r.min.y && p.y <= r.max.y; }
  function contains(shape, p, model) {
    if (!shape || !p) return false;
    if (model === 'geo') {
      if (shape.r != null) return haversineKm(shape.lat, shape.lon, p.lat, p.lon) <= shape.r;  // circle (km radius)
      if (shape.min && shape.max) return p.lat >= shape.min.lat && p.lat <= shape.max.lat && p.lon >= shape.min.lon && p.lon <= shape.max.lon;
      return false;
    }
    if (shape.r != null) return circleContains(shape, p);
    if (shape.min && shape.max) return rectContains(shape, p);
    return false;
  }
  function within(a, b) { return contains(b, a) && !sameShape(a, b); }
  function disjoint(shape, p, model) { return !contains(shape, p, model); }
  function intersects(shape, other) {
    // circle-circle and circle-rect in field units (enough for reach queries)
    if (shape.r != null && other.r != null) return fieldDist(shape.x, shape.y, other.x, other.y) <= shape.r + other.r;
    if (shape.r != null && other.min && other.max) {
      var cx = Math.max(other.min.x, Math.min(shape.x, other.max.x)), cy = Math.max(other.min.y, Math.min(shape.y, other.max.y));
      return fieldDist(shape.x, shape.y, cx, cy) <= shape.r;
    }
    return false;
  }
  function sameShape(a, b) { return a === b; }

  // ── geohash (base32, the spatial-index building block) ─────────────────────
  var GH32 = '0123456789bcdefghjkmnpqrstuvwxyz';
  function geohashEncode(lat, lon, precision) {
    precision = Math.max(1, Math.min(12, +precision || 9));
    var minLat = -90, maxLat = 90, minLon = -180, maxLon = 180, out = '', even = true, bit = 0, ch = 0;
    while (out.length < precision) {
      if (even) { var midLon = (minLon + maxLon) / 2; if (lon >= midLon) { ch |= (1 << (4 - bit)); minLon = midLon; } else maxLon = midLon; }
      else { var midLat = (minLat + maxLat) / 2; if (lat >= midLat) { ch |= (1 << (4 - bit)); minLat = midLat; } else maxLat = midLat; }
      even = !even;
      if (bit < 4) bit++; else { out += GH32[ch]; bit = 0; ch = 0; }
    }
    return out;
  }
  function geohashDecode(gh) {
    var minLat = -90, maxLat = 90, minLon = -180, maxLon = 180, even = true;
    for (var i = 0; i < gh.length; i++) {
      var idx = GH32.indexOf(gh[i]); if (idx < 0) continue;
      for (var bit = 4; bit >= 0; bit--) {
        var on = (idx >> bit) & 1;
        if (even) { var midLon = (minLon + maxLon) / 2; if (on) minLon = midLon; else maxLon = midLon; }
        else { var midLat = (minLat + maxLat) / 2; if (on) minLat = midLat; else maxLat = midLat; }
        even = !even;
      }
    }
    return { lat: (minLat + maxLat) / 2, lon: (minLon + maxLon) / 2, latErr: (maxLat - minLat) / 2, lonErr: (maxLon - minLon) / 2 };
  }
  // the 8 neighbours of a geohash cell (for expanding a query box). Correct even/odd tables
  // with boundary-wrap recursion (a char at the alphabet edge recurses into its parent).
  var GH_NEIGHBOR = {
    even: { n: 'p0r21436x8zb9dcf5h7kjnmqesgutwvy', s: '14365h7k9dcfesgujnmqp0r2twvyx8zb', e: 'bc01fg45238967deuvhjyznpkmstqrwx', w: '238967debc01fg45kmstqrwxuvhjyznp' },
    odd:  { n: 'bc01fg45238967deuvhjyznpkmstqrwx', s: '238967debc01fg45kmstqrwxuvhjyznp', e: 'p0r21436x8zb9dcf5h7kjnmqesgutwvy', w: '14365h7k9dcfesgujnmqp0r2twvyx8zb' }
  };
  function geohashNeighbors(gh) {
    var out = {};
    ['n', 's', 'e', 'w'].forEach(function (dir) {
      var len = gh.length, last = gh[len - 1], parent = gh.slice(0, -1);
      var table = GH_NEIGHBOR[len % 2 ? 'odd' : 'even'][dir];
      var idx = table.indexOf(last);
      if (idx < 0) return;
      if (table[idx + 1]) { out[dir] = parent + table[idx + 1]; return; }
      if (parent) { var pn = geohashNeighbors(parent)[dir]; if (pn) out[dir] = pn + table[0]; }
    });
    return out;
  }

  // ── query: the near-neighbor that the atlas backs ──────────────────────────
  // places: [{ lat, lon, … }]. Returns those within radiusKm, sorted nearest-first.
  // Uses a geohash prefix filter (the index) then exact haversine (the truth).
  // Approx geohash cell width (km) by precision 1..8 — pick a precision whose 3×3 box covers the radius.
  var CELL_KM = [20000, 5000, 1250, 156, 39, 4.9, 1.2, 0.15];
  function precisionForRadius(r) {
    for (var p = 0; p < CELL_KM.length; p++) if (r <= CELL_KM[p]) return p + 1;
    return CELL_KM.length;
  }
  function nearest(places, lat, lon, radiusKm, precision) {
    precision = precision || precisionForRadius(radiusKm);
    var gh = geohashEncode(lat, lon, precision);
    var cells = [gh]; var n = geohashNeighbors(gh);
    for (var k in n) if (n[k]) cells.push(n[k]);
    var out = [];
    (places || []).forEach(function (p) {
      if (!p || p.lat == null || p.lon == null) return;
      var inCell = cells.some(function (c) { return geohashEncode(p.lat, p.lon, precision).slice(0, precision) === c; });
      if (!inCell) return;
      var d = haversineKm(lat, lon, p.lat, p.lon);
      if (d <= radiusKm) out.push({ place: p, km: +d.toFixed(2) });
    });
    out.sort(function (a, b) { return a.km - b.km; });
    return out;
  }

  // 🧬 the place as a MIXTURE (spacexr P2): decompose a reach query into weighted classes — the
  // RCTD-weights idea over "what's here". classify(place) -> a class id (a bot class, a kind, an
  // author); returns each class's count + share (summing to 1) plus the raw reach list.
  function mixture(places, lat, lon, radiusKm, classify, precision) {
    var near = nearest(places, lat, lon, radiusKm, precision);
    var counts = {};
    near.forEach(function (r) {
      var c = classify ? classify(r.place) : (r.place && (r.place.kind || r.place.by)) || 'unknown';
      counts[c] = (counts[c] || 0) + 1;
    });
    var n = near.length || 1;
    var classes = {};
    Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).forEach(function (k) {
      classes[k] = { count: counts[k], share: +(counts[k] / n).toFixed(4) };
    });
    return { total: near.length, classes: classes, near: near };
  }

  var API = {
    R_KM: R_KM, KM_PER_UNIT: KM_PER_UNIT,
    haversineKm: haversineKm, unitsToKm: unitsToKm, kmToUnits: kmToUnits, fieldDist: fieldDist,
    gpsToField: gpsToField, fieldToGps: fieldToGps,
    point: point, circle: circle, rect: rect,
    contains: contains, within: within, disjoint: disjoint, intersects: intersects, circleContains: circleContains, rectContains: rectContains,
    geohashEncode: geohashEncode, geohashDecode: geohashDecode, geohashNeighbors: geohashNeighbors,
    nearest: nearest, mixture: mixture
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // the field-unit bridge is the ONE scale law
      assert.ok(Math.abs(unitsToKm(1) - 63.71) < 0.01, '1 unit = 63.71 km');
      assert.ok(Math.abs(kmToUnits(6371) - 100) < 0.01, '6371 km = 100 units (Earth radius)');

      // haversine: London -> Paris ≈ 344 km (known great-circle pair)
      var london = { lat: 51.5074, lon: -0.1278 }, paris = { lat: 48.8566, lon: 2.3522 };
      assert.ok(Math.abs(haversineKm(london.lat, london.lon, paris.lat, paris.lon) - 343.6) < 10, 'London→Paris ≈ 344 km');

      // GPS ↔ field (the golden-thread bridge): a GPS point lands on the field's Earth frame
      var eq = gpsToField(0, 0, 0);
      assert.ok(Math.abs(eq.x - 100) < 0.001 && Math.abs(eq.y) < 0.001 && Math.abs(eq.z) < 0.001, '0°,0° at sea level -> (100,0,0)');
      var pole = gpsToField(90, 0, 0);
      assert.ok(Math.abs(pole.y - 100) < 0.001 && Math.abs(pole.x) < 0.001, 'north pole -> (0,100,0)');
      var up = gpsToField(0, 0, 63.71);
      assert.ok(Math.abs(up.x - 101) < 0.001, '63.71 km up = 1 field unit above the surface');
      // round-trip: GPS -> field -> GPS recovers the coordinate
      var rt = fieldToGps(gpsToField(51.5074, -0.1278, 0).x, gpsToField(51.5074, -0.1278, 0).y, gpsToField(51.5074, -0.1278, 0).z);
      assert.ok(Math.abs(rt.lat - 51.5074) < 0.001 && Math.abs(rt.lon - (-0.1278)) < 0.001, 'GPS→field→GPS round-trips');
      assert.ok(Math.abs(rt.altKm) < 0.001, 'sea level round-trips to 0 altitude');

      // shapes + relate (field units)
      var c = circle(0, 0, 5);
      assert.strictEqual(contains(c, point(3, 4)), true, 'point 3,4 is inside circle r=5');
      assert.strictEqual(contains(c, point(4, 4)), false, 'point 4,4 is outside (dist ≈ 5.66)');
      assert.strictEqual(disjoint(c, point(10, 10)), true, 'far point is disjoint');
      var r = rect(0, 0, 10, 10);
      assert.strictEqual(contains(r, point(5, 5)), true, 'rect contains its centre');
      assert.strictEqual(rectContains(r, point(11, 5)), false, 'rect excludes 11,5');
      assert.strictEqual(intersects(circle(0, 0, 5), circle(8, 0, 5)), true, 'two circles overlap');
      assert.strictEqual(intersects(circle(0, 0, 5), circle(20, 0, 5)), false, 'two circles disjoint');

      // geo containment: a 100 km circle around London does NOT contain Paris
      assert.strictEqual(contains({ lat: london.lat, lon: london.lon, r: 100 }, { lat: paris.lat, lon: paris.lon }, 'geo'), false, 'Paris is ~344 km, outside a 100 km circle');
      assert.strictEqual(contains({ lat: london.lat, lon: london.lon, r: 400 }, { lat: paris.lat, lon: paris.lon }, 'geo'), true, 'Paris is inside a 400 km circle');

      // geohash round-trips + neighbours
      var gh = geohashEncode(51.5074, -0.1278, 6);
      assert.strictEqual(gh, 'gcpvj0', 'London geohash (precision 6)');
      var dec = geohashDecode(gh);
      assert.ok(Math.abs(dec.lat - 51.5074) < 0.5 && Math.abs(dec.lon - (-0.1278)) < 0.5, 'geohash decode is near the point');
      var nb = geohashNeighbors(gh);
      assert.strictEqual(typeof nb.n === 'string' && nb.n.length === 6, true, 'neighbours are same-length cells');

      // nearest: a small atlas, query London radius 100 km
      var places = [ { id: 'paris', lat: 48.8566, lon: 2.3522 }, { id: 'london', lat: 51.5074, lon: -0.1278 }, { id: 'brighton', lat: 50.8225, lon: -0.1372 } ];
      var near = nearest(places, 51.5074, -0.1278, 100);
      assert.strictEqual(near.length, 2, 'London + Brighton within 100 km, Paris out');
      assert.strictEqual(near[0].place.id, 'london', 'nearest-first');

      // 🧬 mixture: the reach set decomposed into weighted classes (spacexr P2)
      var fleet = [
        { id: 's1', lat: 51.5, lon: -0.1, kind: 'sentinel' },
        { id: 's2', lat: 51.6, lon: -0.2, kind: 'sentinel' },
        { id: 'w1', lat: 51.4, lon: 0.0, kind: 'warden' },
        { id: 'far', lat: 48.9, lon: 2.3, kind: 'sentinel' }   // Paris — outside the reach
      ];
      var mix = mixture(fleet, 51.5074, -0.1278, 100);
      assert.strictEqual(mix.total, 3, 'three within reach (the far sentinel is out)');
      assert.strictEqual(mix.classes.sentinel.count, 2, 'two sentinels');
      assert.strictEqual(mix.classes.warden.count, 1, 'one warden');
      assert.ok(Math.abs(mix.classes.sentinel.share - 0.6667) < 0.001, 'sentinel share ≈ 2/3');
      assert.ok(Math.abs(mix.classes.sentinel.share + mix.classes.warden.share - 1) < 0.001, 'shares sum to 1');

      console.log('🟢 field-spatial PASS — the WHERE math: geo+field bridge, haversine, shapes/relate, geohash + nearest + mixture + GPS↔field');
      return;
    }
  }

  if (typeof window !== 'undefined') root.FieldSpatial = API;
})(typeof window !== 'undefined' ? window : globalThis);
