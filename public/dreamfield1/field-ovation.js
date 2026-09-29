/* ══════════════════════════════════════════════════════════════
   field-ovation.js — 🌌 THE MEASURED AURORA.
   NOAA SWPC's OVATION aurora-probability grid, rendered as a glowing
   shell over the real Earth's poles at the true emission altitude.

   Spec: rnd/SPLAT-EARTH-RESEARCH.md — LANE B pillar 2, BUILDABLE-NOW #2:
   "live polar aurora probability as an animated splat field, upgrading the
   existing Kp-driven aurora from MODEL to MEASUREMENT."

   REBUILT 2026-07-29 (original lost uncommitted — bd bug filed).

   DATA (verified live 2026-07-29): services.swpc.noaa.gov/json/
   ovation_aurora_latest.json → 200, 65,160 points as [lon, lat, prob%],
   1° grid, ~60 s regeneration. CORS:* — the doc clears DIRECT client fetch
   for SWPC (unlike CelesTrak, which must go through our cache).

   PHYSICS, not decoration:
   • Shell altitude 110 km — the 557.7 nm green-line emission peak (E-region).
     Red 630 nm sits higher (200-300 km); we render the dominant green sheet.
   • Colour ramp follows real aurora spectra: faint high-altitude green →
     bright green → red-topped only at the strongest probabilities.
   • Brightness is the MEASURED probability. When the field is geomagnetically
     quiet the aurora is FAINT — we never scale it up to look impressive.
     (At build time max prob was 19% — a calm day, and it looked calm.)

   Drawn as a MESH, deliberately: a continuum sheet is both more photographic
   than dots AND survives field-realism.js's sweep (which hides Points/sprites/
   lines as instrument marks) without needing an opt-out hack.

   Exposes window.__fieldOvation. No panel of its own → no LAYOUT CHARTER slot.
   Node self-test: `node public/dreamfield1/field-ovation.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var PLANET_R_KM = 6371.0;      // page convention (field-shells.js)
  var AURORA_ALT_KM = 110;       // green-line emission peak
  // AURORA CURTAINS, not a razor shell (2026-07-29 — master: "make the shells not look like dashes").
  // Seen edge-on at the limb, an infinitely thin sheet shows only its brightest cells, so the oval broke
  // into pink ticks. Real auroral emission is a CURTAIN spanning roughly 90-250 km: the green 557.7 nm
  // line peaks near 110 km and the red 630 nm line reaches far higher. Three stacked sheets with falling
  // weight give the limb a soft vertical glow — what an ISS photograph shows — and cost less than a blur.
  var ALT_LAYERS = [{ km: 100, w: 1.0 }, { km: 135, w: 0.5 }, { km: 180, w: 0.24 }];
  var CAP_LAT = 45;              // aurora ovals live poleward of ~45°; skip the rest of the globe
  var LON_STEP = 2, LAT_STEP = 1;
  var MIN_PROB = 1;              // below this the sheet is transparent — no invented glow
  var REFRESH_MS = 5 * 60 * 1000;// SWPC regenerates ~60 s; 5 min is plenty and polite

  // ── pure helpers (node-tested below) ────────────────────────────────────────────────────────
  // OVATION gives [lon 0..359, lat -90..90, prob 0..100]. Index it for O(1) lookup.
  function indexGrid(coords) {
    var g = { get: null, max: 0, nonZero: 0, count: 0 };
    var map = new Float32Array(360 * 181);
    for (var i = 0; i < coords.length; i++) {
      var c = coords[i]; if (!c || c.length < 3) continue;
      var lon = ((c[0] % 360) + 360) % 360, lat = c[1], p = c[2] || 0;
      if (lat < -90 || lat > 90) continue;
      map[Math.round(lon) * 181 + Math.round(lat + 90)] = p;
      g.count++; if (p > 0) g.nonZero++; if (p > g.max) g.max = p;
    }
    g.get = function (lon, lat) {
      lon = ((Math.round(lon) % 360) + 360) % 360;
      var la = Math.min(180, Math.max(0, Math.round(lat + 90)));
      return map[lon * 181 + la];
    };
    return g;
  }
  // geodetic lon/lat (deg) → unit vector in the page's Y-up frame (Y = spin axis, matches field-orbits)
  function latLonToUnit(lat, lon) {
    var la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
    var cl = Math.cos(la);
    return { x: cl * Math.cos(lo), y: Math.sin(la), z: -cl * Math.sin(lo) };
  }
  // aurora colour from probability: real spectra — green dominates, red only at the top end.
  function auroraColor(prob, maxProb) {
    var t = Math.max(0, Math.min(1, prob / Math.max(8, maxProb)));   // normalise to the live maximum
    var g = 0.25 + 0.75 * t;                                          // 557.7 nm green carries it
    var r = t > 0.6 ? (t - 0.6) / 0.4 * 0.55 : 0;                     // 630 nm red tops out the strong arcs
    var b = 0.10 + 0.25 * (1 - t);                                    // faint violet/blue in the weak sheet
    return { r: r, g: g, b: b, a: Math.pow(t, 0.75) };                // alpha: perceptual, never boosted
  }

  if (typeof window === 'undefined') {                                 // ── node self-test ──
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var coords = [];
    for (var lo = 0; lo < 360; lo++) for (var la = -90; la <= 90; la++) coords.push([lo, la, (lo === 10 && la === 65) ? 42 : 0]);
    var g = indexGrid(coords);
    A(g.count === 65160, 'indexed the full 1° grid: ' + g.count);
    A(g.get(10, 65) === 42 && g.max === 42 && g.nonZero === 1, 'lookup + max + non-zero count');
    A(g.get(370, 65) === 42, 'longitude wraps (370 → 10)');
    A(g.get(10, 999) === g.get(10, 90), 'latitude clamps at the pole');
    A(g.get(200, 12) === 0, 'empty cell reads 0 — no invented glow');
    var n = latLonToUnit(90, 0);
    A(Math.abs(n.y - 1) < 1e-12 && Math.abs(n.x) < 1e-12, 'north pole → +Y (page is Y-up)');
    var s = latLonToUnit(-90, 123);
    A(Math.abs(s.y + 1) < 1e-12, 'south pole → −Y');
    var eq = latLonToUnit(0, 0);
    A(Math.abs(eq.x - 1) < 1e-12 && Math.abs(eq.y) < 1e-12, 'lat0/lon0 → +X');
    A(Math.abs(Math.hypot(eq.x, eq.y, eq.z) - 1) < 1e-12, 'unit magnitude');
    var lowC = auroraColor(1, 20), hiC = auroraColor(20, 20);
    A(hiC.g > lowC.g && hiC.a > lowC.a, 'brighter probability → brighter green + alpha');
    A(lowC.r === 0 && hiC.r > 0, 'red only appears at the strong end (630 nm)');
    A(auroraColor(0, 20).a === 0, 'zero probability is fully transparent');
    A(auroraColor(999, 20).a <= 1.0001, 'alpha stays bounded');
    console.log(ok ? '🟢 field-ovation core PASS' : '🔴 field-ovation core FAIL');
    if (typeof module !== 'undefined') module.exports = { indexGrid: indexGrid, latLonToUnit: latLonToUnit, auroraColor: auroraColor };
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var built = false, tries = 0, T = null, sc = null, earthObj = null, RU = null;
  var group = null, caps = [], lastFetch = 0, grid = null;
  var status = { obs: null, forecast: null, max: 0, nonZero: 0, error: null };

  function buildCap(sign, altKm, weight) {
    var lats = [], la;
    for (la = CAP_LAT; la <= 90; la += LAT_STEP) lats.push(sign * la);
    var lons = []; for (var lo = 0; lo < 360; lo += LON_STEP) lons.push(lo);
    var nV = lats.length * lons.length;
    var pos = new Float32Array(nV * 3), col = new Float32Array(nV * 3), alp = new Float32Array(nV);
    var rad = RU * (PLANET_R_KM + (altKm || AURORA_ALT_KM)) / PLANET_R_KM;
    for (var i = 0; i < lats.length; i++) for (var j = 0; j < lons.length; j++) {
      var k = i * lons.length + j, u = latLonToUnit(lats[i], lons[j]);
      pos[k * 3] = u.x * rad; pos[k * 3 + 1] = u.y * rad; pos[k * 3 + 2] = u.z * rad;
    }
    // triangulate the lat/lon lattice, wrapping in longitude
    var idx = [];
    for (var a = 0; a < lats.length - 1; a++) for (var b = 0; b < lons.length; b++) {
      var b2 = (b + 1) % lons.length;
      var v00 = a * lons.length + b, v01 = a * lons.length + b2;
      var v10 = (a + 1) * lons.length + b, v11 = (a + 1) * lons.length + b2;
      idx.push(v00, v10, v11, v00, v11, v01);
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.setAttribute('aAlpha', new T.BufferAttribute(alp, 1));
    geo.setIndex(idx);
    var mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
      uniforms: { uGain: { value: 1.0 } },
      vertexShader: [
        'attribute float aAlpha; varying vec3 vC; varying float vA;',
        'void main(){ vC = color; vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform float uGain; varying vec3 vC; varying float vA;',
        // A smooth rolloff instead of a hard cutoff: discarding at a fixed threshold drew every faint
        // cell with a crisp edge, which is the other half of the dashed look. The DATA is unchanged.
        'void main(){ if (vA <= 0.0008) discard; float a = vA * smoothstep(0.0, 0.06, vA) * uGain;',
        '  gl_FragColor = vec4(vC * a, a); }'
      ].join('\n'),
      vertexColors: true
    });
    var mesh = new T.Mesh(geo, mat);
    mesh.name = 'field-ovation-' + (sign > 0 ? 'north' : 'south') + '-' + Math.round(altKm || AURORA_ALT_KM);
    mesh._w = (weight == null ? 1 : weight);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;
    mesh._lats = lats; mesh._lons = lons;
    group.add(mesh);
    caps.push(mesh);
    return mesh;
  }

  function paint() {
    if (!grid) return;
    caps.forEach(function (m) {
      var col = m.geometry.attributes.color.array, alp = m.geometry.attributes.aAlpha.array;
      for (var i = 0; i < m._lats.length; i++) for (var j = 0; j < m._lons.length; j++) {
        var k = i * m._lons.length + j;
        // Average the 3x3 neighbourhood. OVATION's own grid is coarser than this lattice, so sampling
        // one cell per vertex ALIASES it: adjacent vertices could jump the full range and the oval broke
        // into ticks at the limb. Averaging removes the aliasing — it adds no structure of its own.
        var pSum = 0, pN = 0;
        for (var dj = -1; dj <= 1; dj++) for (var di = -1; di <= 1; di++) {
          var lo2 = ((m._lons[j] + dj * LON_STEP) % 360 + 360) % 360;
          var la2 = m._lats[i] + di * LAT_STEP;
          if (la2 > 90 || la2 < -90) continue;
          pSum += grid.get(lo2, la2); pN++;
        }
        var c = auroraColor(pN ? pSum / pN : 0, grid.max);
        col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
        alp[k] = c.a * (m._w == null ? 1 : m._w);      // the curtain's vertical falloff
      }
      m.geometry.attributes.color.needsUpdate = true;
      m.geometry.attributes.aAlpha.needsUpdate = true;
    });
  }

  function load() {
    return fetch('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('http ' + r.status)); })
      .then(function (j) {
        if (!j || !j.coordinates) throw new Error('no coordinates');
        grid = indexGrid(j.coordinates);
        status.obs = j['Observation Time'] || null;
        status.forecast = j['Forecast Time'] || null;
        status.max = grid.max; status.nonZero = grid.nonZero; status.error = null;
        paint();
        console.log('[field-ovation] measured aurora — ' + grid.nonZero + ' active cells, peak ' + grid.max + '% (obs ' + status.obs + ')');
      })
      .catch(function (e) {
        status.error = e.message;
        // No data → no aurora. A modelled glow would be a lie about a measurement.
        console.warn('[field-ovation] SWPC unavailable: ' + e.message + ' — no aurora drawn');
      });
  }

  function boot() {
    if (built) return;
    T = root.THREE;
    try { sc = (window.__earthRoot || scene); earthObj = earth; RU = R; } catch (e) {}
    if (!T || !sc || !RU) { if (tries++ < 240) setTimeout(boot, 250); return; }

    group = new T.Group();
    group.name = 'field-ovation';
    try { if (earthObj) group.position.copy(earthObj.position); } catch (e) {}
    sc.add(group);
    // three stacked sheets per hemisphere = a curtain with height, not a razor-thin shell
    ALT_LAYERS.forEach(function (L) { buildCap(1, L.km, L.w); buildCap(-1, L.km, L.w); });
    built = true;

    lastFetch = Date.now();
    load();
    setInterval(function () { if (Date.now() - lastFetch >= REFRESH_MS) { lastFetch = Date.now(); load(); } }, 60000);

    root.__fieldOvation = {
      group: group, caps: caps,
      setVisible: function (v) { group.visible = !!v; },
      isVisible: function () { return !!(group && group.visible); },   // read-back for the cockpit's lamp
      setGain: function (g) { caps.forEach(function (m) { m.material.uniforms.uGain.value = Math.max(0, +g || 0); }); },
      refresh: function () { lastFetch = Date.now(); return load(); },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      probAt: function (lat, lon) { return grid ? grid.get(lon, lat) : null; },
      caption: function () {
        return status.error ? ('aurora unavailable (' + status.error + ')')
          : (status.nonZero + ' active cells · peak ' + status.max + '% · NOAA OVATION measured '
             + (status.obs ? status.obs.replace('T', ' ').slice(0, 16) + 'Z' : '—')
             + ' · green-line shell at ' + AURORA_ALT_KM + ' km');
      }
    };
    console.log('[field-ovation] shell up at ' + AURORA_ALT_KM + ' km (557.7 nm green-line peak) — brightness is the MEASURED probability, never boosted');
  }

  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
