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

  // ── SPIN SLOWDOWN ───────────────────────────────────────────────────────────────────────────
  // Master: "the rotation is too fast." Measured at the default 1 day per second, one full turn took
  // Jupiter 414 ms and Earth 997 ms — Jupiter was spinning 2.4 times a SECOND, which reads as a top, not
  // a planet. The cause is a genuine conflict between two things master has asked for: orbits need a fast
  // clock to be visible at all, and rotation needs a slow one to be watchable. No single rate satisfies
  // both, so the SPIN gets its own divisor while POSITIONS stay on the true clock.
  // What is preserved: the RATIOS, which are the physically meaningful part. Jupiter's day really is 2.4×
  // shorter than Earth's, Venus really is 243 days, and those relationships stay exact — only the common
  // scale is slowed. The readout states the divisor and setSpinSlowdown(1) restores true rate.
  // RESOLVED BY MASTER'S NEXT INSTRUCTION: "follow the rotation based on the time. we use Bali time."
  // I had answered "the rotation is too fast" with a ÷12 divisor on the spin clock. It slowed the spin, but
  // at the cost of the thing that matters: with a divisor the prime meridian no longer corresponds to the
  // actual moment, so the WRONG FACE of Earth points at the Sun. Following the clock answers both complaints
  // at once, because at real time Earth turns 15° per hour — correct, and not fast at all. The divisor is
  // therefore 1 by default (true rate) and survives only as an explicit override.
  var spinSlowdown = 1;
  function spinTimeMs() {
    return spinSlowdown === 1 ? simNowMs()
      : anchorSimMs + (Date.now() - anchorRealMs) * (hoursPerSecond / spinSlowdown) * 3600;
  }
  var showAxes = true, showOrbits = true;
  var TEX = '/assets/planets/';
  var MAPS = {
    mercury: TEX + '2k_mercury.jpg', venus: TEX + '2k_venus_atmosphere.jpg',
    earth: TEX + '2k_earth_daymap.jpg', mars: TEX + '2k_mars.jpg',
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

  // ── CLOUDS ──────────────────────────────────────────────────────────────────────────────────
  // Master asked why Earth has no clouds, and the answer was that I had given it a CLOUDLESS map: the Blue
  // Marble composite is deliberately clear-sky. Clouds are their own layer in reality — they sit ~12 km up
  // and move with the winds rather than with the ground — so they get their own shell here, slightly larger
  // than the surface and turning at a slightly different rate. Venus gets the same treatment because its
  // atmosphere is what you actually see of it: its cloud deck circles the planet in 4 days while the
  // surface takes 243, the fastest super-rotation in the solar system.
  var CLOUDS = {
    earth: { map: TEX + '2k_earth_clouds.jpg', altKm: 12, superRotationDays: 30, opacity: 0.9 },
    venus: { map: TEX + '2k_venus_atmosphere.jpg', altKm: 60, superRotationDays: 4.2, opacity: 1.0 }
  };
  function cloudShell(key, rAU) {
    var c = CLOUDS[key]; if (!c) return null;
    var b = C.BODIES[key];
    var frac = c.altKm / b.radiusKm;
    var mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.FrontSide,
      uniforms: { uMap: { value: null }, uHasMap: { value: 0 }, uSunDir: { value: new T.Vector3(1, 0, 0) },
        uSpin: { value: 0 }, uOpacity: { value: c.opacity } },
      vertexShader: [
        'varying vec2 vUv; varying vec3 vN;',
        'void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uMap; uniform float uHasMap; uniform vec3 uSunDir;',
        'uniform float uSpin; uniform float uOpacity;',
        'varying vec2 vUv; varying vec3 vN;',
        'void main(){',
        '  if (uHasMap < 0.5) discard;',
        '  vec2 uv = vec2(fract(vUv.x + uSpin), vUv.y);',
        '  vec3 t = texture2D(uMap, uv).rgb;',
        // The cloud map is a bright RGB image, NOT an alpha mask. Taking its luminance directly gave cover
        // near 1 across the whole texture, so the shell painted solid white over the planet and the result
        // read as "no clouds" — master saw exactly that. Clear sky in these maps is dark, so the opacity is
        // the luminance pushed through a curve that keeps only the genuinely bright pixels.
        // THE THRESHOLD, MEASURED rather than guessed. I set smoothstep(0.32, 0.92) twice on intuition and
        // both times the clouds vanished. Sampling the actual map: mean luminance 71/255 (0.28), 38% of it
        // below 40, only 15% above 140 — it is a mostly DARK image with bright cloud on top, so a threshold
        // starting at 0.32 discarded almost all of it. Keyed to the real distribution: fade in from 0.10
        // (above the dark clear-sky floor) and saturate by 0.55, which captures the top ~30% as cloud.
        '  float lum = dot(t, vec3(0.2126, 0.7152, 0.0722));',
        '  float cover = smoothstep(0.10, 0.55, lum);',
        '  float l = max(0.0, dot(normalize(vN), normalize(uSunDir)));',
        '  float a = cover * uOpacity * (0.02 + 0.98 * l);',
        '  if (a < 0.015) discard;',
        // cloud tops are bright white where lit and nearly black at night — they are not emissive
        '  vec3 col = vec3(1.0, 0.99, 0.97) * (0.04 + 1.05 * l);',
        '  gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0/2.2)), a);',
        '}'
      ].join('\n')
    });
    var shell = new T.Mesh(new T.SphereGeometry(rAU * (1 + frac), 64, 44), mat);
    shell.name = 'clouds-' + key;
    shell.userData.cloud = c;
    return shell;
  }

  // ── THE PRIME MERIDIAN, DRAWN ───────────────────────────────────────────────────────────────
  // Master asked why some planets look stationary. They are not — Venus takes 243 days and Mercury 58.6, so
  // at any watchable rate they barely creep — and Uranus and Neptune have almost featureless maps, so even a
  // fast spin is invisible. Rather than speed anything up, each planet now carries a thin meridian line at
  // its own zero longitude. It rotates with the body, so the spin is legible on a blank ball and you can
  // see that Venus really is crawling rather than frozen.
  function primeMeridian(rAU, colour) {
    var pts = [];
    for (var i = 0; i <= 48; i++) {
      var t = (i / 48) * Math.PI - Math.PI / 2;
      pts.push(new T.Vector3(Math.cos(t) * rAU * 1.004, Math.sin(t) * rAU * 1.004, 0));
    }
    var line = new T.Line(new T.BufferGeometry().setFromPoints(pts),
      new T.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.55 }));
    line.name = 'prime-meridian';
    return line;
  }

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
  // AND AN HONEST EXAGGERATION. Master asked why Earth has no atmosphere: it did, at true thickness — five
  // scale heights is 42 km on a 6,371 km ball, 0.7% of the radius, which at any sane zoom is a hairline you
  // cannot see. Rather than quietly widen it, the exaggeration is a NAMED factor, reported by
  // atmosphere() and settable to 1 for the true hairline. 6× makes Earth's limb a visible band while
  // keeping every planet's air in the correct PROPORTION to its own radius.
  var ATMOS_EXAGGERATION = 2.5;

  function atmosphereShell(key, rAU) {
    // ── BRUNETON FIRST, where the published parameters exist ──────────────────────────────────
    // Master pointed at ETEngine and asked for its atmospheric scattering. field-atmosphere.js is that model
    // — coefficients DERIVED from the λ⁻⁴ and Ångström laws, a layered ozone profile, and Bruneton's 256×64
    // transmittance table — so Earth and Mars now use it instead of the shell I hand-tuned three times.
    // The remaining planets keep the proxy until their coefficients can be derived rather than invented;
    // that boundary is where the honest line falls, and atmosphere() reports which one a body is using.
    if (root.__fieldAtmosphere) {
      var m = root.__fieldAtmosphere.materialFor(key);
      if (m) {
        var pp = root.__fieldAtmosphere.parameters(key);
        var frac = (pp.topRadiusM - pp.bottomRadiusM) / pp.bottomRadiusM;
        var shellB = new T.Mesh(new T.SphereGeometry(rAU * (1 + frac * ATMOS_EXAGGERATION), 96, 64), m);
        shellB.name = 'atmosphere-' + key;
        shellB.userData.atmos = { model: 'bruneton', scaleHeightKm: 8.5, visibleFraction: frac };
        return shellB;
      }
    }
    var a = ATMOS[key]; if (!a) return null;
    var b = C.BODIES[key];
    // thickness as a FRACTION of the radius, from the real numbers
    var frac = (a.scaleHeightKm * VISIBLE_SCALE_HEIGHTS * ATMOS_EXAGGERATION) / b.radiusKm;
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
        // AIR HAS NO SURFACE. The shell is a proxy for a density profile, so its brightness must FALL TO
        // ZERO at its own outer edge — otherwise the proxy's silhouette becomes the brightest thing on
        // screen and Earth wears a hard blue hoop. Measured on the render: that is exactly what happened.
        // rim^3 peaks at the silhouette; multiplying by mu^0.35 pulls the peak inward, off the edge, and
        // the smoothstep takes the last of it to nothing.
        '  float rim = pow(1.0 - mu, 3.0) * pow(max(mu, 0.001), 0.35);',
        '  float path = 1.0 / max(0.22, mu);',
        // only the LIT side scatters: an atmosphere is not a light source
        '  float lit = max(0.0, dot(N, normalize(uSunDir)));',
        '  float a = rim * path * uDensity * 1.35 * (0.06 + 0.94 * lit);',
        '  a = clamp(a, 0.0, 0.85) * smoothstep(0.0, 0.18, mu);',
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
    // a Line's raycast threshold is also one world unit — one AU — so orbit lines answered every probe at
    // distance 0, exactly as the asteroid belt did. They are scenery, not targets.
    line.raycast = function () {};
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
    pivot.add(primeMeridian(rAU, 0xffffff));      // rotates with the body, so the spin is always visible
    if (key === 'saturn') pivot.add(saturnRings(rAU));
    // The atmosphere is NOT a child of the pivot: air does not rotate with the prime meridian at this
    // scale, and hanging it off the spinning frame would drag the limb glow around with the surface.
    var atmo = atmosphereShell(key, rAU);
    if (atmo) holder.add(atmo);
    var clouds = cloudShell(key, rAU);
    if (clouds) {
      holder.add(clouds);
      new T.TextureLoader().load(CLOUDS[key].map, function (tx) {
        tx.wrapS = T.RepeatWrapping; tx.wrapT = T.ClampToEdgeWrapping;
        tx.minFilter = T.LinearFilter; tx.magFilter = T.LinearFilter; tx.generateMipmaps = false;
        clouds.material.uniforms.uMap.value = tx; clouds.material.uniforms.uHasMap.value = 1;
      }, undefined, function () {});
    }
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
      furniture: furn, label: lab, rAU: rAU, tiltDeg: tilt, atmo: atmo, clouds: clouds };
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
      if (o.clouds) {
        var cu = o.clouds.material.uniforms;
        cu.uSunDir.value.set(-p.x / l, -p.y / l, -p.z / l);
        // clouds drift relative to the ground: Earth's weather systems in ~30 days, Venus's deck in 4.2,
        // which is the observed super-rotation
        var days = (when.getTime() - 946728000000) / 86400000;
        cu.uSpin.value = (days / o.clouds.userData.cloud.superRotationDays) % 1;
      }
      // ORIENTATION: the published pole and prime meridian, together — evaluated on the SPIN clock so the
      // rotation is watchable while the position above stays on the true one
      var M = C.orientationSystem(key, new Date(spinTimeMs()));
      var col = function (i) { return new T.Vector3(M[0][i], M[1][i], M[2][i]); };
      var xb = col(0), yb = col(2);                       // body x = prime meridian, body z = north pole
      var zb = new T.Vector3().crossVectors(xb, yb);
      o.pivot.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(xb, yb, zb));
      o.label.position.set(0, o.rAU * 2.4, 0);
      // LABEL SIZE FOLLOWS THE SCREEN'S ASPECT. A sprite has a fixed world width, so what fraction of the
      // view it covers depends on the camera's HORIZONTAL fov — 68.8° on a desktop, 41.0° on a portrait
      // phone. Master's phone showed "Earth" spanning the whole width with the tilt line cut off at both
      // edges. Referenced to the desktop framing, so a desktop is unchanged.
      var lk = (GC && GC.labelScaleForCamera && root.__dfCam)
        ? GC.labelScaleForCamera(root.__dfCam.fov, root.innerWidth, root.innerHeight) : 1;
      o.label.scale.set(o.rAU * 5.5 * lk, o.rAU * 1.4 * lk, 1);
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
      if (root.__dfRung === 'system' || root.__dfRung === undefined) root.__dfRungNote = '8 planets · ×' + magnify + ' size (positions true) · '
        // BALI TIME (UTC+8, Asia/Makassar) is the clock master keeps, so it leads. The rotation is derived
        // from this same instant, which is the whole point: at 15° per hour the face of the Earth on screen
        // is the face really turned sunward right now.
        + new Date(d.getTime() + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ') + ' BALI'
        + ' · ' + (Math.abs(hoursPerSecond - 1 / 3600) < 1e-9 ? 'REAL TIME' : hoursPerSecond + ' h/s')
        + (spinSlowdown > 1 ? ' · spin ÷' + spinSlowdown : ' · rotation follows the clock');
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
      setSpinSlowdown: function (n) {
        spinSlowdown = Math.max(1, Math.min(500, +n || 1));
        place();
        return spinSlowdown;
      },
      spinSlowdown: function () { return spinSlowdown; },
      // one full turn on screen, in real seconds — the number a viewer actually experiences
      screenTurnSecondsFor: function (k) {
        var h = C.rotationPeriodHours(k);
        return hoursPerSecond > 0 ? +(h / (hoursPerSecond / spinSlowdown)).toFixed(2) : Infinity;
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
        var usingBruneton = !!(root.__fieldAtmosphere && root.__fieldAtmosphere.parameters(k));
        return { body: C.BODIES[k].name, model: usingBruneton ? 'Bruneton (single scattering + ozone)' : 'proxy shell',
          scaleHeightKm: a.scaleHeightKm,
          trueBandKm: +(a.scaleHeightKm * VISIBLE_SCALE_HEIGHTS).toFixed(1),
          drawnExaggeration: ATMOS_EXAGGERATION,
          fractionOfRadius: +((a.scaleHeightKm * VISIBLE_SCALE_HEIGHTS * ATMOS_EXAGGERATION) / C.BODIES[k].radiusKm).toFixed(5),
          hasClouds: !!CLOUDS[k], colour: a.colour };
      },
      placedTime: function () { return new Date(placedMs); },     // the instant currently on screen
      hoursPerSecond: function () { return hoursPerSecond; },
      setAxes: function (v) { showAxes = !!v; place(); return showAxes; },
      setAtmosphereExaggeration: function (x) { ATMOS_EXAGGERATION = Math.max(1, Math.min(30, +x || 1)); return ATMOS_EXAGGERATION; },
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
