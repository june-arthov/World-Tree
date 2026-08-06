/* ══════════════════════════════════════════════════════════════
   field-galaxy.js — ★ THE MILKY WAY.

   Master: "recreate the galaxy." So it is built from the measured structure
   rather than from a pretty spiral: the constants live in field-galaxy-core.js
   with their sources, and the shape follows them.

   WHAT IS REAL HERE
   • FOUR major arms — Norma-Outer, Scutum-Centaurus, Sagittarius-Carina,
     Perseus — plus the Orion Spur we actually live on, each a LOGARITHMIC
     spiral (r = r₀·e^(θ tan i)), which is the curve real arms follow, at a
     13° pitch angle (Vallée 2015).
   • The stellar disc thins with radius exponentially, and thins with HEIGHT
     on two scales: a thin disc at 300 pc and a thick disc at 900 pc. That is
     why the galaxy has a bright sharp midplane and a dim puffy halo above it.
   • The bar is 4.5 kpc long and lies 25° to our line to the centre.
   • Colour follows the stellar population, not taste: the arms are where
     young hot blue stars are (they die before they can drift out of them),
     the bulge is old and red, and the field between is dominated by cool
     dwarfs — so blue is CLUSTERED and red is everywhere.
   • Sgr A* sits at the origin, and the Sun sits 8.178 kpc out and 20.8 pc
     above the plane (GRAVITY 2019, Bennett & Bovy 2019). At 1 unit = 100 ly
     that is 267 units from the centre.

   WHAT IS NOT REAL, said plainly: the individual stars are SAMPLED from that
   structure, not catalogued. There are ~1e11 stars in the Milky Way and this
   draws 90,000 of them; their statistics are measured, their identities are
   invented. Real catalogued stars are the next rung, not this one.

   Exposes window.__fieldGalaxy. Node self-test: `node public/dreamfield2/field-galaxy.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // A seeded generator, so the galaxy is the SAME galaxy every load and a test can assert on it.
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  // ── SAMPLING AN EXPONENTIAL DISC ────────────────────────────────────────────────────────────
  // A disc's SURFACE density falls as e^(−r/h), but the number of stars in a ring also grows with the
  // ring's circumference, so the radial distribution is r·e^(−r/h) — a Gamma(2, h), not an exponential.
  // My first version inverted the plain exponential and its own test caught it: 86% of the galaxy landed
  // within two scale lengths where the correct figure is 59%, which would have bunched every arm into
  // the core and emptied the outer disc. Gamma(2, h) is exactly the sum of two exponentials, so it needs
  // two uniform draws and no numerical inversion.
  function sampleDiscRadius(u1, u2, scalePc, maxPc) {
    var a = Math.max(1e-12, u1), b = Math.max(1e-12, u2);
    return Math.min(maxPc, -scalePc * (Math.log(a) + Math.log(b)));
  }
  // Two-component vertical structure: mostly thin disc, a minority in the thick disc. Laplace
  // (double-exponential) in |z|, which is what star counts show.
  function sampleHeightPc(u1, u2, thinPc, thickPc, thickFraction) {
    var h = (u1 < thickFraction) ? thickPc : thinPc;
    var sign = u2 < 0.5 ? -1 : 1;
    var v = Math.abs(2 * u2 - 1);
    return sign * (-h * Math.log(Math.max(1e-6, 1 - v)));
  }
  // Angle along a logarithmic spiral that passes through radius r: θ = ln(r/r₀)/tan i.
  function armThetaForRadius(rPc, rRefPc, pitchDeg) {
    return Math.log(rPc / rRefPc) / Math.tan(pitchDeg * Math.PI / 180);
  }
  // How strongly a point at (r, θ) belongs to an arm: 1 on the ridge line, falling with angular
  // distance. Arms are broad — a few hundred parsecs — so this is deliberately soft.
  function armWeight(thetaDeg, armPhi0Deg, armCount, widthDeg) {
    var spacing = 360 / armCount;
    var d = ((thetaDeg - armPhi0Deg) % spacing + spacing) % spacing;
    if (d > spacing / 2) d -= spacing;
    return Math.exp(-(d * d) / (2 * widthDeg * widthDeg));
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {   // ── node self-test ──
    var C = require('./field-galaxy-core.js');
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var r1 = rng(42), r2 = rng(42);
    A(r1() === r2() && r1() === r2(), 'the same seed gives the same galaxy every time');
    A(rng(1)() !== rng(2)(), 'different seeds differ');
    // the exponential disc must put most stars inside a couple of scale lengths
    // The exponential-disc law predicts P(r < 2h) = 1 − (1 + 2)e⁻² = 0.594. That is the number to hit —
    // and hitting it is what proves the sampler follows the density rather than looking plausible.
    var gen = rng(7), inside = 0, N = 40000;
    for (var i = 0; i < N; i++) if (sampleDiscRadius(gen(), gen(), 2600, 1e9) < 5200) inside++;
    A(Math.abs(inside / N - 0.594) < 0.012, 'P(r < 2h) = 0.594, the exponential-disc law (got ' + (inside / N).toFixed(3) + ')');
    var gen2 = rng(8), in1h = 0;
    for (var i2 = 0; i2 < N; i2++) if (sampleDiscRadius(gen2(), gen2(), 2600, 1e9) < 2600) in1h++;
    A(Math.abs(in1h / N - 0.264) < 0.012, 'P(r < h) = 1 − 2e⁻¹ = 0.264 (got ' + (in1h / N).toFixed(3) + ')');
    A(sampleDiscRadius(1, 1, 2600, 15000) === 0, 'u=1,1 samples the centre');
    A(sampleDiscRadius(1e-13, 1e-13, 2600, 15000) === 15000, 'the outer edge clamps');
    // and the mean radius of a Gamma(2,h) is 2h — a second, independent check on the same law
    var gen3 = rng(9), sum = 0;
    for (var i3 = 0; i3 < N; i3++) sum += sampleDiscRadius(gen3(), gen3(), 2600, 1e9);
    A(Math.abs(sum / N - 5200) < 120, 'the mean radius is 2h = 5200 pc (got ' + Math.round(sum / N) + ')');
    // heights: the thin disc must dominate, and the distribution must straddle the plane
    var g2 = rng(11), above = 0, thin = 0, M = 20000;
    for (var j = 0; j < M; j++) {
      var z = sampleHeightPc(g2(), g2(), 300, 900, 0.15);
      if (z > 0) above++;
      if (Math.abs(z) < 300) thin++;
    }
    A(Math.abs(above / M - 0.5) < 0.03, 'stars sit equally above and below the plane');
    A(thin / M > 0.55, 'most stars are within one thin-disc scale height');
    // the spiral geometry must match the core's own arm function
    var arm = C.ARMS[0];
    var th = armThetaForRadius(9200, arm.rRefPc, C.GALAXY.pitchDeg);
    A(Math.abs(C.armRadiusPc(arm, th * 180 / Math.PI, C.GALAXY.pitchDeg) - 9200) < 1,
      'the spiral inverts exactly: radius → angle → radius');
    A(armThetaForRadius(arm.rRefPc, arm.rRefPc, 13) === 0, 'at the reference radius the angle is zero');
    A(armThetaForRadius(9200, 4600, 8) > armThetaForRadius(9200, 4600, 20),
      'a tighter pitch angle wraps the arm further');
    // arm membership
    A(Math.abs(armWeight(108, 108, 4, 18) - 1) < 1e-12, 'on the ridge line the weight is 1');
    A(armWeight(108 + 45, 108, 4, 18) < 0.2, 'halfway between arms the weight is small');
    A(armWeight(108 + 90, 108, 4, 18) > 0.99, 'four arms repeat every 90°');
    console.log(ok ? '🟢 field-galaxy core PASS' : '🔴 field-galaxy core FAIL');
    if (typeof module !== 'undefined') module.exports = { rng: rng, sampleDiscRadius: sampleDiscRadius,
      sampleHeightPc: sampleHeightPc, armThetaForRadius: armThetaForRadius, armWeight: armWeight };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, C = null, built = false, tries = 0;
  var group = null, disc = null, bulge = null;
  var STARS = 90000, BULGE_STARS = 26000;
  var DISC_SCALE_PC = 2600;          // exponential scale length of the stellar disc
  var DISC_MAX_PC = 16000;           // out to ~52,000 ly, the conventional stellar edge
  var ARM_WIDTH_DEG = 16;
  var status = { stars: 0, sunUnits: 0, discRadiusUnits: 0 };

  // parsecs → galaxy-frame units (1 unit = 100 ly)
  function pcToU(pc) { return pc * C.PC_LY / 100; }

  function buildDisc() {
    var gen = rng(20260730);                       // the date of the rebuild: one fixed galaxy
    var pos = new Float32Array(STARS * 3), col = new Float32Array(STARS * 3), siz = new Float32Array(STARS);
    var spin = new Float32Array(STARS * 3);
    var pitch = C.GALAXY.pitchDeg, arms = C.ARMS.filter(function (a) { return !a.spur; });
    var n = 0;
    while (n < STARS) {
      var rPc = sampleDiscRadius(gen(), gen(), DISC_SCALE_PC, DISC_MAX_PC);
      if (rPc < 600) continue;                     // the bulge owns the centre
      // Which arm could a star at this radius belong to? Each arm reaches this radius at its own angle.
      var arm = arms[(gen() * arms.length) | 0];
      var thetaRidge = armThetaForRadius(rPc, arm.rRefPc, pitch) * 180 / Math.PI + arm.phi0Deg;
      // Arms are density waves, not walls: two thirds of stars sit near a ridge, the rest anywhere.
      var inArm = gen() < 0.66;
      var theta = inArm ? thetaRidge + (gen() - 0.5) * ARM_WIDTH_DEG * 2.2 : gen() * 360;
      var w = armWeight(theta, thetaRidge, 1, ARM_WIDTH_DEG);
      var zPc = sampleHeightPc(gen(), gen(), C.GALAXY.thinDiscScaleHeightPc, C.GALAXY.thickDiscScaleHeightPc, 0.15);
      var th = theta * Math.PI / 180;
      var u = pcToU(rPc), i3 = n * 3;
      pos[i3] = u * Math.cos(th); pos[i3 + 1] = pcToU(zPc); pos[i3 + 2] = u * Math.sin(th);
      spin[i3] = u; spin[i3 + 1] = th; spin[i3 + 2] = pcToU(zPc);   // radius, angle, height

      // COLOUR BY POPULATION. Hot blue stars are short-lived, so they are still in the arm that made
      // them; everywhere else the light is dominated by cool dwarfs and old giants. So temperature is
      // drawn from a distribution whose blue tail is gated on arm membership.
      var young = inArm && gen() < 0.30 * w;
      var tempK = young ? 9000 + gen() * 15000            // O/B/A, only near a ridge
                        : 3000 + Math.pow(gen(), 1.7) * 3800;   // K/M/G, everywhere
      var c = C.blackbodyRGB(tempK);
      var lum = young ? 1.0 : 0.45 + 0.4 * gen();
      col[i3] = c.r * lum; col[i3 + 1] = c.g * lum; col[i3 + 2] = c.b * lum;
      siz[n] = young ? 2.6 + gen() * 2.2 : 1.0 + gen() * 1.3;
      n++;
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new T.BufferAttribute(siz, 1));
    geo.setAttribute('aSpin', new T.BufferAttribute(spin, 3));
    return geo;
  }

  function buildBulge() {
    var gen = rng(778899);
    var pos = new Float32Array(BULGE_STARS * 3), col = new Float32Array(BULGE_STARS * 3), siz = new Float32Array(BULGE_STARS);
    var barAng = C.GALAXY.barAngleDeg * Math.PI / 180;
    for (var i = 0; i < BULGE_STARS; i++) {
      // a boxy/peanut bulge stretched along the bar: sample a triaxial gaussian, then rotate it
      var g1 = (gen() + gen() + gen() + gen() - 2) * 0.75;
      var g2 = (gen() + gen() + gen() + gen() - 2) * 0.75;
      var g3 = (gen() + gen() + gen() + gen() - 2) * 0.75;
      var xPc = g1 * C.GALAXY.barLengthPc * 0.42;
      var yPc = g2 * C.GALAXY.barLengthPc * 0.16;
      var zPc = g3 * C.GALAXY.bulgeRadiusPc * 0.30;
      var xr = xPc * Math.cos(barAng) - yPc * Math.sin(barAng);
      var yr = xPc * Math.sin(barAng) + yPc * Math.cos(barAng);
      var i3 = i * 3;
      pos[i3] = pcToU(xr); pos[i3 + 1] = pcToU(zPc); pos[i3 + 2] = pcToU(yr);
      // the bulge is OLD: no blue stars survive there
      var c = C.blackbodyRGB(3400 + Math.pow(gen(), 2) * 2200);
      var lum = 0.5 + 0.5 * gen();
      col[i3] = c.r * lum; col[i3 + 1] = c.g * lum; col[i3 + 2] = c.b * lum;
      siz[i] = 1.0 + gen() * 1.6;
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new T.BufferAttribute(siz, 1));
    geo.setAttribute('aSpin', new T.BufferAttribute(new Float32Array(BULGE_STARS * 3), 3));
    return geo;
  }

  function starMaterial(scale, spinning) {
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
      uniforms: { uScale: { value: scale }, uMyr: { value: 0 }, uSpin: { value: spinning ? 1 : 0 } },
      vertexShader: [
        'attribute float aSize; uniform float uScale; uniform float uMyr; uniform float uSpin;',
        '#ifdef USE_SPIN',
        '#endif',
        'attribute vec3 aSpin; varying vec3 vC;',
        'void main(){ vC = color;',
        // ── THE GALAXY TURNS, AND IT SHEARS ────────────────────────────────────────────────────
        // A real galaxy does NOT rotate as a solid body. Its rotation curve is FLAT — about 229 km/s at
        // every radius — so angular speed is v/r and the inner disc laps the outer, winding the arms up.
        // That differential shear is why spiral arms are density waves rather than fixed structures, and
        // rotating the whole group rigidly would have thrown that away. One galactic year is 225 Myr at
        // the Sun's radius, so the clock is in millions of years.
        '  vec3 P = position;',
        '  if (uSpin > 0.5) {',
        '    float r = aSpin.x;',                                  // radius in 100-ly units
        '    float rLy = max(1.0, r) * 100.0;',
        // v = 229 km/s → radians per Myr: (229 km/s * 3.156e13 s/Myr) / (rLy * 9.461e12 km/ly)
        '    float omega = (229.0 * 3.156e13) / (rLy * 9.461e12);',
        '    float ang = aSpin.y + omega * uMyr;',
        '    P = vec3(r * cos(ang), aSpin.z, r * sin(ang));',
        '  }',
        '  vec4 mv = modelViewMatrix * vec4(P, 1.0);',
        // real perspective on point size: a star cluster far away must actually look smaller
        '  gl_PointSize = clamp(aSize * uScale / max(0.001, -mv.z), 0.7, 7.0);',
        '  gl_Position = projectionMatrix * mv; }'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vC;',
        'void main(){',
        '  vec2 d = gl_PointCoord - 0.5;',
        '  float r2 = dot(d, d);',
        '  if (r2 > 0.25) discard;',
        // a soft core rather than a square: stars are point sources smeared by the optics
        '  float a = exp(-r2 * 11.0);',
        '  gl_FragColor = vec4(vC * a, a);',
        '}'
      ].join('\n')
    });
  }

  function boot() {
    if (built) return;
    T = root.THREE; C = root.FieldGalaxyCore;
    var frames = root.__dfFrames;
    if (!T || !C || !frames) { if (tries++ < 240) setTimeout(boot, 120); return; }
    built = true;

    group = new T.Group(); group.name = 'milky-way';

    disc = new T.Points(buildDisc(), starMaterial(220, true));
    disc.name = 'galaxy-disc'; disc.frustumCulled = false;
    group.add(disc);

    bulge = new T.Points(buildBulge(), starMaterial(200, false));
    bulge.name = 'galaxy-bulge'; bulge.frustumCulled = false;
    group.add(bulge);

    // Sgr A* — the 4.297e6 M☉ black hole at the origin. Drawn as what you would actually see: not the
    // hole, but the light of the crowd around it.
    var core = new T.Mesh(new T.SphereGeometry(pcToU(120), 32, 24),
      new T.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false }));
    core.name = 'sgr-a-star';
    group.add(core);

    // THE SUN'S PLACE. 8.178 kpc out, 20.8 pc above the plane — a marker, because at this scale the
    // Sun is 7e-11 units across and could not be drawn honestly at all.
    var s = C.sunGalactocentricPc();
    var sunMark = new T.Mesh(new T.SphereGeometry(pcToU(60), 16, 12),
      new T.MeshBasicMaterial({ color: 0xffe9c4 }));
    sunMark.position.set(pcToU(s.x), pcToU(s.z), pcToU(s.y));
    sunMark.name = 'sun-marker';
    group.add(sunMark);
    var ring = new T.Mesh(new T.RingGeometry(pcToU(180), pcToU(230), 48),
      new T.MeshBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false }));
    ring.position.copy(sunMark.position); ring.rotation.x = -Math.PI / 2;
    ring.name = 'sun-marker-ring';
    group.add(ring);

    frames.galaxy.add(group);

    status.stars = STARS + BULGE_STARS;
    status.sunUnits = +Math.hypot(pcToU(s.x), pcToU(s.y)).toFixed(2);
    status.discRadiusUnits = +pcToU(DISC_MAX_PC).toFixed(1);

    // THE CLOCK. A galactic year is 225 Myr, so the rate is stated in millions of years per second and
    // the readout says it. At 2 Myr/s the Sun takes just under two minutes to go once around, and the arms
    // visibly wind because the shear is real.
    // ANCHORED to the wall clock, not accumulated from frame deltas. Accumulating dt dilates time whenever
    // the frame rate drops — the page caps dt at 0.05 s — and it caught me twice: the galaxy advanced 0.9 Myr
    // where 8 were due, exactly as the planets once turned a third of their due angle. Anchoring is exact at
    // any frame rate, which matters most here because this rung draws 116,000 stars.
    var myrPerSecond = 2.0, anchorMyr = 0, anchorMs = Date.now();
    function elapsedMyr() { return anchorMyr + (Date.now() - anchorMs) / 1000 * myrPerSecond; }
    var prevTick = root.__dfTick;
    root.__dfTick = function (dt, nowMs) {
      if (prevTick) prevTick(dt, nowMs);
      if (!group.visible) return;
      var myr = elapsedMyr();
      disc.material.uniforms.uMyr.value = myr;
      // only the ACTIVE rung gets to write the readout, or whichever module ticks last wins the line
      if (root.__dfRung === 'galaxy') {
        root.__dfRungNote = C.GALAXY.name + ' · ' + myrPerSecond.toFixed(1) + ' Myr/s · '
          + myr.toFixed(0) + ' Myr elapsed (' + (myr / 225).toFixed(2) + ' galactic years) · flat rotation '
          + 'curve at ' + C.GALAXY.vCircKmS + ' km/s, so the arms shear';
      }
    };
    root.__fieldGalaxy = {
      setMyrPerSecond: function (v) {
        anchorMyr = elapsedMyr(); anchorMs = Date.now();     // re-anchor, or the past gets rewritten
        myrPerSecond = Math.max(0, Math.min(400, +v || 0));
        return myrPerSecond;
      },
      myrPerSecond: function () { return myrPerSecond; },
      elapsedMyr: elapsedMyr,
      group: group, disc: disc, bulge: bulge,
      status: function () { return JSON.parse(JSON.stringify(status)); },
      sunPositionUnits: function () { return sunMark.position.clone(); },
      caption: function () {
        return '★ ' + C.GALAXY.name + ' · ' + C.GALAXY.type + ' · ' + C.GALAXY.armCount
          + ' arms at ' + C.GALAXY.pitchDeg + '° pitch · disc ' + C.GALAXY.discDiameterLy.toLocaleString()
          + ' ly · Sun ' + (C.GALAXY.R0Pc / 1000).toFixed(3) + ' kpc out (' + status.stars.toLocaleString()
          + ' stars SAMPLED from the measured structure, not catalogued)';
      }
    };
    console.log('[field-galaxy] ' + root.__fieldGalaxy.caption());
  }

  // Only mount in a browser. Making the self-test main-only (so node tools could require this file) left
  // the BROWSER path running under node, which threw on `document` — a module has to be safely importable
  // or the tooling cannot check it.
  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
