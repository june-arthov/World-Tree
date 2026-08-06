/* ══════════════════════════════════════════════════════════════
   field-stars.js — ✦ THE REAL SKY. Catalogued stars, not a noise field.

   Master: "…including the stars."

   THE DATA: the Yale Bright Star Catalogue (BSC5P), 9,096 entries, already on this box at
   /vendor/stars/bsc5p.slim.json. Each entry is [x, y, z, brightness, r, g, b] — a unit direction, a
   linear brightness, and a colour.

   ITS FRAME, ESTABLISHED BY MEASUREMENT rather than by assuming (2026-07-30): decoding the vectors as
   x = cos δ cos α, y = sin δ, z = −cos δ sin α — the same Y-up convention the rest of the field uses —
   reproduces the sky in order of brightness:
       brightest  RA 101.290  Dec −16.714   → SIRIUS      (published 101.287, −16.716)
       2nd        RA  95.986  Dec −52.693   → CANOPUS     (95.988, −52.696)
       3rd        RA 213.916  Dec +19.184   → ARCTURUS    (213.915, +19.182)
       4th        RA 219.897  Dec −60.833   → ALPHA CENTAURI
       5th        RA 279.235  Dec +38.785   → VEGA        (279.235, +38.784)
   All within about 10 arcseconds, and the colours agree with the spectral types: Sirius A1V blue-white,
   Arcturus K1.5III orange. That check is pinned in the self-test, so a change of file or frame fails loudly.
   Field [3] is a LINEAR brightness, not a magnitude — Sirius reads 3.039 against a catalogue mean of
   0.009 — so magnitudes are recovered by calibrating on Sirius at V = −1.46.

   WHERE THEY ARE DRAWN, and the honest limitation: this slim file carries DIRECTIONS but no distances,
   so the stars go on a celestial sphere — the planetarium convention. Their bearings and brightnesses
   are catalogued truth; their distances are absent, not invented. Real 3D positions need parallaxes
   (Gaia or Hipparcos), which is a later rung and will move them off the sphere.

   Exposes window.__fieldStars. Node self-test: `node public/dreamfield2/field-stars.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var CATALOGUE = '/vendor/stars/bsc5p.slim.json';
  // Calibration: Sirius is the brightest entry (3.039) and its published V magnitude is −1.46.
  var SIRIUS_BRIGHTNESS = 3.039, SIRIUS_MAG = -1.46;

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // Decode a catalogue entry's direction back into right ascension and declination, degrees.
  function raDecFromVector(x, y, z) {
    var R2D = 180 / Math.PI;
    var dec = Math.asin(Math.max(-1, Math.min(1, y))) * R2D;
    var ra = Math.atan2(-z, x) * R2D;
    if (ra < 0) ra += 360;
    return { raDeg: ra, decDeg: dec };
  }
  // The file's linear brightness → an apparent V magnitude, calibrated on Sirius.
  function magnitudeFromBrightness(b) {
    if (!(b > 0)) return Infinity;
    return SIRIUS_MAG - 2.5 * Math.log10(b / SIRIUS_BRIGHTNESS);
  }
  // Point size for a magnitude. The eye's response is logarithmic and the dynamic range is enormous
  // (Sirius is 6,300× brighter than a 6th-magnitude star), so size follows magnitude, not flux — which
  // is also how a photographic plate behaves.
  function sizeForMagnitude(mag, base) {
    var s = (base || 1) * (1.0 + 0.62 * (2.2 - Math.max(-2, Math.min(7, mag))));
    return Math.max(0.35, s);
  }
  // Angular separation between two directions, arcseconds — used by the frame check.
  function sepArcsec(ra1, dec1, ra2, dec2) {
    var D = Math.PI / 180;
    var d = Math.sin(dec1 * D) * Math.sin(dec2 * D)
          + Math.cos(dec1 * D) * Math.cos(dec2 * D) * Math.cos((ra1 - ra2) * D);
    return Math.acos(Math.max(-1, Math.min(1, d))) / D * 3600;
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var cat = require('../vendor/stars/bsc5p.slim.json');
    A(Array.isArray(cat) && cat.length > 9000, 'the catalogue loads (' + cat.length + ' stars)');
    // every entry must be a unit vector, or the frame decoding is meaningless
    var worstNorm = 0;
    cat.forEach(function (s) { worstNorm = Math.max(worstNorm, Math.abs(Math.hypot(s[0], s[1], s[2]) - 1)); });
    A(worstNorm < 0.002, 'every direction is a unit vector (worst deviation ' + worstNorm.toFixed(5) + ')');
    // THE FRAME CHECK: brightness order must reproduce the real sky, by name, to arcseconds
    var order = cat.slice().sort(function (a, b) { return b[3] - a[3]; });
    var EXPECT = [
      ['Sirius', 101.2872, -16.7161], ['Canopus', 95.9880, -52.6957],
      ['Arcturus', 213.9153, 19.1824], ['Alpha Centauri', 219.9021, -60.8340],
      ['Vega', 279.2347, 38.7837]
    ];
    EXPECT.forEach(function (row, i) {
      var d = raDecFromVector(order[i][0], order[i][1], order[i][2]);
      var sep = sepArcsec(d.raDeg, d.decDeg, row[1], row[2]);
      A(sep < 60, 'star ' + (i + 1) + ' by brightness is ' + row[0] + ' (' + sep.toFixed(1) + '" away)');
    });
    // magnitudes, calibrated then checked against published values
    A(Math.abs(magnitudeFromBrightness(order[0][3]) - (-1.46)) < 0.01, 'Sirius calibrates to V = −1.46');
    A(Math.abs(magnitudeFromBrightness(order[1][3]) - (-0.74)) < 0.10, 'Canopus comes out near V = −0.74');
    A(Math.abs(magnitudeFromBrightness(order[2][3]) - (-0.05)) < 0.15, 'Arcturus near V = −0.05');
    A(magnitudeFromBrightness(order[4][3]) < 0.2, 'Vega is around V = 0.03');
    // the faint end must be faint, and the catalogue's limit is about V = 6.5 (naked-eye)
    var faintest = order[order.length - 1][3];
    A(magnitudeFromBrightness(faintest) > 5.5 && magnitudeFromBrightness(faintest) < 9,
      'the faintest entries are naked-eye limit, V ' + magnitudeFromBrightness(faintest).toFixed(1));
    // sizes must fall with magnitude and never go to zero
    A(sizeForMagnitude(-1.46, 1) > sizeForMagnitude(2, 1), 'Sirius draws bigger than a 2nd-magnitude star');
    A(sizeForMagnitude(2, 1) > sizeForMagnitude(6, 1), '…and a 2nd bigger than a 6th');
    A(sizeForMagnitude(20, 1) >= 0.35, 'the size floor holds for anything absurdly faint');
    // colours must be sane and match spectral type for the two obvious cases
    var sirius = order[0], arcturus = order[2];
    A(sirius[6] >= sirius[4], 'Sirius (A1V) is blue-weighted');
    A(arcturus[4] > arcturus[6], 'Arcturus (K1.5III) is red-weighted');
    console.log(ok ? '🟢 field-stars core PASS' : '🔴 field-stars core FAIL');
    if (typeof module !== 'undefined') module.exports = { raDecFromVector: raDecFromVector,
      magnitudeFromBrightness: magnitudeFromBrightness, sizeForMagnitude: sizeForMagnitude, sepArcsec: sepArcsec };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var SPHERE_R = 900;                 // the sphere's radius in system units before any fitTo()
  var T = null, built = false, tries = 0, points = null, status = { stars: 0, source: 'Yale BSC5P', brightest: null };

  function build(cat, frames) {
    var n = cat.length;
    var pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n);
    // The sphere sits just inside the far plane of the system rung, so planets are always in front of it.
    var R = SPHERE_R;
    for (var i = 0; i < n; i++) {
      var s = cat[i], i3 = i * 3;
      pos[i3] = s[0] * R; pos[i3 + 1] = s[1] * R; pos[i3 + 2] = s[2] * R;
      col[i3] = s[4]; col[i3 + 1] = s[5]; col[i3 + 2] = s[6];
      siz[i] = sizeForMagnitude(magnitudeFromBrightness(s[3]), 2.1);
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new T.BufferAttribute(siz, 1));
    var mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
      uniforms: {},
      vertexShader: [
        'attribute float aSize; varying vec3 vC; varying float vS;',
        'void main(){ vC = color; vS = aSize;',
        // a fixed angular size: stars are unresolved point sources, so they must NOT grow as you approach
        '  gl_PointSize = aSize;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vC; varying float vS;',
        'void main(){',
        '  vec2 d = gl_PointCoord - 0.5; float r2 = dot(d, d);',
        '  if (r2 > 0.25) discard;',
        '  float a = exp(-r2 * 9.0);',
        '  gl_FragColor = vec4(vC * a, a);',
        '}'
      ].join('\n')
    });
    points = new T.Points(geo, mat);
    points.name = 'bsc5p-stars';
    points.frustumCulled = false;
    // The same sky belongs on every rung the naked eye would see it from, so it is added to the system
    // frame AND kept visible when standing on the Sun.
    frames.system.add(points);
    status.stars = n;
    var order = cat.slice().sort(function (a, b) { return b[3] - a[3]; });
    var d = raDecFromVector(order[0][0], order[0][1], order[0][2]);
    status.brightest = { raDeg: +d.raDeg.toFixed(3), decDeg: +d.decDeg.toFixed(3),
      magnitude: +magnitudeFromBrightness(order[0][3]).toFixed(2) };
  }

  function boot() {
    if (built) return;
    T = root.THREE;
    var frames = root.__dfFrames;
    if (!T || !frames) { if (tries++ < 300) setTimeout(boot, 120); return; }
    built = true;
    fetch(CATALOGUE).then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('http ' + r.status)); })
      .then(function (cat) {
        build(cat, frames);
        root.__fieldStars = {
          points: function () { return points; },
          status: function () { return JSON.parse(JSON.stringify(status)); },
          setVisible: function (v) { if (points) points.visible = !!v; return !!(points && points.visible); },
          // Put the sphere at a given radius in system units. The ladder calls this on every rung change:
          // a backdrop has to sit inside the current far plane, and this file carries no distances, so its
          // radius is a rendering choice and is treated as one.
          fitTo: function (radiusSystemUnits) {
            if (!points || !(radiusSystemUnits > 0)) return null;
            points.scale.setScalar(radiusSystemUnits / SPHERE_R);
            return radiusSystemUnits;
          },
          // THE DOME RIDES WITH THE CAMERA. Master: "I still see stars outside their orbits." Measured and
          // true: the sphere sat at 900 AU, which is 0.014 light-years, while the NEAREST real star is
          // 4.25 ly. They were drawn 300x too close, sharing space with the planets and reading as objects
          // inside the solar system. A backdrop should have no reachable distance at all, so centring it on
          // the camera every frame puts it unmistakably beyond everything. Depth testing stays on, so the
          // planets still occlude it correctly.
          follow: function (cam) { if (points && cam) points.position.copy(cam.position); },
          // ── THE SKY BELONGS ON EVERY RUNG ────────────────────────────────────────────────────
          // It was parented to the system frame alone, so the moons rung was a black VOID — and that showed
          // the moment master sat in the jelbean's seat and looked out at nothing. From Earth orbit you see
          // stars; a rung with no sky is simply wrong. Because this dome is camera-locked and carries no real
          // distance (this catalogue has no parallaxes), it can be re-parented freely and refitted to whatever
          // far plane the rung uses. attachTo() moves it; the ladder calls this on every rung change.
          attachTo: function (frame, radiusUnits) {
            if (!points || !frame) return null;
            if (points.parent !== frame) frame.add(points);
            if (radiusUnits > 0) this.fitTo(radiusUnits);
            return frame.name || null;
          },
          // decode any star back to the sky, so a claim can always be checked
          raDecOf: function (i) {
            if (!points) return null;
            var p = points.geometry.attributes.position, R = SPHERE_R;
            return raDecFromVector(p.getX(i) / R, p.getY(i) / R, p.getZ(i) / R);
          },
          caption: function () {
            return '✦ ' + status.stars.toLocaleString() + ' catalogued stars · Yale BSC5P · directions and '
              + 'brightnesses are real, distances are NOT in this file so they lie on a celestial sphere · '
              + 'brightest: RA ' + status.brightest.raDeg + '° Dec ' + status.brightest.decDeg
              + '° V ' + status.brightest.magnitude + ' (Sirius)';
          }
        };
        var prevTick = root.__dfTick;
        root.__dfTick = function (dt, nowMs) {
          if (prevTick) prevTick(dt, nowMs);
          root.__fieldStars.follow(root.__dfCam);
        };
        console.log('[field-stars] ' + root.__fieldStars.caption());
      })
      .catch(function (e) {
        console.warn('[field-stars] catalogue unavailable (' + e.message + ') — drawing NO stars rather than inventing any');
      });
  }

  // Only mount in a browser. Making the self-test main-only (so node tools could require this file) left
  // the BROWSER path running under node, which threw on `document` — a module has to be safely importable
  // or the tooling cannot check it.
  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
