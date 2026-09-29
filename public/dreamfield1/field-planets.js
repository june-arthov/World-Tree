/* ══════════════════════════════════════════════════════════════
   field-planets.js — 🪐 THE OFFICIAL BODIES, in the sky where they are.
   Draws the eight IAU planets and the Sun at their real geocentric
   directions, at their real apparent sizes, lit to their real phases, each
   spinning about its own published axis at its own published rate.

   Maths + every published constant: field-planets-core.js
   Verified by: tools/check-planets.node.js → ALL-CHECKS-OK (114 checks)

   HOW A PLANET IS PLACED (and why not at "true" distance):
   the dreamfield is Earth-centred at 1 unit = 63.71 km, so Mars sits about
   1.2 MILLION units away and Neptune 70 million — past any sane far plane,
   and at true scale each would be a fraction of a pixel. What an observer
   actually measures is a DIRECTION and an ANGULAR DIAMETER, so that is what
   is reproduced: each body is placed on a shell at its true right ascension
   and declination, and its radius on that shell is set from its true angular
   diameter (radius = shellR · tan(θ/2)). Fly around Earth and the planets
   hold still against the stars, exactly as they should; the geometry you see
   is the geometry a telescope sees. The true distance, true radius and the
   clamp factor are all in status(), never hidden.

   THE ROTATION (master's instruction): the spin axis is the IAU pole vector,
   negated for retrograde bodies because the IAU defines "north" by position
   and not by the right-hand rule — that is why Venus turns backwards here and
   Uranus rolls on its side. The spin angle is the published prime meridian
   W = W₀ + Ẇ·d, so Jupiter completes a turn in 9h55m and Venus takes 243 days
   the wrong way. Nothing about the spin is decorative.

   VISIBILITY: a planet is only drawn on the shell; it does not light the scene
   and it never occludes Earth. Bodies below the horizon are still drawn — this
   is a view from space, not from a beach.

   TEXTURES: Solar System Scope (master's reference), CC BY 4.0, NASA-derived —
   public/assets/planets/, with the required credit in the page's #attrib line
   and the licence in that folder. Missing texture → the body's real colour,
   never a blank sphere.

   Exposes window.__fieldPlanets. No panel of its own → no LAYOUT CHARTER slot
   (its controls live in the ⬢ cockpit's PLANETS bay).
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  if (typeof window === 'undefined') return;

  var SHELL_R = 4200;                     // shell radius in field units — inside the camera's far plane
  // NO hidden size floor. The first cut floored apparent diameter at 0.55°, which silently inflated
  // even the SUN (true disc 0.525°) — a made-up number sitting exactly where a real one belongs.
  // Instead: discs are TRUE angular size, every body carries a constant-pixel MARKER so it can still
  // be found, and magnification is an explicit, labelled telescope the user turns up.
  var magnify = 1;
  var UPDATE_MS = 30000;                  // positions crawl; 30 s is plenty (the spin runs every frame)
  var TEX = '/assets/planets/';
  var MAPS = {
    sun: '2k_sun.jpg', mercury: '2k_mercury.jpg', venus: '2k_venus_atmosphere.jpg',
    mars: '2k_mars.jpg', jupiter: '2k_jupiter.jpg', saturn: '2k_saturn.jpg',
    uranus: '2k_uranus.jpg', neptune: '2k_neptune.jpg'
  };

  var built = false, tries = 0, T = null, sc = null, core = null;
  var group = null, bodies = {}, warpGet = null, visible = true, labelsOn = true;
  var markers = null, markerKeys = [];
  var status = { placed: 0, when: null, magnify: 1, trueSize: true, clamped: [], error: null };

  // Phase-correct lambert + a rim, in the body's own frame. A planet is not emissive (the Sun is).
  function bodyMaterial(key, colour) {
    var isSun = key === 'sun';
    return new T.ShaderMaterial({
      uniforms: {
        uMap: { value: null }, uHasMap: { value: 0 }, uColour: { value: new T.Color(colour) },
        uSunDir: { value: new T.Vector3(1, 0, 0) }, uSun: { value: isSun ? 1 : 0 }
      },
      vertexShader:
        'varying vec2 vUv; varying vec3 vN;\n' +
        'void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal);\n' +
        '  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader:
        'uniform sampler2D uMap; uniform float uHasMap; uniform vec3 uColour;\n' +
        'uniform vec3 uSunDir; uniform float uSun;\n' +
        'varying vec2 vUv; varying vec3 vN;\n' +
        'void main(){\n' +
        '  vec3 base = uHasMap > 0.5 ? pow(texture2D(uMap, vUv).rgb, vec3(2.2)) : uColour;\n' +
        '  if (uSun > 0.5) { gl_FragColor = vec4(pow(base * 1.35, vec3(1.0/2.2)), 1.0); return; }\n' +
        // the terminator: the SAME lambert law the globe uses, so the phase we render is the phase
        // the geometry implies — a crescent Venus is a crescent because the sun is off to one side.
        '  float l = max(0.0, dot(normalize(vN), normalize(uSunDir)));\n' +
        '  vec3 lit = base * (0.028 + 1.05 * l);\n' +           // 2.8% ambient = the faint dark limb
        '  gl_FragColor = vec4(pow(lit, vec3(1.0/2.2)), 1.0);\n' +
        '}'
    });
  }

  function label(text) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 64;
    var g = c.getContext('2d');
    g.font = '600 22px ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 18, 256, 28);
    g.fillStyle = '#cfe8f2'; g.fillText(text, 128, 32);
    var tex = new T.CanvasTexture(c);
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(150, 37, 1);
    return s;
  }

  function make(key) {
    var b = core.BODIES[key];
    var mat = bodyMaterial(key, b.colour);
    // Flattening is real geometry: Saturn is 9.8% squashed and it shows.
    var mesh = new T.Mesh(new T.SphereGeometry(1, 48, 32), mat);
    mesh.scale.set(1, 1 - b.f, 1);
    var pivot = new T.Group();          // carries the spin axis; the mesh spins inside it
    pivot.add(mesh);
    mesh.userData.realismKeep = true; pivot.userData.realismKeep = true;
    var holder = new T.Group();         // carries the position on the shell
    holder.add(pivot);
    holder.name = 'planet-' + key;
    holder.userData.realismKeep = true;       // a real body is not scene clutter — see field-realism
    var lab = label(b.name);
    holder.add(lab);
    group.add(holder);

    if (key === 'saturn') addRings(pivot, mat);

    if (MAPS[key]) {
      new T.TextureLoader().load(TEX + MAPS[key], function (tx) {
        tx.wrapS = T.RepeatWrapping; tx.wrapT = T.ClampToEdgeWrapping;
        tx.minFilter = T.LinearFilter; tx.magFilter = T.LinearFilter; tx.generateMipmaps = false;
        mat.uniforms.uMap.value = tx; mat.uniforms.uHasMap.value = 1;
      }, undefined, function () { /* keep the real colour — never a blank sphere */ });
    }
    return bodies[key] = { key: key, holder: holder, pivot: pivot, mesh: mesh, mat: mat, label: lab };
  }

  // ── SATURN'S RINGS ──────────────────────────────────────────────────────────────────────────
  // The ring plane IS the equatorial plane, so the rings are a child of the pivot that already carries
  // the IAU orientation: they inherit the pole and therefore the opening angle for free, and no separate
  // tilt has to be invented. Radii are the real edges — the C ring's inner edge at 74,658 km and the A
  // ring's outer edge at 136,775 km, i.e. 1.239 and 2.269 Saturn equatorial radii (60,268 km).
  // Which matters right now: the rings are ~9° open in mid-2026 (the March 2025 plane crossing is past),
  // and the verifier pins that against Horizons rather than trusting the model.
  var RING_INNER = 1.239, RING_OUTER = 2.269;
  var ringMat = null;
  function addRings(pivot) {
    var geo = new T.RingGeometry(RING_INNER, RING_OUTER, 256, 1);
    // RADIAL uvs: three.js maps a ring's uv across a square, but a ring texture is a radial PROFILE
    // (one pixel row from the inner edge to the outer). Rewrite u = normalised radius.
    var pos = geo.attributes.position, uv = geo.attributes.uv;
    for (var i = 0; i < pos.count; i++) {
      var r = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (r - RING_INNER) / (RING_OUTER - RING_INNER), 0.5);
    }
    uv.needsUpdate = true;
    geo.rotateX(-Math.PI / 2);                 // XY plane → the body's equatorial (XZ) plane
    ringMat = new T.ShaderMaterial({
      transparent: true, side: T.DoubleSide, depthWrite: false,
      uniforms: { uMap: { value: null }, uHasMap: { value: 0 }, uSunDir: { value: new T.Vector3(1, 0, 0) },
                  uTint: { value: new T.Color(0xd9cba8) } },
      vertexShader:
        'varying vec2 vUv; varying vec3 vN;\n' +
        'void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));\n' +
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader:
        'uniform sampler2D uMap; uniform float uHasMap; uniform vec3 uSunDir; uniform vec3 uTint;\n' +
        'varying vec2 vUv; varying vec3 vN;\n' +
        'void main(){\n' +
        '  vec4 t = uHasMap > 0.5 ? texture2D(uMap, vUv) : vec4(uTint, 0.55);\n' +
        // the rings are ice: bright, and lit from whichever face the Sun is on, so abs() not max()
        '  float l = 0.22 + 0.78 * abs(dot(normalize(vN), normalize(uSunDir)));\n' +
        '  if (t.a < 0.02) discard;\n' +
        '  gl_FragColor = vec4(pow(t.rgb, vec3(2.2)) * l, t.a);\n' +
        '  gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(1.0/2.2));\n' +
        '}'
    });
    var ring = new T.Mesh(geo, ringMat);
    ring.name = 'saturn-rings';
    ring.userData.realismKeep = true;
    ring.frustumCulled = false;
    ring.renderOrder = 1;
    pivot.add(ring);
    new T.TextureLoader().load(TEX + '2k_saturn_ring_alpha.png', function (tx) {
      tx.wrapS = T.ClampToEdgeWrapping; tx.wrapT = T.ClampToEdgeWrapping;
      tx.minFilter = T.LinearFilter; tx.magFilter = T.LinearFilter; tx.generateMipmaps = false;
      ringMat.uniforms.uMap.value = tx; ringMat.uniforms.uHasMap.value = 1;
    }, undefined, function () { /* the tint fallback stays — a ringless Saturn would be a lie */ });
  }

  // RA/Dec → the page's frame. THIS WAS WRONG (master, 2026-07-30: "the positions must correspond to
  // reality"): it used raw right ascension, but the page's frame is EARTH-FIXED — Bali stays put and the
  // sky turns — so a body drawn at its RA is out by the Greenwich sidereal angle, up to 360°, and drifts
  // instead of tracking. The core now supplies the conversion (RA − GMST, then the same ll() convention
  // index.html uses), pinned in tools/check-planets.node.js check 15, including a check that the Sun's
  // scene direction agrees with the terminator axis field-suntrack already uses.
  function dirFromRaDec(raDeg, decDeg, when) {
    var v = core.sceneFromRaDec(raDeg, decDeg, when);
    return new T.Vector3(v.x, v.y, v.z);
  }

  function now() {
    try { if (warpGet) { var w = warpGet(); if (w instanceof Date) return w; } } catch (e) {}
    return new Date();
  }

  // ── positions, sizes, phases: every 30 s ────────────────────────────────────────────────────
  function place() {
    var when = now(), placed = 0, clamped = [];
    Object.keys(bodies).forEach(function (key) {
      var o = bodies[key], g = core.geocentric(key, when);
      if (!g) { o.holder.visible = false; return; }          // Earth: no geocentric position
      o.holder.visible = true;
      var dir = dirFromRaDec(g.raDeg, g.decDeg, when);
      o.holder.position.copy(dir.multiplyScalar(SHELL_R));

      // true apparent size on the shell; magnify is 1 unless the user reaches for the telescope
      var deg = g.angDiamDeg * magnify;
      if (magnify !== 1) clamped.push(key);
      var r = SHELL_R * Math.tan(deg * Math.PI / 360);
      o.pivot.scale.setScalar(r);
      o.label.position.set(0, r + 90, 0);
      o.label.visible = labelsOn;

      // the phase: light it from where the Sun really is, as seen at the BODY
      var sunAtBody;
      if (key === 'sun') sunAtBody = new T.Vector3(0, 0, 1);
      else {
        var hp = core.heliocentricEcliptic(key, when);
        var eq = core.eclipticToEquatorial({ x: -hp.x, y: -hp.y, z: -hp.z });   // body → Sun
        var l = Math.hypot(eq.x, eq.y, eq.z) || 1;
        sunAtBody = new T.Vector3(eq.x / l, eq.y / l, -eq.z / l);
      }
      o.mat.uniforms.uSunDir.value.copy(sunAtBody);
      if (key === 'saturn' && ringMat) ringMat.uniforms.uSunDir.value.copy(sunAtBody);

      // ORIENTATION: the full IAU rotation, not an axis plus a spin angle. Previously the pivot aimed a
      // guessed axis and the mesh span `rotation.y = W`, which gets the RATE right and the PHASE
      // arbitrary — the planet turned at the correct speed showing the wrong face. Now the body's basis
      // comes from Rz(α₀+90°)·Rx(90°−δ₀)·Rz(W) carried into the scene frame, so the axis tilt, the
      // direction of turn and the meridian facing us are all the published ones. Verified against
      // Horizons' ObsSub-LON: Mars 0.26°, Jupiter 0.70°, Venus 0.005°.
      var M = core.sceneOrientationApparent(key, when);
      var col = function (i) { return new T.Vector3(M[0][i], M[1][i], M[2][i]); };
      var xb = col(0);                      // prime meridian (body +x)
      var yb = col(2);                      // north pole (body +z) → the mesh's up axis
      var zb = new T.Vector3().crossVectors(xb, yb);   // right-handed, so three.js gets a rotation
      var basis = new T.Matrix4().makeBasis(xb, yb, zb);
      o.pivot.quaternion.setFromRotationMatrix(basis);
      o.data = g;
      o.ra = g.raDeg; o.dec = g.decDeg;                 // cached for the per-frame frame update
      o.lt = core.lightTimeSeconds(g.distAU);
      placed++;
    });
    // keep the markers on the bodies
    if (markers) {
      var pa = markers.geometry.attributes.position;
      markerKeys.forEach(function (k, i) {
        var h = bodies[k] && bodies[k].holder;
        if (h && h.visible) pa.setXYZ(i, h.position.x, h.position.y, h.position.z);
        else pa.setXYZ(i, 0, 0, 0);
      });
      pa.needsUpdate = true;
    }
    status.placed = placed; status.when = when.toISOString(); status.magnify = magnify;
    status.clamped = clamped; status.trueSize = (magnify === 1);
    return status;
  }

  // ── the spin: every frame, from the published prime meridian ─────────────────────────────────
  // EVERY FRAME. Two things move, and only one of them is the planet.
  // Now that bodies are placed in the page's EARTH-FIXED frame, the whole sky sweeps past at 15°/hour, so
  // a position computed every 30 s is up to 0.125° stale — measured as a uniform 7.5 arcmin error on all
  // eight bodies, which is what gave this away (a real astronomy error would not be identical for
  // Mercury and Neptune). The slow part (heliocentric geometry, Kepler, light time) still runs on the
  // 30 s tick; the frame rotation and the spin phase are rebuilt here from the cached sky coordinates.
  function spin() {
    var when = now();
    Object.keys(bodies).forEach(function (key) {
      var o = bodies[key];
      if (!o.holder.visible || o.ra == null) return;
      var d = core.sceneFromRaDec(o.ra, o.dec, when);
      var r = o.holder.position.length() || SHELL_R;
      o.holder.position.set(d.x * r, d.y * r, d.z * r);
      var M = core.orientationWithLightTime(key, when, o.lt);
      var col = function (i) { return new T.Vector3(M[0][i], M[1][i], M[2][i]); };
      var xb = col(0), yb = col(2);
      var zb = new T.Vector3().crossVectors(xb, yb);
      o.pivot.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(xb, yb, zb));
      o.mesh.rotation.y = 0;                     // the basis owns the phase now
    });
    // the markers ride with them
    if (markers) {
      var pa = markers.geometry.attributes.position;
      markerKeys.forEach(function (k, i) {
        var h = bodies[k] && bodies[k].holder;
        if (h && h.visible) pa.setXYZ(i, h.position.x, h.position.y, h.position.z);
      });
      pa.needsUpdate = true;
    }
  }

  function boot() {
    if (built) return;
    T = root.THREE; core = root.FieldPlanetsCore;
    try { sc = (window.__earthRoot || scene); } catch (e) {}
    if (!T || !core || !sc) { if (tries++ < 240) setTimeout(boot, 250); return; }
    built = true;

    try { warpGet = (root.__fieldOrrery && root.__fieldOrrery.now) ? root.__fieldOrrery.now : null; } catch (e) {}

    group = new T.Group(); group.name = 'field-planets';
    group.userData.realismKeep = true;      // the photographic sweep must not hide real bodies
    sc.add(group);

    ['sun'].concat(core.ORDER).forEach(function (k) { if (k !== 'earth') make(k); });

    // MARKERS: at true angular size Neptune's disc is 2.3 arcsec — a thousandth of a pixel. A marker
    // is honest where an inflated disc is not: it says "the body is HERE", it claims nothing about
    // size, and sizeAttenuation:false keeps it a constant few pixels at any distance.
    var keys = Object.keys(bodies);
    var mg = new T.BufferGeometry();
    mg.setAttribute('position', new T.BufferAttribute(new Float32Array(keys.length * 3), 3));
    mg.setAttribute('color', new T.BufferAttribute(new Float32Array(keys.length * 3), 3));
    markers = new T.Points(mg, new T.PointsMaterial({
      size: 7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false
    }));
    markers.name = 'planet-markers';
    markers.frustumCulled = false;
    markers.userData.realismKeep = true;      // per-object: field-realism sweeps children, not just roots
    keys.forEach(function (k, i) {
      var c = new T.Color(core.BODIES[k].colour);
      mg.attributes.color.setXYZ(i, c.r, c.g, c.b);
    });
    markerKeys = keys;
    group.add(markers);
    place();
    setInterval(place, UPDATE_MS);

    // spin on the page's own loop if we can hook it; otherwise our own rAF
    (function tick() { requestAnimationFrame(tick); if (visible) spin(); })();

    root.__fieldPlanets = {
      group: group,
      setVisible: function (v) { visible = !!v; group.visible = !!v; return visible; },
      isVisible: function () { return !!(group && group.visible); },
      setLabels: function (v) { labelsOn = !!v; place(); return labelsOn; },
      labelsOn: function () { return labelsOn; },
      // the telescope: 1 = true angular size (the honest default). Anything else is stated in status().
      setMagnify: function (m) { magnify = Math.max(1, Math.min(400, +m || 1)); place(); return magnify; },
      magnify: function () { return magnify; },
      setMarkers: function (v) { if (markers) markers.visible = !!v; return !!(markers && markers.visible); },
      markersOn: function () { return !!(markers && markers.visible); },
      refresh: place,
      // where a body is, right now, in the terms an observer uses
      body: function (k) {
        var o = bodies[k]; if (!o || !o.data) return null;
        var b = core.BODIES[k];
        return {
          name: b.name, designation: b.designation,
          raDeg: +o.data.raDeg.toFixed(3), decDeg: +o.data.decDeg.toFixed(3),
          distKm: Math.round(o.data.distKm), distAU: +o.data.distAU.toFixed(4),
          angDiamArcsec: +o.data.angDiamArcsec.toFixed(1),
          phasePct: Math.round(o.data.phase * 100),
          radiusKm: b.radiusKm, rotationHours: +core.rotationPeriodHours(k).toFixed(3),
          retrograde: core.isRetrograde(k), obliquityDeg: +core.obliquityDeg(k, now()).toFixed(2),
          orbitDays: k === 'sun' ? null : +core.orbitalPeriodDays(k, now()).toFixed(2)
        };
      },
      all: function () { var out = {}; Object.keys(bodies).forEach(function (k) { out[k] = this.body(k); }, this); return out; },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      caption: function () {
        return status.placed + ' official bodies · ' + core.caption()
          + (magnify === 1 ? ' · discs at TRUE angular size (markers show where they are)'
                           : ' · telescope ×' + magnify + ' (discs magnified, positions unchanged)');
      }
    };
    console.log('[field-planets] ' + status.placed + ' IAU bodies placed at their real RA/Dec — '
      + 'spin from the published prime meridian (Venus retrograde, Uranus on its side), '
      + 'phase from the real Sun direction');
  }

  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
