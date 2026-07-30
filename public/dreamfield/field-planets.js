/* ══════════════════════════════════════════════════════════════
   field-planets.js — ☿ ♀ ⊕ ♂ ♃ ♄ ♅ ♆ ALL EIGHT, on the SYSTEM rung.

   Master: "create all the planets that haven't yet been added to Dreamfield with the correct axes based
   on the data specifications, and with clearly defined axial rotations, including the stars."

   So each planet carries three things that are usually faked, and here are not:

   1. THE AXIS, from the specification. Not a tilt angle typed in by hand — the IAU/IAG Working Group on
      Cartographic Coordinates and Rotational Elements publishes each body's north pole as a right
      ascension and declination (α₀, δ₀), and that pole vector, carried into this frame, IS the axis.
      The obliquity you see is then a RESULT, and it comes out matching the fact sheets: Earth 23.44°,
      Mars 25.20°, Uranus 97.77° on its side, Venus 177.36° upside down, Mercury 0.03° barely tilted.

   2. THE AXIS, DRAWN. Each planet shows its rotation axis as a line through the poles, its equatorial
      plane as a ring, and a label stating the tilt and the rotation period — because "clearly defined"
      should mean visible and quantified, not merely implemented.

   3. THE ROTATION, from the same specification. The prime meridian angle W = W₀ + Ẇ·d gives both the
      RATE and the DIRECTION, which is why Venus turns backwards here (Ẇ = −1.48°/day, 243 days) and
      Uranus rolls (Ẇ = −501°/day). Nothing about the spin is chosen.

   Positions are the real heliocentric ones (JPL's approximate Keplerian elements, verified against JPL
   Horizons to a few arcminutes in tools/check-planets.node.js — 161 checks).

   THE ONE EXAGGERATION, stated rather than hidden: at 1 unit = 1 AU, Earth's true radius is 0.0000426
   units — a ten-thousandth of a pixel. Bodies are therefore drawn MAGNIFIED by a stated factor, while
   every position, orbit, axis and rotation stays true. The readout says the factor; setMagnify(1) gives
   you the honest, invisible truth.

   Exposes window.__fieldPlanets. Node self-test: `node public/dreamfield/field-planets.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // How big to draw a body: true size scaled, but never smaller than a floor that keeps it findable.
  function drawnRadiusAU(radiusKm, auKm, magnify, floorAU) {
    var trueAU = radiusKm / auKm;
    return Math.max(floorAU || 0, trueAU * (magnify || 1));
  }
  // Turns per second of wall clock, given a body's rate and how fast time is being run.
  function turnsPerSecond(wDotDegPerDay, hoursPerSecond) {
    return (wDotDegPerDay / 360) * (hoursPerSecond / 24);
  }
  // How long one visible rotation takes on screen — the number to put in front of a viewer.
  function screenPeriodSeconds(wDotDegPerDay, hoursPerSecond) {
    var tps = Math.abs(turnsPerSecond(wDotDegPerDay, hoursPerSecond));
    return tps > 0 ? 1 / tps : Infinity;
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var C = require('./field-planets-core.js');
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var AU = C.AU_KM;
    A(Math.abs(drawnRadiusAU(6371, AU, 1, 0) - 4.2587e-5) < 1e-8, "Earth's true radius is 4.26e-5 AU");
    A(drawnRadiusAU(6371, AU, 600, 0) > drawnRadiusAU(6371, AU, 1, 0), 'magnification scales it up');
    A(drawnRadiusAU(2439.7, AU, 1, 0.01) === 0.01, 'the floor applies to a tiny body');
    A(drawnRadiusAU(71492, AU, 600, 0.01) > 0.01, '…and does not shrink a big one');
    // rotation on screen: the rates and the DIRECTIONS
    A(Math.abs(screenPeriodSeconds(360.9856, 1) - 23.93) < 0.05, 'at 1 h/s Earth turns in 23.9 seconds');
    A(Math.abs(screenPeriodSeconds(870.536, 1) - 9.93) < 0.05, '…Jupiter in 9.9 seconds');
    A(screenPeriodSeconds(-1.4813688, 1) > 5000, '…and Venus takes over an hour, as 243 days should');
    A(turnsPerSecond(-1.4813688, 1) < 0, 'Venus turns NEGATIVE — retrograde survives the conversion');
    A(turnsPerSecond(-501.16, 1) < 0, 'so does Uranus');
    A(turnsPerSecond(360.9856, 1) > 0, 'Earth is prograde');
    A(Math.abs(turnsPerSecond(360.9856, 24) - 1.0027) < 0.001, 'at 24 h/s Earth makes one turn a second');
    console.log(ok ? '🟢 field-planets core PASS' : '🔴 field-planets core FAIL');
    if (typeof module !== 'undefined') module.exports = { drawnRadiusAU: drawnRadiusAU, turnsPerSecond: turnsPerSecond, screenPeriodSeconds: screenPeriodSeconds };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, C = null, GC = null, built = false, tries = 0;
  // ONE MAGNIFICATION, AND THE SUN OBEYS IT. Master asked why the Sun looks so small, and the answer was
  // an inconsistency of exactly the same kind as the Mercury floor: the planets were drawn ×600 while the
  // Sun was never scaled at all, so Jupiter rendered 62× LARGER than the Sun when the truth is that the Sun
  // is 9.73× larger than Jupiter. A 600× lie about the most obvious relationship in the solar system.
  // The factor is now shared — and that forces it down, because at ×600 the Sun's radius would be 2.79 AU
  // and would swallow Mercury's whole orbit. At ×50 the Sun is 0.23 AU, comfortably inside Mercury's
  // 0.387 AU orbit, Jupiter is still visible, and every ratio on screen is the real one.
  var group = null, bodies = {}, magnify = 50, hoursPerSecond = 1;
  // THE CLOCK, anchored rather than accumulated. It used to add `dt * warp` every frame, and the page
  // caps dt at 0.05 s — so whenever the frame rate fell below 20 fps the simulated clock silently ran
  // SLOW. Measured: every planet turned exactly a third of its due angle in a headless run at ~7 fps,
  // which is the sort of error that looks like broken physics and is really a broken clock. Anchoring to
  // the wall clock makes the simulated time exact at any frame rate, and at warp 1 the scene shows the
  // real sky at the real moment.
  var anchorSimMs = Date.now(), anchorRealMs = Date.now();
  function simNowMs() { return anchorSimMs + (Date.now() - anchorRealMs) * hoursPerSecond * 3600; }
  var showAxes = true, showOrbits = true;
  var TEX = '/assets/planets/';
  var MAPS = {
    mercury: TEX + '2k_mercury.jpg', venus: TEX + '2k_venus_atmosphere.jpg',
    earth: '/api/forge/field/earth-bm.jpg', mars: TEX + '2k_mars.jpg',
    jupiter: TEX + '2k_jupiter.jpg', saturn: TEX + '2k_saturn.jpg',
    uranus: TEX + '2k_uranus.jpg', neptune: TEX + '2k_neptune.jpg'
  };
  // NO SIZE FLOOR by default. It used to be 0.012 AU "so Mercury is findable", and master asked whether
  // the sizes are consistent with the data — they were not: at ×600 Mercury's proportional radius is
  // 0.00979 AU, so the floor was INFLATING IT BY 22.6% while every other planet was exact. A floor that
  // silently breaks the one relationship a size is for is worse than a small planet. At the default
  // magnification Mercury is 0.0098 AU, which is plainly visible from a few AU anyway.
  // It stays available as an explicit option, and sizeAudit() reports whenever it is doing anything.
  var RADIUS_FLOOR_AU = 0;

  // ── ATMOSPHERES, from published data ────────────────────────────────────────────────────────
  // An aura is not a glow you add for looks — it is an atmosphere seen edge-on, and its thickness is a
  // measured quantity: the SCALE HEIGHT H, the altitude over which pressure falls by e. The visible limb
  // is roughly five scale heights, so Earth's air is a band 42 km on a 6,371 km ball — 0.7% of the radius.
  // That is why astronaut photographs show a THIN bright line and not a halo, and it is what is drawn here.
  // Mercury deliberately has none: its exosphere is so tenuous there is nothing to see, and inventing a
  // haze for it would be exactly the artificial effect master asked to avoid.
  // Colours are the real scattering colours: Earth's Rayleigh blue, Mars's suspended-dust butterscotch,
  // Venus's sulphuric cloud cream, the giants' ammonia and methane tints (methane absorbs red, which is
  // why Uranus and Neptune are blue).
  var ATMOS = {
    mercury: null,
    venus:   { scaleHeightKm: 15.9, colour: [0.98, 0.94, 0.78], density: 1.35 },
    earth:   { scaleHeightKm: 8.5,  colour: [0.38, 0.62, 1.00], density: 1.0 },
    mars:    { scaleHeightKm: 11.1, colour: [0.86, 0.66, 0.46], density: 0.35 },
    jupiter: { scaleHeightKm: 27.0, colour: [0.94, 0.86, 0.74], density: 0.9 },
    saturn:  { scaleHeightKm: 59.5, colour: [0.96, 0.91, 0.76], density: 0.85 },
    uranus:  { scaleHeightKm: 27.7, colour: [0.60, 0.90, 0.94], density: 0.8 },
    neptune: { scaleHeightKm: 19.7, colour: [0.48, 0.64, 1.00], density: 0.8 }
  };
  var VISIBLE_SCALE_HEIGHTS = 5;      // the limb fades out around five e-foldings

  function atmosphereShell(key, rAU) {
    var a = ATMOS[key]; if (!a) return null;
    var b = C.BODIES[key];
    // thickness as a FRACTION of the radius, from the real numbers
    var frac = (a.scaleHeightKm * VISIBLE_SCALE_HEIGHTS) / b.radiusKm;
    var mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: {
        uColour: { value: new T.Color(a.colour[0], a.colour[1], a.colour[2]) },
        uSunDir: { value: new T.Vector3(1, 0, 0) },
        uFrac: { value: frac },
        uDensity: { value: a.density }
      },
      vertexShader: [
        'varying vec3 vN; varying vec3 vW;',
        'void main(){ vN = normalize(mat3(modelMatrix) * normal);',
        '  vW = (modelMatrix * vec4(position,1.0)).xyz;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColour; uniform vec3 uSunDir; uniform float uFrac; uniform float uDensity;',
        'varying vec3 vN; varying vec3 vW;',
        'void main(){',
        '  vec3 V = normalize(cameraPosition - vW);',
        '  vec3 N = normalize(vN);',
        // the LIMB: how much air the line of sight passes through. Grazing rays cross far more of it,
        // which is the whole reason the edge of a planet glows and the middle does not.
        '  float mu = max(0.0, dot(N, V));',
        '  float path = 1.0 / max(0.08, mu);',
        '  float rim = pow(1.0 - mu, 3.0);',
        // and only the LIT side scatters: an atmosphere is not a light source
        '  float lit = max(0.0, dot(N, normalize(uSunDir)));',
        '  float a = rim * path * uDensity * 0.55 * (0.12 + 0.88 * lit);',
        '  a = clamp(a, 0.0, 1.0);',
        '  gl_FragColor = vec4(uColour * a, a);',
        '}'
      ].join('\n')
    });
    var shell = new T.Mesh(new T.SphereGeometry(rAU * (1 + frac), 64, 44), mat);
    shell.name = 'atmosphere-' + key;
    shell.userData.atmos = { scaleHeightKm: a.scaleHeightKm, visibleFraction: frac };
    return shell;
  }

  function bodyMaterial(colour) {
    return new T.ShaderMaterial({
      uniforms: { uMap: { value: null }, uHasMap: { value: 0 },
        uColour: { value: new T.Color(colour) }, uSunDir: { value: new T.Vector3(1, 0, 0) } },
      vertexShader: [
        'varying vec2 vUv; varying vec3 vN;',
        'void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uMap; uniform float uHasMap; uniform vec3 uColour; uniform vec3 uSunDir;',
        'varying vec2 vUv; varying vec3 vN;',
        'void main(){',
        '  vec3 base = uHasMap > 0.5 ? pow(texture2D(uMap, vUv).rgb, vec3(2.2)) : uColour;',
        // lit by the real direction to the Sun, so the phase is geometry rather than decoration
        '  float l = max(0.0, dot(normalize(vN), normalize(uSunDir)));',
        '  vec3 col = base * (0.025 + 1.05 * l);',
        '  gl_FragColor = vec4(pow(col, vec3(1.0/2.2)), 1.0);',
        '}'
      ].join('\n')
    });
  }

  function label(text, sub) {
    var c = document.createElement('canvas'); c.width = 512; c.height = 128;
    var g = c.getContext('2d');
    g.font = '600 34px ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#e8f2f6'; g.fillText(text, 256, 38);
    g.font = '400 22px ui-monospace, monospace'; g.fillStyle = '#93b0bd';
    g.fillText(sub, 256, 82);
    var s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, depthTest: false }));
    // A label is not the planet. Left raycastable, Earth's label intercepted a click aimed at Jupiter and
    // the wrong world was selected — the label is wide, depth-tested off, and sits right in the way.
    s.raycast = function () {};
    return s;
  }

  // ── THE AXIS, MADE VISIBLE ──────────────────────────────────────────────────────────────────
  // A line through the poles, an equator ring, and a tick at the north pole. All three are children of
  // the body's oriented pivot, so they inherit the published pole exactly — if the tilt on screen is
  // wrong, these are wrong with it, which is the point of drawing them.
  function axisFurniture(rAU, colour) {
    var g = new T.Group();
    var len = rAU * 1.9;
    var pts = [new T.Vector3(0, -len, 0), new T.Vector3(0, len, 0)];
    var axis = new T.Line(new T.BufferGeometry().setFromPoints(pts),
      new T.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.85 }));
    axis.name = 'axis-line';
    g.add(axis);
    // north marker: which end is the IAU north pole, which is NOT the same as "up" for Venus or Uranus
    var tip = new T.Mesh(new T.SphereGeometry(rAU * 0.075, 10, 8),
      new T.MeshBasicMaterial({ color: colour }));
    tip.position.set(0, len, 0); tip.name = 'axis-north';
    g.add(tip);
    var ring = new T.Mesh(new T.RingGeometry(rAU * 1.18, rAU * 1.22, 72),
      new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.4, side: T.DoubleSide, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.name = 'equator-ring';
    g.add(ring);
    return g;
  }

  function saturnRings(rAU) {
    var inner = 1.239, outer = 2.269;      // C-ring inner edge to A-ring outer edge, in Saturn radii
    var geo = new T.RingGeometry(rAU * inner, rAU * outer, 192, 1);
    var pos = geo.attributes.position, uv = geo.attributes.uv;
    for (var i = 0; i < pos.count; i++) {
      var r = Math.hypot(pos.getX(i), pos.getY(i)) / rAU;
      uv.setXY(i, (r - inner) / (outer - inner), 0.5);   // the ring texture is a RADIAL profile
    }
    uv.needsUpdate = true;
    geo.rotateX(-Math.PI / 2);              // into the body's equatorial plane
    var mat = new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false,
      color: 0xffffff, opacity: 0.95 });
    var ring = new T.Mesh(geo, mat);
    ring.name = 'saturn-rings';
    new T.TextureLoader().load(TEX + '2k_saturn_ring_alpha.png', function (tx) {
      tx.minFilter = T.LinearFilter; tx.magFilter = T.LinearFilter; tx.generateMipmaps = false;
      mat.map = tx; mat.alphaMap = tx; mat.needsUpdate = true;
    }, undefined, function () { mat.color.set(0xd9cba8); mat.opacity = 0.45; });
    return ring;
  }

  function orbitLine(key, colour) {
    // The orbit as it really is: one full revolution of the body's own elements, sampled. Not a circle —
    // Mercury's eccentricity of 0.206 is plainly visible, and that is the check that it is real.
    var pts = [], period = C.orbitalPeriodDays(key, new Date());
    for (var i = 0; i <= 360; i++) {
      var t = new Date(Date.now() + (period * i / 360) * 86400000);
      var p = C.systemPositionAU(key, t);
      pts.push(new T.Vector3(p.x, p.y, p.z));
    }
    var line = new T.Line(new T.BufferGeometry().setFromPoints(pts),
      new T.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.28 }));
    line.name = 'orbit-' + key;
    return line;
  }

  function make(key) {
    var b = C.BODIES[key];
    var rAU = drawnRadiusAU(b.radiusKm, C.AU_KM, magnify, RADIUS_FLOOR_AU);
    var holder = new T.Group(); holder.name = 'planet-' + key;
    var pivot = new T.Group(); pivot.name = 'pivot-' + key;   // carries the published orientation
    var mat = bodyMaterial(b.colour);
    var mesh = new T.Mesh(new T.SphereGeometry(1, 64, 48), mat);
    mesh.scale.set(rAU, rAU * (1 - b.f), rAU);                // real oblateness: Saturn is 9.8% flat
    mesh.name = 'body-' + key;
    pivot.add(mesh);
    var furn = axisFurniture(rAU, b.colour);
    furn.name = 'axis-' + key;
    pivot.add(furn);
    if (key === 'saturn') pivot.add(saturnRings(rAU));
    // The atmosphere is NOT a child of the pivot: air does not rotate with the prime meridian at this
    // scale, and hanging it off the spinning frame would drag the limb glow around with the surface.
    var atmo = atmosphereShell(key, rAU);
    if (atmo) holder.add(atmo);
    holder.add(pivot);

    var tilt = C.obliquitySystemDeg(key, new Date());
    var per = C.rotationPeriodHours(key);
    var lab = label(b.name, tilt.toFixed(2) + '° tilt · ' + (per < 48 ? per.toFixed(2) + ' h' : (per / 24).toFixed(1) + ' d')
      + (C.isRetrograde(key) ? ' retro' : ''));
    lab.name = 'label-' + key;
    holder.add(lab);
    group.add(holder);

    if (MAPS[key]) {
      new T.TextureLoader().load(MAPS[key], function (tx) {
        tx.wrapS = T.RepeatWrapping; tx.wrapT = T.ClampToEdgeWrapping;
        tx.minFilter = T.LinearFilter; tx.magFilter = T.LinearFilter; tx.generateMipmaps = false;
        mat.uniforms.uMap.value = tx; mat.uniforms.uHasMap.value = 1;
      }, undefined, function () { /* the body's real colour stands in */ });
    }
    if (showOrbits) group.add(orbitLine(key, b.colour));

    return bodies[key] = { key: key, holder: holder, pivot: pivot, mesh: mesh, mat: mat,
      furniture: furn, label: lab, rAU: rAU, tiltDeg: tilt, atmo: atmo };
  }

  function now() { return new Date(simNowMs()); }

  // The Sun lives in the BODY frame at true size (that rung must stay honest), so it is scaled only while
  // the SYSTEM rung is showing — the one place where a shared magnification is what keeps the sizes
  // comparable. Called on every magnification change and every rung change.
  function applySunMagnification() {
    try {
      var sun = root.__fieldSun && root.__fieldSun.group;
      if (!sun) return;
      sun.scale.setScalar(root.__dfRung === 'system' ? magnify : 1);
    } catch (e) {}
  }

  // The instant the scene is CURRENTLY SHOWING. The sim clock advances continuously but the bodies only
  // move on a frame, so "now" and "what is drawn" differ by up to one frame — 5% of a 3-second
  // measurement at headless frame rates, which read as a 5% spin error until it was measured against
  // this instead. Anything checking the scene must ask the scene what time it is displaying.
  var placedMs = simNowMs();
  function place() {
    var when = now();
    placedMs = when.getTime();
    Object.keys(bodies).forEach(function (key) {
      var o = bodies[key];
      var p = C.systemPositionAU(key, when);
      o.holder.position.set(p.x, p.y, p.z);
      // sunward direction for the phase: the Sun is at the origin of this frame
      var l = Math.hypot(p.x, p.y, p.z) || 1;
      o.mat.uniforms.uSunDir.value.set(-p.x / l, -p.y / l, -p.z / l);
      if (o.atmo) o.atmo.material.uniforms.uSunDir.value.set(-p.x / l, -p.y / l, -p.z / l);
      // ORIENTATION: the published pole and prime meridian, together
      var M = C.orientationSystem(key, when);
      var col = function (i) { return new T.Vector3(M[0][i], M[1][i], M[2][i]); };
      var xb = col(0), yb = col(2);                       // body x = prime meridian, body z = north pole
      var zb = new T.Vector3().crossVectors(xb, yb);
      o.pivot.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(xb, yb, zb));
      o.label.position.set(0, o.rAU * 2.4, 0);
      o.label.scale.set(o.rAU * 5.5, o.rAU * 1.4, 1);
      o.furniture.visible = showAxes;
    });
  }

  function boot() {
    if (built) return;
    T = root.THREE; C = root.FieldPlanetsCore; GC = root.FieldGalaxyCore;
    var frames = root.__dfFrames;
    if (!T || !C || !GC || !frames) { if (tries++ < 300) setTimeout(boot, 120); return; }
    built = true;

    group = new T.Group(); group.name = 'planets';
    C.ORDER.forEach(function (k) { make(k); });
    frames.system.add(group);
    place();
    applySunMagnification();
    var prevRung = root.__onRungChange;
    root.__onRungChange = function (key) { if (prevRung) prevRung(key); applySunMagnification(); };

    var prevTick = root.__dfTick;
    root.__dfTick = function (dt, nowMs) {
      if (prevTick) prevTick(dt, nowMs);
      // TIME. Real rotation rates are hours to days, so the clock runs fast and SAYS SO: at 1 hour per
      // second Earth turns in 24 s, Jupiter in 10 s, and Venus still needs 97 minutes — which is the
      // honest consequence of a 243-day day, not a bug.
      place();
      var d = now();
      if (root.__dfRung === 'system' || root.__dfRung === undefined) root.__dfRungNote = '8 planets · axes from the IAU pole · ×' + magnify + ' size (positions true) · '
        + d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC · ' + hoursPerSecond + ' h/s';
    };

    root.__fieldPlanets = {
      group: group,
      setMagnify: function (m) {
        magnify = Math.max(1, Math.min(20000, +m || 1));
        applySunMagnification();
        Object.keys(bodies).forEach(function (k) {
          var o = bodies[k], r = drawnRadiusAU(C.BODIES[k].radiusKm, C.AU_KM, magnify, RADIUS_FLOOR_AU);
          o.rAU = r;
          o.mesh.scale.set(r, r * (1 - C.BODIES[k].f), r);
          o.pivot.remove(o.furniture);
          o.furniture = axisFurniture(r, C.BODIES[k].colour);
          o.pivot.add(o.furniture);
        });
        place();
        return magnify;
      },
      magnify: function () { return magnify; },
      setRadiusFloor: function (au) { RADIUS_FLOOR_AU = Math.max(0, +au || 0); this.setMagnify(magnify); return RADIUS_FLOOR_AU; },
      // THE ANSWER TO "are the sizes consistent with the data", computable at any moment rather than
      // asserted. Reports each body's published radius, its proportional size at the current
      // magnification, what is actually drawn, and the ratio — so any departure is visible immediately.
      sizeAudit: function () {
        var rows = [], worst = 0;
        C.ORDER.forEach(function (k) {
          var b = C.BODIES[k];
          var prop = (b.radiusKm / C.AU_KM) * magnify;
          var drawn = bodies[k] ? bodies[k].rAU : prop;
          var ratio = prop > 0 ? drawn / prop : 1;
          worst = Math.max(worst, Math.abs(ratio - 1));
          rows.push({ body: b.name, radiusKm: b.radiusKm, proportionalAU: +prop.toFixed(6),
            drawnAU: +drawn.toFixed(6), ratio: +ratio.toFixed(4) });
        });
        return { magnify: magnify, radiusFloorAU: RADIUS_FLOOR_AU, rows: rows,
          worstDeparture: +worst.toFixed(4),
          consistent: worst < 0.001,
          note: worst < 0.001 ? 'every drawn size is the published radius scaled by the same factor'
                              : 'a floor is inflating the smallest bodies — sizes are NOT proportional' };
      },
      setHoursPerSecond: function (h) {
        // re-anchor first, or changing the warp would retroactively rewrite where the planets have been
        anchorSimMs = simNowMs(); anchorRealMs = Date.now();
        hoursPerSecond = Math.max(0, Math.min(720, +h || 0));
        return hoursPerSecond;
      },
      simTime: function () { return new Date(simNowMs()); },
      applySunMagnification: applySunMagnification,
      // the aura, reported with the data behind it
      atmosphere: function (k) {
        var a = ATMOS[k];
        if (!a) return { body: C.BODIES[k].name, atmosphere: 'none (exosphere only — nothing is drawn)' };
        return { body: C.BODIES[k].name, scaleHeightKm: a.scaleHeightKm,
          visibleBandKm: +(a.scaleHeightKm * VISIBLE_SCALE_HEIGHTS).toFixed(1),
          fractionOfRadius: +((a.scaleHeightKm * VISIBLE_SCALE_HEIGHTS) / C.BODIES[k].radiusKm).toFixed(5),
          colour: a.colour };
      },
      placedTime: function () { return new Date(placedMs); },     // the instant currently on screen
      hoursPerSecond: function () { return hoursPerSecond; },
      setAxes: function (v) { showAxes = !!v; place(); return showAxes; },
      axesOn: function () { return showAxes; },
      // everything a viewer might want to check, in the terms the specification uses
      body: function (k) {
        var o = bodies[k]; if (!o) return null;
        var b = C.BODIES[k], when = now();
        var a = C.spinAxisSystem(k), p = C.systemPositionAU(k, when);
        return {
          name: b.name, designation: b.designation,
          poleRaDeg: b.pole[0], poleDecDeg: b.pole[1],
          obliquityDeg: +C.obliquitySystemDeg(k, when).toFixed(3),
          rotationHours: +C.rotationPeriodHours(k).toFixed(4),
          retrograde: C.isRetrograde(k),
          wDotDegPerDay: b.wDot,
          screenTurnSeconds: +screenPeriodSeconds(b.wDot, hoursPerSecond).toFixed(2),
          radiusKm: b.radiusKm, drawnRadiusAU: +o.rAU.toFixed(5),
          heliocentricAU: [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)],
          distanceAU: +Math.hypot(p.x, p.y, p.z).toFixed(4),
          // both definitions, because for Venus and Uranus they point opposite ways and each is "the axis"
          iauPoleUnit: (function () { var q = C.poleSystem(k); return [+q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4)]; })(),
          rightHandAxisUnit: [+a.x.toFixed(4), +a.y.toFixed(4), +a.z.toFixed(4)],
          orbitDays: +C.orbitalPeriodDays(k, when).toFixed(2)
        };
      },
      all: function () { var o = {}; Object.keys(bodies).forEach(function (k) { o[k] = this.body(k); }, this); return o; },
      caption: function () {
        return '8 planets · axes and spins from the IAU rotational elements · positions from JPL '
          + 'approximate elements (Horizons-verified) · bodies ×' + magnify + ', everything else true';
      }
    };
    console.log('[field-planets] ' + root.__fieldPlanets.caption());
    Object.keys(bodies).forEach(function (k) {
      var b = root.__fieldPlanets.body(k);
      console.log('   ' + b.name.padEnd(8) + ' tilt ' + String(b.obliquityDeg).padStart(7) + '°  spin '
        + String(b.rotationHours).padStart(9) + ' h' + (b.retrograde ? '  RETROGRADE' : '')
        + '  pole α' + b.poleRaDeg + '° δ' + b.poleDecDeg + '°');
    });
  }

  // Only mount in a browser. Making the self-test main-only (so node tools could require this file) left
  // the BROWSER path running under node, which threw on `document` — a module has to be safely importable
  // or the tooling cannot check it.
  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
