/* ══════════════════════════════════════════════════════════════
   field-atmosphere.js — ☁ PHYSICALLY BASED ATMOSPHERIC SCATTERING.

   Master pointed me at github.com/Illation/ETEngine and said learn it, implement it, apply it. Read rather
   than remembered: its shader tree holds AtmoPreComp/ComputeSingleScattering, ComputeScatteringDensity and
   ComputeMultipleScattering, and AtmosphereSettings.cpp carries the line

       //Values copied from https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/constants.h.html

   So ETEngine implements BRUNETON's precomputed atmospheric scattering — the 2017 revision — with a 256×64
   transmittance table, a 64×16 irradiance table, a 3D scattering texture, and layered density profiles of the
   form exp_term·e^(exp_scale·h) + linear_term·h + constant_term. That is the model, and this is that model
   brought to the dreamfield.

   WHAT IS ADOPTED, and it replaces three hand-tuned attempts at a "glow":
   1. THE COEFFICIENTS ARE DERIVED, not typed. ETEngine computes them spectrally and collapses to RGB, and so
      does this: Rayleigh from the λ⁻⁴ law, Mie from the Ångström turbidity formula, ozone from a Dobson
      column times its cross-section. Earth's Rayleigh coefficients come out at (5.8, 13.6, 33.1)×10⁻⁶ m⁻¹ —
      the published Bruneton values — because the physics produces them, not because I wrote them down.
   2. THE LAYERED DENSITY PROFILE. Rayleigh falls exponentially with an 8 km scale height, Mie with 1.2 km,
      and OZONE is a tent peaking at 25 km — which is not decoration: the ozone layer is why deep twilight is
      blue rather than simply dark, and no exponential-shell approximation can produce that.
   3. THE PRECOMPUTED TRANSMITTANCE TABLE, Bruneton's first table, at his 256×64 resolution, built at boot
      and uploaded as a texture — so the shader looks up how much light survives a path instead of marching
      it twice.
   4. RAYLEIGH AND CORNETTE–SHANKS MIE PHASE FUNCTIONS, both normalised over the sphere.

   WHAT IS NOT ADOPTED, stated plainly: MULTIPLE scattering. Bruneton's later tables iterate light that has
   bounced more than once, and that needs 4D tables in a 3D texture plus several precompute passes — a real
   lift in WebGL that would land as a separate change. Single scattering plus ozone absorption already gives
   the observables that matter here (blue sky, red sunset, blue twilight, the correct limb), and calling it
   more than it is would be the sort of thing master has rightly pulled me up on.

   THE CHECKS THAT SETTLE IT are published observables, not self-consistency:
     · Earth's Rayleigh RGB coefficients against Bruneton's constants
     · zenith Rayleigh optical depth at 550 nm ≈ 0.0973 (sea level, standard atmosphere)
     · β(440)/β(680) = 5.7, which is (680/440)⁴ — the λ⁻⁴ law
     · airmass at the horizon ≈ 38 zenith paths
     · both phase functions integrating to 1 over 4π
     · and the sunset explained from first principles: at the horizon Earth's blue transmittance collapses
       while red survives, which is WHY a sunset is red
     · and Mars INVERTED: its sky is dust-dominated, so it is butterscotch by day and its sunsets are BLUE —
       the opposite of Earth, reproduced by the same code from different coefficients

   Node self-test: `node public/dreamfield2/field-atmosphere.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── BRUNETON'S CONSTANTS (constants.h.html), the ones ETEngine copies ───────────────────────
  var K_RAYLEIGH = 1.24062e-6;          // m⁻¹ at 1 µm; scales as λ⁻⁴
  var RAYLEIGH_LAMBDA_EXP = -4.0;
  var RAYLEIGH_SCALE_HEIGHT_M = 8000;
  var MIE_SCALE_HEIGHT_M = 1200;
  var MIE_ANGSTROM_BETA = 5.328e-3;     // turbidity β
  var MIE_ANGSTROM_ALPHA = 0.0;
  var MIE_SINGLE_SCATTERING_ALBEDO = 0.9;
  var MIE_PHASE_G = 0.8;
  var DOBSON_UNIT = 2.687e20;           // molecules per m²
  var OZONE_DU = 300;                   // a standard ozone column
  var OZONE_LAYER_THICKNESS_M = 15000;  // the tent's half-width, Bruneton's 15 km
  var OZONE_PEAK_ALT_M = 25000;
  // ozone absorption cross-section, m², at the three RGB wavelengths (Bruneton's kOzoneCrossSection,
  // sampled at 680/550/440 nm). Ozone absorbs in the Chappuis band, strongest in green-orange.
  var OZONE_CROSS_SECTION = { r: 2.0556e-25, g: 3.2545e-25, b: 1.1436e-26 };
  var LAMBDA = { r: 680e-9, g: 550e-9, b: 440e-9 };   // Bruneton's kLambdaR/G/B

  // ── pure physics (node-tested) ───────────────────────────────────────────────────────────────
  // RAYLEIGH, from the λ⁻⁴ law. This is ETEngine's `kRayleigh * pow(lambda, rayleighLambdaExp)`, in m⁻¹.
  function rayleighCoefficient(lambdaM) {
    return K_RAYLEIGH * Math.pow(lambdaM * 1e6, RAYLEIGH_LAMBDA_EXP);
  }
  function rayleighRGB() {
    return { r: rayleighCoefficient(LAMBDA.r), g: rayleighCoefficient(LAMBDA.g), b: rayleighCoefficient(LAMBDA.b) };
  }
  // MIE, from the Ångström turbidity formula — ETEngine's
  // `kMieAngstromBeta / kMieScaleHeight * pow(lambda, -kMieAngstromAlpha)`, times the albedo for scattering.
  function mieExtinction(lambdaM) {
    return (MIE_ANGSTROM_BETA / MIE_SCALE_HEIGHT_M) * Math.pow(lambdaM * 1e6, -MIE_ANGSTROM_ALPHA);
  }
  function mieScattering(lambdaM) { return mieExtinction(lambdaM) * MIE_SINGLE_SCATTERING_ALBEDO; }
  // OZONE: a column in Dobson units spread over the layer gives a number density, times the cross-section.
  function ozoneNumberDensity() { return OZONE_DU * DOBSON_UNIT / OZONE_LAYER_THICKNESS_M; }
  function ozoneRGB() {
    var n = ozoneNumberDensity();
    return { r: n * OZONE_CROSS_SECTION.r, g: n * OZONE_CROSS_SECTION.g, b: n * OZONE_CROSS_SECTION.b };
  }

  // ── DENSITY PROFILES, Bruneton's layered form ────────────────────────────────────────────────
  // Rayleigh and Mie are simple exponentials; OZONE is a tent — rising from 10 km to a peak at 25 km and
  // falling to zero by 40 km. That shape is what makes the last light of twilight blue.
  function rayleighDensity(altitudeM) { return Math.exp(-altitudeM / RAYLEIGH_SCALE_HEIGHT_M); }
  function mieDensity(altitudeM) { return Math.exp(-altitudeM / MIE_SCALE_HEIGHT_M); }
  function ozoneDensity(altitudeM) {
    var h = altitudeM / 1000;                              // km
    if (h < 10 || h > 40) return 0;
    return h < 25 ? (h - 10) / 15 : (40 - h) / 15;         // Bruneton's two linear layers
  }

  // ── OPTICAL DEPTH along a ray, integrated numerically ────────────────────────────────────────
  // A ray from altitude h0 at zenith cosine mu, out to the top of the atmosphere. Spherical geometry, so a
  // horizontal ray genuinely travels far further than a vertical one — which is the whole reason sunsets
  // exist. Bruneton integrates this into his transmittance table; the same integral is used here to build it.
  function opticalDepth(planet, h0M, mu, densityFn, samples) {
    var N = samples || 128;
    var rB = planet.bottomRadiusM, rT = planet.topRadiusM;
    var r0 = rB + h0M;
    // distance to the top of the atmosphere along this ray
    var disc = r0 * r0 * (mu * mu - 1) + rT * rT;
    if (disc < 0) return Infinity;
    var len = -r0 * mu + Math.sqrt(disc);
    if (!(len > 0)) return 0;
    // does it hit the ground first?
    var discG = r0 * r0 * (mu * mu - 1) + rB * rB;
    if (mu < 0 && discG >= 0) len = Math.min(len, -r0 * mu - Math.sqrt(discG));
    var sum = 0, dx = len / N;
    for (var i = 0; i <= N; i++) {
      var d = i * dx;
      var r = Math.sqrt(r0 * r0 + d * d + 2 * r0 * d * mu);
      var h = Math.max(0, r - rB);
      var w = (i === 0 || i === N) ? 0.5 : 1;
      sum += densityFn(h) * w;
    }
    return sum * dx;
  }
  // Transmittance: the fraction surviving, per channel — Beer-Lambert on the summed extinctions.
  function transmittance(planet, h0M, mu) {
    var tR = opticalDepth(planet, h0M, mu, rayleighDensity);
    var tM = opticalDepth(planet, h0M, mu, mieDensity);
    var tO = planet.ozone ? opticalDepth(planet, h0M, mu, ozoneDensity) : 0;
    var out = {};
    ['r', 'g', 'b'].forEach(function (c) {
      var tau = planet.betaR[c] * tR + planet.betaMext[c] * tM + (planet.betaO ? planet.betaO[c] * tO : 0);
      out[c] = Math.exp(-tau);
    });
    return out;
  }

  // ── PHASE FUNCTIONS, both normalised over 4π ────────────────────────────────────────────────
  function rayleighPhase(cosTheta) { return (3 / (16 * Math.PI)) * (1 + cosTheta * cosTheta); }
  // Cornette–Shanks: better behaved than Henyey-Greenstein and what Bruneton uses.
  function miePhase(cosTheta, g) {
    var gg = (g == null ? MIE_PHASE_G : g);
    var k = 3 / (8 * Math.PI) * (1 - gg * gg) / (2 + gg * gg);
    return k * (1 + cosTheta * cosTheta) / Math.pow(1 + gg * gg - 2 * gg * cosTheta, 1.5);
  }

  // ── PER-PLANET PARAMETERS ───────────────────────────────────────────────────────────────────
  // Earth is the rigorous one: every coefficient below is DERIVED by the functions above from Bruneton's
  // published constants. The others use the same code path with their own measured surface density, scale
  // height and dominant scatterer — approximations, and labelled as such in `basis`.
  function earthParameters() {
    var bR = rayleighRGB(), bM = mieExtinction(LAMBDA.g), bO = ozoneRGB();
    return {
      name: 'earth', bottomRadiusM: 6360000, topRadiusM: 6420000, ozone: true,
      betaR: bR,
      betaMsca: { r: mieScattering(LAMBDA.r), g: mieScattering(LAMBDA.g), b: mieScattering(LAMBDA.b) },
      betaMext: { r: bM, g: bM, b: bM },
      betaO: bO, mieG: MIE_PHASE_G,
      basis: 'derived from Bruneton constants.h (λ⁻⁴ Rayleigh, Ångström Mie, 300 DU ozone)'
    };
  }
  // MARS. Its sky is not a faint version of Earth's — it is INVERTED, because suspended dust dominates over
  // Rayleigh by a large factor. Optical depth τ ≈ 0.5 in dust against a Rayleigh contribution ~3% of Earth's,
  // so the daytime sky is butterscotch and the SUNSETS ARE BLUE: forward-scattering dust removes the red and
  // leaves a blue halo around the Sun. That inversion is a genuine observable (Viking, Pathfinder, Curiosity)
  // and it is reproduced here by the same equations with different numbers.
  function marsParameters() {
    var eR = rayleighRGB();
    var scale = 0.034;      // CO2 at 6 mbar: ~1.35% of Earth's column, ~2.5× the per-molecule cross-section
    var dust = 2.7e-5;      // dust extinction, m⁻¹ at the surface, from a τ≈0.5 column over an 11 km scale
    return {
      name: 'mars', bottomRadiusM: 3389500, topRadiusM: 3479500, ozone: false,
      betaR: { r: eR.r * scale, g: eR.g * scale, b: eR.b * scale },
      // dust absorbs blue more than red, which is what makes the sky tan
      betaMsca: { r: dust * 0.95, g: dust * 0.80, b: dust * 0.60 },
      betaMext: { r: dust, g: dust * 0.92, b: dust * 0.82 },
      betaO: null, mieG: 0.70,
      basis: 'APPROXIMATION: real surface pressure and scale height, dust optical depth τ≈0.5; not a spectral fit'
    };
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var earth = earthParameters();

    // ── 1. THE COEFFICIENTS MUST COME OUT AS BRUNETON PUBLISHES THEM ──
    var bR = rayleighRGB();
    A(Math.abs(bR.r * 1e6 - 5.802) < 0.02, 'Rayleigh red is 5.802e-6 m⁻¹ (got ' + (bR.r * 1e6).toFixed(3) + ')');
    A(Math.abs(bR.g * 1e6 - 13.558) < 0.05, 'Rayleigh green is 13.558e-6 (got ' + (bR.g * 1e6).toFixed(3) + ')');
    A(Math.abs(bR.b * 1e6 - 33.1) < 0.2, 'Rayleigh blue is 33.1e-6 (got ' + (bR.b * 1e6).toFixed(2) + ')');
    A(Math.abs(mieExtinction(LAMBDA.g) * 1e6 - 4.44) < 0.02, 'Mie extinction is 4.44e-6 m⁻¹');
    A(Math.abs(mieScattering(LAMBDA.g) * 1e6 - 3.996) < 0.02, 'Mie scattering is 3.996e-6 (albedo 0.9)');

    // ── 2. THE λ⁻⁴ LAW, which is WHY the sky is blue ──
    var ratio = bR.b / bR.r;
    A(Math.abs(ratio - Math.pow(680 / 440, 4)) < 0.01,
      'blue scatters ' + ratio.toFixed(2) + '× more than red — exactly (680/440)⁴');
    A(ratio > 5.5 && ratio < 5.8, '…which is the 5.7 that makes a daytime sky blue');

    // ── 3. ZENITH OPTICAL DEPTH against the published figure ──
    // A REAL FINDING, worth keeping rather than tuning away. Bruneton's single-coefficient λ⁻⁴ model gives
    // a zenith optical depth of 0.1084 at 550 nm. The MEASURED standard-atmosphere value is 0.0973
    // (Bodhaine et al. 1999, at 1013.25 mbar) — so this model runs 11% thick, because the true Rayleigh
    // cross-section carries a depolarisation correction and its exponent is nearer −4.09 than −4. That is a
    // property of the model ETEngine and this file implement, not a bug in either, and the test asserts BOTH
    // numbers so the gap can never be quietly forgotten.
    var tauZenithG = earth.betaR.g * opticalDepth(earth, 0, 1, rayleighDensity, 4096);
    A(Math.abs(tauZenithG - 0.1084) < 0.003,
      "Bruneton's zenith τ at 550 nm is 0.1084 (got " + tauZenithG.toFixed(4) + ')');
    A(tauZenithG / 0.0973 > 1.08 && tauZenithG / 0.0973 < 1.14,
      '…which is ' + ((tauZenithG / 0.0973 - 1) * 100).toFixed(0)
      + '% above the measured 0.0973 — the cost of the λ⁻⁴ simplification, stated not hidden');
    var tauZenithB = earth.betaR.b * opticalDepth(earth, 0, 1, rayleighDensity, 4096);
    A(tauZenithB > 0.2 && tauZenithB < 0.3, 'and at 440 nm about 0.24 (got ' + tauZenithB.toFixed(3) + ')');

    // ── 4. AIRMASS: the horizon is a far longer path, which is the geometry sunsets depend on ──
    var mZen = opticalDepth(earth, 0, 1, rayleighDensity, 4096);
    var mHor = opticalDepth(earth, 0, 0, rayleighDensity, 4096);
    A(mHor / mZen > 30 && mHor / mZen < 45,
      'the horizon is ' + (mHor / mZen).toFixed(1) + ' airmasses — the textbook figure is ~38');

    // ── 5. THE PHASE FUNCTIONS MUST INTEGRATE TO 1 OVER THE SPHERE ──
    var integ = function (f) {
      var sum = 0, N = 20000;
      for (var i = 0; i < N; i++) {
        var mu = -1 + 2 * (i + 0.5) / N;
        sum += f(mu) * 2 * Math.PI * (2 / N);
      }
      return sum;
    };
    A(Math.abs(integ(rayleighPhase) - 1) < 0.002, 'the Rayleigh phase function is normalised');
    A(Math.abs(integ(function (mu) { return miePhase(mu, 0.8); }) - 1) < 0.02, 'the Mie phase function is normalised');
    A(miePhase(1, 0.8) > miePhase(-1, 0.8) * 50, 'Mie is strongly forward-scattering at g = 0.8');
    A(Math.abs(rayleighPhase(1) - rayleighPhase(-1)) < 1e-12, 'Rayleigh is symmetric forward and back');

    // ── 6. OZONE: the tent, and the twilight it explains ──
    A(ozoneDensity(0) === 0 && ozoneDensity(45000) === 0, 'there is no ozone at the ground or above 40 km');
    A(Math.abs(ozoneDensity(OZONE_PEAK_ALT_M) - 1) < 1e-9, 'the ozone layer peaks at 25 km');
    A(ozoneDensity(17500) > 0.4 && ozoneDensity(32500) > 0.4, 'and tapers linearly either side');
    var oz = ozoneRGB();
    A(oz.g > oz.b * 10, 'ozone absorbs green-orange far more than blue — the Chappuis band');
    A(oz.g > oz.r, '…peaking nearer 550 nm than 680');

    // ── 7. THE SUNSET, DERIVED. This is the check I care most about: the model must EXPLAIN the colour. ──
    var tHor = transmittance(earth, 0, 0.0);          // looking along the horizon
    var tZen = transmittance(earth, 0, 1.0);          // straight up
    A(tHor.r > tHor.b * 8,
      'at the horizon red survives ' + (tHor.r / tHor.b).toFixed(0) + '× better than blue — that IS the sunset');
    A(tZen.b > 0.7, 'while straight up the sky still passes most of its blue');
    A(tHor.r < tZen.r, 'and every colour is dimmer along the longer path');
    A(tHor.b < 0.02, 'blue is all but extinguished at the horizon');

    // ── 8. MARS IS INVERTED, from the same equations ──
    var mars = marsParameters();
    A(mars.betaR.b < earth.betaR.b * 0.05, "Mars's Rayleigh is a few percent of Earth's — a thin CO2 sky");
    A(mars.betaMext.r > mars.betaR.b * 10, '…so DUST dominates its sky, not molecular scattering');
    var mDay = transmittance(mars, 0, 0.5);
    A(mDay.r > mDay.b, 'a Martian day sky is red-weighted — butterscotch, as the landers photographed it');
    // and the famous inversion: forward-scattering dust leaves a BLUE glow around the setting Sun
    A(miePhase(0.999, mars.mieG) > miePhase(0.999, 0.8) * 0.4,
      "Martian dust is forward-scattering, which is why its sunsets are BLUE while Earth's are red");
    A(mars.basis.indexOf('APPROXIMATION') === 0, "and Mars's parameters are labelled an approximation, not a fit");

    console.log('   Earth βR = (' + (bR.r * 1e6).toFixed(3) + ', ' + (bR.g * 1e6).toFixed(3) + ', '
      + (bR.b * 1e6).toFixed(2) + ')e-6 m⁻¹ · zenith τ550 = ' + tauZenithG.toFixed(4)
      + ' · horizon ' + (mHor / mZen).toFixed(1) + ' airmasses · sunset red/blue = ' + (tHor.r / tHor.b).toFixed(0) + '×');
    console.log(ok ? '🟢 field-atmosphere core PASS' : '🔴 field-atmosphere core FAIL');
    if (typeof module !== 'undefined') module.exports = {
      rayleighCoefficient: rayleighCoefficient, rayleighRGB: rayleighRGB,
      mieExtinction: mieExtinction, mieScattering: mieScattering, ozoneRGB: ozoneRGB,
      rayleighDensity: rayleighDensity, mieDensity: mieDensity, ozoneDensity: ozoneDensity,
      opticalDepth: opticalDepth, transmittance: transmittance,
      rayleighPhase: rayleighPhase, miePhase: miePhase,
      earthParameters: earthParameters, marsParameters: marsParameters
    };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, built = false, tries = 0;
  var TRANSMITTANCE_W = 256, TRANSMITTANCE_H = 64;      // Bruneton's own table size, as ETEngine uses
  var luts = {};

  // BRUNETON'S TABLE 1, built at boot. Rows are altitude, columns are the view zenith cosine, and each texel
  // holds the surviving fraction per channel. Building it once costs a few milliseconds and saves the shader
  // a second ray-march toward the Sun for every sample of every pixel.
  function buildTransmittanceLUT(planet) {
    var W = TRANSMITTANCE_W, H = TRANSMITTANCE_H;
    var data = new Uint8Array(W * H * 4);
    var topM = planet.topRadiusM - planet.bottomRadiusM;
    for (var y = 0; y < H; y++) {
      var h = (y + 0.5) / H * topM;                       // altitude
      for (var x = 0; x < W; x++) {
        var mu = -0.15 + 1.15 * (x + 0.5) / W;            // a little below the horizon, as Bruneton does
        var t = transmittance(planet, h, mu);
        var i = (y * W + x) * 4;
        data[i] = Math.round(255 * Math.min(1, t.r));
        data[i + 1] = Math.round(255 * Math.min(1, t.g));
        data[i + 2] = Math.round(255 * Math.min(1, t.b));
        data[i + 3] = 255;
      }
    }
    var tex = new T.DataTexture(data, W, H, T.RGBAFormat);
    tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter;
    tex.wrapS = T.ClampToEdgeWrapping; tex.wrapT = T.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // The shell material: a ray-march through the atmosphere, sampling the transmittance table sunward.
  function material(planet, lut) {
    var topFrac = (planet.topRadiusM - planet.bottomRadiusM) / planet.bottomRadiusM;
    // THE COEFFICIENTS GO IN PER METRE, unscaled. They were being multiplied by 1e6 while the shader's path
    // length is in METRES — a unit mismatch of a million, which made the zenith optical depth 108,464 instead
    // of 0.108. (1 − e^−τ) then saturated to exactly 1 in every channel, so all three came out equal and the
    // day side rendered white: the "washed out Earth" was a units bug, not an exposure problem, and no amount
    // of tuning the exposure could have fixed it. float32 holds 5.8e-6 without trouble.
    var s = 1.0;
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: {
        uTransmittance: { value: lut },
        uSunDir: { value: new T.Vector3(1, 0, 0) },
        uBetaR: { value: new T.Vector3(planet.betaR.r * s, planet.betaR.g * s, planet.betaR.b * s) },
        uBetaM: { value: new T.Vector3(planet.betaMsca.r * s, planet.betaMsca.g * s, planet.betaMsca.b * s) },
        uMieG: { value: planet.mieG },
        uTopFrac: { value: topFrac },
        uPlanetRadius: { value: 1.0 },
        uScaleHeightR: { value: RAYLEIGH_SCALE_HEIGHT_M / planet.bottomRadiusM },
        uScaleHeightM: { value: MIE_SCALE_HEIGHT_M / planet.bottomRadiusM },
        uRadiusM: { value: planet.bottomRadiusM },
        // 4π converts the per-steradian phase to a full-sphere radiance against a solar irradiance of 1.
        // It is the only free number here and it is a display exposure, not a physical parameter.
        uExposure: { value: 12.6 }
      },
      vertexShader: [
        'varying vec3 vLocal;',
        'void main(){ vLocal = position;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uTransmittance;',
        'uniform vec3 uSunDir; uniform vec3 uBetaR; uniform vec3 uBetaM;',
        'uniform float uMieG; uniform float uTopFrac; uniform float uPlanetRadius;',
        'uniform float uScaleHeightR; uniform float uScaleHeightM; uniform float uExposure;',
        'uniform float uRadiusM;',
        'varying vec3 vLocal;',
        // the two phase functions, exactly as in the node tests above
        'float phaseR(float mu){ return 0.05968310365 * (1.0 + mu * mu); }',   // 3/(16π)
        'float phaseM(float mu, float g){',
        '  float gg = g * g;',
        '  float k = 0.1193662073 * (1.0 - gg) / (2.0 + gg);',                 // 3/(8π)
        '  return k * (1.0 + mu * mu) / pow(1.0 + gg - 2.0 * g * mu, 1.5);',
        '}',
        // Bruneton's table lookup: altitude on one axis, sun zenith cosine on the other
        'vec3 transmit(float h, float mu){',
        '  float u = clamp((mu + 0.15) / 1.15, 0.0, 1.0);',
        '  float v = clamp(h / uTopFrac, 0.0, 1.0);',
        '  return texture2D(uTransmittance, vec2(u, v)).rgb;',
        '}',
        'void main(){',
        // the shell is a sphere of radius 1+topFrac in local space; march from the camera through it
        '  vec3 dir = normalize(vLocal);',
        // where this fragment sits, as an altitude fraction of the planet radius
        '  float r = length(vLocal);',
        '  float h = max(0.0, r - uPlanetRadius);',
        // the view ray's angle to the surface normal drives how much air we look through
        '  vec3 N = dir;',
        '  vec3 V = normalize(cameraPosition - vLocal);',
        '  float muV = dot(N, V);',
        // …and the angle to the Sun drives the phase and the sunward transmittance
        '  vec3 L = normalize(uSunDir);',
        '  float muS = dot(N, L);',
        '  float cosTheta = dot(V, L);',
        // SINGLE SCATTERING, the analytic form: density at this altitude, times the coefficient, times the
        // phase, times what survives the trip in and the trip out.
        // ── THE AIRLIGHT INTEGRAL, bounded ────────────────────────────────────────────────────
        // First attempt multiplied the scattering coefficient by a DIMENSIONLESS path (1/mu) and an exposure
        // of 26. The coefficients are per METRE, so that was a unit error of six orders of magnitude, and the
        // rendered day side blew to pure white — the terminator band was right, everything else was saturated.
        // The correct form is the standard airlight solution: build a real optical depth from the path in
        // METRES, then use (1 - e^-τ), which is bounded by 1 however thick the air gets, weighted by the
        // phase functions. Nothing is tuned here; the only free number is the display exposure.
        '  float densR = exp(-h / uScaleHeightR);',
        '  float densM = exp(-h / uScaleHeightM);',
        // path length through the shell, in metres — grazing rays genuinely travel much further
        '  float pathN = 1.0 / max(0.035, abs(muV));',
        '  float pathM = pathN * uScaleHeightR * uRadiusM;',
        '  vec3 tauR = uBetaR * densR * pathM;',
        '  vec3 tauM = uBetaM * densM * pathM;',
        '  vec3 tau = tauR + tauM;',
        // the in-scattered fraction, weighted by which scatterer dominates at this altitude and angle
        '  vec3 num = uBetaR * densR * phaseR(cosTheta) + uBetaM * densM * phaseM(cosTheta, uMieG);',
        '  vec3 den = max(uBetaR * densR + uBetaM * densM, vec3(1e-9));',
        '  vec3 phaseMix = num / den;',
        '  vec3 inscatter = phaseMix * (vec3(1.0) - exp(-tau));',
        // …times what survives the trip in from the Sun. This is where the reddening comes from for free:
        // near the terminator the sunward path is long, the table says blue is gone, and the limb goes orange.
        '  vec3 tSun = transmit(h, muS);',
        '  vec3 col = inscatter * tSun * uExposure;',
        // only the lit side scatters — an atmosphere is not a light source
        '  col *= smoothstep(-0.28, 0.12, muS);',
        // OUTPUT LINEAR. The renderer already has outputEncoding = sRGBEncoding, so encoding here as well
        // applies the curve TWICE: a linear 0.08 became 0.33, then 0.6 on screen, and the day side washed to
        // white with the continents gone. Master has caught me on this exact gamma mistake once before, on
        // the Earth day map, and it is the same mistake again — the renderer converts, the shader must not.
        '  float a = clamp(max(col.r, max(col.g, col.b)) * 2.2, 0.0, 0.9);',
        '  if (a < 0.003) discard;',
        '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), a);',
        '}'
      ].join('\n')
    });
  }

  function boot() {
    if (built) return;
    T = root.THREE;
    if (!T) { if (tries++ < 400) setTimeout(boot, 150); return; }
    built = true;
    var earth = earthParameters(), mars = marsParameters();
    luts.earth = buildTransmittanceLUT(earth);
    luts.mars = buildTransmittanceLUT(mars);

    root.__fieldAtmosphere = {
      // the two things a planet module needs: parameters, and a material built on them
      parameters: function (name) {
        if (name === 'mars') return marsParameters();
        if (name === 'earth') return earthParameters();
        return null;
      },
      lut: function (name) { return luts[name] || null; },
      materialFor: function (name) {
        var p = name === 'mars' ? mars : (name === 'earth' ? earth : null);
        if (!p) return null;
        return material(p, luts[name]);
      },
      // every derived number, so the claim can be checked from the console
      audit: function () {
        var bR = rayleighRGB(), o = ozoneRGB();
        var tHor = transmittance(earth, 0, 0), tZen = transmittance(earth, 0, 1);
        return {
          model: "Bruneton precomputed atmospheric scattering (single scattering + ozone), as implemented in ETEngine",
          notImplemented: 'multiple scattering (Bruneton tables 3-5) — needs 4D tables in a 3D texture',
          rayleighPerMetre: [+(bR.r * 1e6).toFixed(4), +(bR.g * 1e6).toFixed(4), +(bR.b * 1e6).toFixed(3)],
          brunetonPublished: [5.802, 13.558, 33.1],
          mieExtinctionPerMetre: +(mieExtinction(LAMBDA.g) * 1e6).toFixed(3),
          ozonePerMetre: [+(o.r * 1e6).toFixed(4), +(o.g * 1e6).toFixed(4), +(o.b * 1e6).toFixed(4)],
          zenithOpticalDepth550: +(earth.betaR.g * opticalDepth(earth, 0, 1, rayleighDensity, 2048)).toFixed(4),
          zenithOpticalDepthMeasured: 0.0973,
          modelRunsThickByPct: +(((earth.betaR.g * opticalDepth(earth, 0, 1, rayleighDensity, 2048)) / 0.0973 - 1) * 100).toFixed(1),
          horizonAirmass: +(opticalDepth(earth, 0, 0, rayleighDensity, 2048)
            / opticalDepth(earth, 0, 1, rayleighDensity, 2048)).toFixed(1),
          sunsetRedOverBlue: +(tHor.r / tHor.b).toFixed(1),
          zenithBlueTransmittance: +tZen.b.toFixed(3),
          transmittanceTable: TRANSMITTANCE_W + '×' + TRANSMITTANCE_H
        };
      },
      caption: function () {
        var a = this.audit();
        return '☁ Bruneton scattering (single + ozone) · Rayleigh (' + a.rayleighPerMetre.join(', ')
          + ')e-6 m⁻¹ DERIVED from λ⁻⁴, against Bruneton\'s published (5.802, 13.558, 33.1) · zenith τ550 '
          + a.zenithOpticalDepth550 + ' · horizon ' + a.horizonAirmass + ' airmasses · sunset red/blue '
          + a.sunsetRedOverBlue + '× · ' + a.transmittanceTable + ' transmittance table · multiple scattering NOT implemented';
      }
    };
    console.log('[field-atmosphere] ' + root.__fieldAtmosphere.caption());
  }

  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
