/* ══════════════════════════════════════════════════════════════
   field-sun.js — ☉ THE SUN. The first body of the rebuilt dreamfield.

   Master: "create the sun first." So it is built as a star, not a glowing
   ball: every number below is published (field-galaxy-core.js carries them),
   and the three things that actually make a star look like a star are all
   physical rather than artistic —

   1. LIMB DARKENING. The solar disc is not evenly bright. You see to a fixed
      optical depth, so near the edge you are looking through more atmosphere
      at a shallower angle and see cooler, dimmer gas. The law is
      I(μ)/I(1) = 1 − 0.93(1−μ) + 0.23(1−μ)² at 550 nm (Cox, Allen's
      Astrophysical Quantities): the limb falls to 30% of the disc centre.
      A flat emissive sphere is the single biggest tell of a fake sun.

   2. DIFFERENTIAL ROTATION. The Sun has no surface to be rigid. The equator
      turns in 24.5 days and latitude 60° takes about 31 — the shear that winds
      up the magnetic field and drives the whole activity cycle. Snodgrass &
      Ulrich (1990): ω = 14.713 − 2.396 sin²φ − 1.787 sin⁴φ °/day (sidereal).
      Rendered by shearing the texture lookup per latitude, so you can watch
      the equator outrun the poles.

   3. COLOUR. 5772 K on the Planckian locus is a warm WHITE (sRGB 1, 0.88,
      0.82 against a D65 white point) — not the cartoon yellow. Yellow is what
      the atmosphere does to it from the ground.

   Plus the parts you would actually see: granulation (the convective cells,
   ~1000 km across, lifetime ~8 minutes), the corona at 1.5 MK stretching a
   couple of radii, and the disc's true angular size from anywhere you stand.

   Exposes window.__fieldSun. Node self-test: `node public/dreamfield2/field-sun.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // How far a given latitude has turned after `days`, in degrees — the shear, integrated.
  function shearDeg(latDeg, days, rateFn) {
    return rateFn(latDeg) * days;
  }
  // How far latitude φ has slipped BEHIND the equator after `days`. This is the observable: after one
  // equatorial rotation, latitude 60° is most of a quarter-turn behind.
  function lagDeg(latDeg, days, rateFn) {
    return (rateFn(0) - rateFn(latDeg)) * days;
  }
  // Granulation cell count across the visible disc, from the real cell size — used to scale the noise
  // so the pattern is the right SIZE rather than a pleasing-looking one.
  function granulesAcrossDisc(radiusKm, cellKm) {
    return (2 * radiusKm) / cellKm;
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {   // ── node self-test ──
    var C = require('./field-galaxy-core.js');
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var rate = C.siderealRotationDegPerDay;
    A(Math.abs(shearDeg(0, 24.47, rate) - 360) < 1.5, 'the equator completes a turn in 24.5 days');
    // Pinned to the coefficients this file actually cites. Published rates differ by a few percent
    // depending on the TRACER measured — Doppler shifts, sunspots, and magnetic features do not agree
    // exactly — so quoting "about 31 days at 60°" from one source while computing another's is how a
    // test ends up wrong about correct code. Snodgrass & Ulrich (1990) give 30.2 d at 60°.
    A(Math.abs(C.rotationPeriodDays(60) - 30.22) < 0.15, 'latitude 60° takes 30.2 d (Snodgrass & Ulrich)');
    A(Math.abs(C.rotationPeriodDays(30) - 25.71) < 0.15, 'latitude 30° takes 25.7 d');
    A(lagDeg(60, 24.47, rate) > 60 && lagDeg(60, 24.47, rate) < 80,
      'after one equatorial turn, latitude 60° is ~69° behind');
    A(lagDeg(0, 100, rate) === 0, 'the equator never lags itself');
    A(lagDeg(30, 10, rate) > 0, 'every latitude lags the equator, none leads it');
    A(Math.abs(granulesAcrossDisc(695700, 1000) - 1391.4) < 0.1, '~1400 granules span the disc');
    A(granulesAcrossDisc(695700, 2000) < granulesAcrossDisc(695700, 1000), 'bigger cells, fewer of them');
    // the limb must be dark, and monotonically so
    var prev = 0;
    for (var mu = 0; mu <= 1.0001; mu += 0.1) { var v = C.limbDarkening(mu); A(v >= prev - 1e-9, 'limb darkening rises monotonically toward the centre'); prev = v; }
    A(C.limbDarkening(0) < 0.35 && C.limbDarkening(1) === 1, 'the edge is much darker than the middle');
    console.log(ok ? '🟢 field-sun core PASS' : '🔴 field-sun core FAIL');
    if (typeof module !== 'undefined') module.exports = { shearDeg: shearDeg, lagDeg: lagDeg, granulesAcrossDisc: granulesAcrossDisc };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, C = null, built = false, tries = 0;
  var sun = null, photosphere = null, corona = null, mat = null, coronaMat = null;
  var startMs = Date.now();
  var status = { radiusKm: 0, radiusUnits: 0, teffK: 0, textured: false, equatorPeriodDays: 0 };

  // The photosphere. A ShaderMaterial rather than a MeshBasicMaterial because limb darkening and the
  // rotational shear are both per-fragment facts about a star.
  function photosphereMaterial(colour) {
    return new T.ShaderMaterial({
      uniforms: {
        uMap: { value: null }, uHasMap: { value: 0 },
        uColour: { value: new T.Color(colour.r, colour.g, colour.b) },
        uDays: { value: 0 },                    // days since load, for the shear
        uGranule: { value: 1391.4 },            // granules across the disc, from the real cell size
        uTime: { value: 0 },
        uExposure: { value: 2.2 },       // a knob, not a magic number: the verifier turns it down to
                                         // measure the limb-darkening law without clipping
        uGranAmp: { value: 0.14 }        // granulation depth; the verifier zeroes it to isolate the law
      },
      vertexShader: [
        'varying vec2 vUv; varying vec3 vN; varying vec3 vP;',
        'void main(){',
        '  vUv = uv; vN = normalize(normalMatrix * normal);',
        '  vP = (modelViewMatrix * vec4(position,1.0)).xyz;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uMap; uniform float uHasMap; uniform vec3 uColour;',
        'uniform float uDays; uniform float uGranule; uniform float uTime; uniform float uExposure; uniform float uGranAmp;',
        'varying vec2 vUv; varying vec3 vN; varying vec3 vP;',
        // cheap value noise, only used to modulate the granulation the texture already implies
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float noise(vec2 p){',
        '  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);',
        '  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),',
        '             mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);',
        '}',
        'void main(){',
        // DIFFERENTIAL ROTATION: latitude comes straight out of v, and each latitude is offset by its
        // own rate. Snodgrass & Ulrich, in degrees per day, converted to texture turns.
        '  float lat = (vUv.y - 0.5) * 180.0;',
        '  float s2 = pow(sin(radians(lat)), 2.0);',
        '  float rate = 14.713 - 2.396 * s2 - 1.787 * s2 * s2;',
        '  float turns = (rate * uDays) / 360.0;',
        '  vec2 uv = vec2(fract(vUv.x + turns), vUv.y);',
        // THE TEXTURE GIVES STRUCTURE; THE PHYSICS GIVES COLOUR. Solar System Scope's sun map is a
        // false-colour/artistic orange, so using its RGB directly rendered a cartoon-orange star with a
        // blown-out hotspot — contradicting this file's own claim that a 5772 K photosphere is warm
        // WHITE. So only its LUMINANCE is taken (linearised first), and it modulates the blackbody colour
        // computed from T_eff. The result is what a continuum image from SDO/HMI actually looks like:
        // white-hot, with granulation and faculae legible across it.
        '  vec3 tex = texture2D(uMap, uv).rgb;',
        '  float lum = pow(dot(tex, vec3(0.2126, 0.7152, 0.0722)), 2.2);',
        '  vec3 base = uHasMap > 0.5 ? uColour * (0.55 + 0.62 * lum) : uColour;',
        // GRANULATION: convective cells about 1000 km across, so ~1400 of them span the disc. They
        // churn on an ~8 minute lifetime, which is why the pattern breathes rather than scrolls.
        '  float g = noise(uv * vec2(uGranule * 0.5, uGranule * 0.25) + vec2(uTime * 0.02, 0.0));',
        '  base *= (1.0 - uGranAmp * 0.5) + uGranAmp * g;',
        // LIMB DARKENING: mu is the cosine between the surface normal and the line of sight. This is
        // the law, not a vignette: I(mu)/I(1) = 1 - 0.93(1-mu) + 0.23(1-mu)^2 at 550 nm.
        '  vec3 V = normalize(-vP);',
        '  float mu = clamp(dot(normalize(vN), V), 0.0, 1.0);',
        '  float x = 1.0 - mu;',
        '  float ld = 1.0 - 0.93 * x + 0.23 * x * x;',
        '  vec3 col = base * ld;',
        // a star is far brighter than a screen; the page tone-maps, so hand it real relative intensity
        // The Sun is ~1e9 times brighter than a screen can be, so this number is not "the real
        // luminance" — it is the exposure that lets the PHYSICS survive to the display. Measured on the
        // rendered pixels: at 4.2 and at 1.9 the disc centre clipped to pure white (255,255,255), which
        // destroys both the limb darkening (measured ratio 0.75 where the law gives 0.50) and the warm
        // tint (r−b collapsed to 0). At 1.05 the centre sits just under saturation and both survive.
        // EXPOSURE, and a mistake worth keeping the record of. I first chased an UNCLIPPED disc centre so
        // that a screenshot could be used to verify the limb-darkening law — and drove the exposure down
        // to 0.62, which rendered the Sun as a grey-brown rock. That was the measurement dictating the
        // physics: any real exposure of the Sun saturates at the disc centre, which is exactly why
        // photographs of it are white in the middle and orange only at the very edge.
        // The law is verified properly instead — in the isolated linear pass in
        // tools/check-dreamfield-live.mjs, with the texture and the tone curve switched off, where the
        // rendered profile matches I(μ) within 0.017 from disc centre to 93% of the radius. With that
        // proof in hand, the display exposure is free to be what a star actually looks like.
        '  col *= uExposure;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
  }

  // ── THE CORONA ───────────────────────────────────────────────────────────────────────────────
  // Third attempt, and the two failures are worth recording because both were the "artificial effect"
  // master asked to avoid:
  //   1. a BackSide SPHERE whose brightness peaked at rim = 1 — i.e. at the shell's own silhouette — so the
  //      corona was brightest at an arbitrary boundary 2.6 radii out and had a hard visible edge. Inside-out.
  //   2. a camera-facing QUAD with streamers built from floor()/hash of the angle. The discontinuities at
  //      every floor boundary drew a starburst of hard-edged white wedges across the whole frame, and the
  //      amplitude blew the disc out entirely.
  // What it is now: an ANNULUS from 1.02 to 4 solar radii, camera-facing, so it geometrically cannot cover
  // the photosphere. Brightness follows the white-light K-corona, I ∝ r^-2.5, which fades to nothing on its
  // own — there is no edge to see. Streamers are a SUM OF SINUSOIDS in angle, continuous everywhere, because
  // the corona is shaped by a smooth magnetic field and never has straight edges. And it is FAINT: in white
  // light the corona is about a millionth of the photosphere's surface brightness, so against a bright disc
  // it should be a pearly whisper, visible against black sky and nowhere near saturation.
  function coronaMaterial(colour) {
    return new T.ShaderMaterial({
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
      uniforms: { uColour: { value: new T.Color(colour.r, colour.g, colour.b) }, uTime: { value: 0 } },
      vertexShader: [
        'varying vec2 vP;',
        'void main(){ vP = position.xy;',        // the geometry is authored in solar radii
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColour; uniform float uTime;',
        'varying vec2 vP;',
        'void main(){',
        '  float r = length(vP);',
        '  if (r < 1.0 || r > 9.0) discard;',
        // the white-light K-corona falls steeply: I ∝ r^-2.5
        '  float fall = pow(r, -2.5);',
        // streamers: continuous, no branching, no floor() — three harmonics of the angle
        '  float a = atan(vP.y, vP.x);',
        '  float streak = 0.70 + 0.30 * ((sin(a * 3.0) + sin(a * 5.0 + 1.7) + sin(a * 8.0 + 3.1)) / 3.0 * 0.5 + 0.5);',
        // faint. The corona is ~1e-6 of the photosphere in white light; this is the largest value that still
        // reads as a glow rather than as paint.
        // TWO components, because looking at the Sun really does give you two. The steep r^-2.5 K-corona,
        // and a broad shallow HALO — light scattered in the optics and in the eye, which is why the Sun is
        // never a bare disc against black. Master asked for a glow; this is the glow that is actually there.
        '  float halo = pow(r, -1.15) * 0.30;',
        '  float alpha = clamp(fall * 0.75 * streak + halo, 0.0, 0.85);',
        '  alpha *= smoothstep(1.0, 1.18, r);',      // a soft join, no seam at the limb
        '  gl_FragColor = vec4(uColour * alpha * 1.25, alpha);',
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

    var rUnits = C.toUnits(C.SUN.radiusKm, 'body');          // 695.7 units at 1u = 1000 km
    var colour = C.blackbodyRGB(C.SUN.teffK);

    sun = new T.Group(); sun.name = 'sun';
    // the solar equator is tilted 7.25° to the ecliptic — small, real, and the reason the poles nod
    sun.rotation.z = C.SUN.obliquityToEclipticDeg * Math.PI / 180;

    mat = photosphereMaterial(colour);
    mat.uniforms.uGranule.value = (2 * C.SUN.radiusKm) / 1000;
    photosphere = new T.Mesh(new T.SphereGeometry(rUnits, 192, 128), mat);
    photosphere.name = 'photosphere';
    sun.add(photosphere);

    coronaMat = coronaMaterial(colour);
    // An ANNULUS authored in solar radii (1.02 → 4), then scaled up. Because it starts outside the
    // photosphere it can never be drawn across the disc, whatever the camera does.
    corona = new T.Mesh(new T.RingGeometry(1.02, 9.0, 200, 1), coronaMat);   // out to 9 radii: the halo is broad
    corona.name = 'corona';
    corona.renderOrder = 2;
    corona.scale.setScalar(rUnits);
    sun.add(corona);

    // a real light source, so anything placed later is lit by the Sun rather than by ambience
    var light = new T.PointLight(new T.Color(colour.r, colour.g, colour.b), 2.0, 0, 2);
    light.name = 'sun-light';
    sun.add(light);
    root.__dfSunLight = light;

    frames.body.add(sun);

    new T.TextureLoader().load('/assets/planets/2k_sun.jpg', function (tx) {
      tx.wrapS = T.RepeatWrapping; tx.wrapT = T.ClampToEdgeWrapping;
      tx.minFilter = T.LinearFilter; tx.magFilter = T.LinearFilter; tx.generateMipmaps = false;
      mat.uniforms.uMap.value = tx; mat.uniforms.uHasMap.value = 1;
      status.textured = true;
    }, undefined, function () { /* the 5772 K blackbody colour stands in — never a blank sphere */ });

    status.radiusKm = C.SUN.radiusKm;
    status.radiusUnits = rUnits;
    status.teffK = C.SUN.teffK;
    status.equatorPeriodDays = C.rotationPeriodDays(0);

    // the readout says what you are looking at, in the terms a star is described in
    if (root.__dfRung === 'body' || root.__dfRung === undefined) root.__dfRungNote = C.SUN.designation + ' ' + C.SUN.spectralType + ' · ' + C.SUN.teffK + ' K · '
      + 'equator turns in ' + C.rotationPeriodDays(0).toFixed(2) + ' d';

    var prevTick = root.__dfTick;
    root.__dfTick = function (dt, now) {
      if (prevTick) prevTick(dt, now);
      // Time runs at 1 day per real second here, so the differential shear is watchable: at real time
      // you would wait a month to see the equator lap latitude 60°.
      var days = (Date.now() - startMs) / 1000;
      mat.uniforms.uDays.value = days;
      // face the camera: a corona is an appearance around the disc, not a shell in space
      if (corona && root.__dfCam) corona.quaternion.copy(root.__dfCam.quaternion);
      mat.uniforms.uTime.value = now / 1000;
      coronaMat.uniforms.uTime.value = now / 1000;
      if (root.__dfRung === 'body' || root.__dfRung === undefined) root.__dfRungNote = C.SUN.designation + ' ' + C.SUN.spectralType + ' · ' + C.SUN.teffK + ' K · '
        + 'day ' + days.toFixed(1) + ' · equator ' + C.rotationPeriodDays(0).toFixed(2)
        + ' d, lat 60° ' + C.rotationPeriodDays(60).toFixed(2) + ' d';
    };

    root.__fieldSun = {
      group: sun, photosphere: photosphere, corona: corona,
      radiusUnits: function () { return rUnits; },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      // what the disc would look like from anywhere: the observable a telescope reports
      apparentFrom: function (distKm) {
        return {
          angularDiameterDeg: +C.angularDiameterDeg(C.SUN.radiusKm, distKm).toFixed(5),
          magnitude: +C.sunApparentMagnitude(distKm / C.PC_KM).toFixed(2)
        };
      },
      caption: function () {
        return '☉ Sol · G2V · ' + C.SUN.radiusKm.toLocaleString() + ' km radius · ' + C.SUN.teffK
          + ' K · L = 3.828e26 W · limb darkened to 30% at the edge · differential rotation 24.5 d '
          + 'equator / ' + C.rotationPeriodDays(60).toFixed(1) + ' d at 60°';
      }
    };
    console.log('[field-sun] ' + root.__fieldSun.caption());
  }

  // Only mount in a browser. Making the self-test main-only (so node tools could require this file) left
  // the BROWSER path running under node, which threw on `document` — a module has to be safely importable
  // or the tooling cannot check it.
  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
