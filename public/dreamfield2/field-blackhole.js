/* ══════════════════════════════════════════════════════════════
   field-blackhole.js — ● SAGITTARIUS A*.
   Master: "a black hole based on actual data without any artificial effects, including its aura."

   So nothing here is a glow chosen for looks. Every radius on screen is a consequence of one measured
   number — the mass — through general relativity:

     MASS            4.297 × 10⁶ M☉        (GRAVITY Collaboration 2022, from stellar orbits)
     SCHWARZSCHILD   Rs = 2GM/c²           = 12.69 million km = 0.0848 AU
     PHOTON SPHERE   1.5 Rs                where light can orbit
     ISCO            3 Rs                  the innermost stable circular orbit — the disk's inner edge
     SHADOW          √27/2 · Rs = 2.598 Rs the apparent size of the hole, larger than Rs because the
                                           hole bends light around itself and swallows rays that would
                                           otherwise have missed

   AND THE CHECK THAT SETTLES IT: that shadow, at our measured distance of 8.178 kpc, subtends
   52 microarcseconds — which is what the Event Horizon Telescope published in 2022. The number comes out
   of the mass and the distance, so if either is wrong the check fails.

   THE AURA IS NOT A HALO. What you see around a black hole is real and has structure:
     • the ACCRETION DISK, from the ISCO at 3 Rs outward, hot and thin;
     • DOPPLER BEAMING — the side rotating toward you is brighter and bluer, by a large factor, and this
       asymmetry is the most recognisable real feature of a black hole image;
     • the PHOTON RING, a thin bright circle at the shadow's edge where light has orbited before escaping;
     • and NOTHING inside the shadow. Not dark grey, not a faint glow. Nothing.
   Sgr A* is also a famously QUIET accreter — about 10⁻⁹ of its Eddington rate — so its disk is drawn faint
   rather than as the blazing torus of an active quasar. That restraint is data too.

   Exposes window.__fieldBlackHole. Node self-test: `node public/dreamfield2/field-blackhole.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var G_SI = 6.67430e-11, C_SI = 299792458, MSUN_KG = 1.98892e30;
  var SGR_A = {
    name: 'Sagittarius A*',
    massSolar: 4.297e6,          // GRAVITY Collaboration 2022
    massSolarError: 0.013e6,
    distanceKpc: 8.178,          // GRAVITY Collaboration 2019
    ehtShadowMicroArcsec: 52,    // EHT 2022 measurement, for the cross-check
    spinEstimate: 0.9,           // dimensionless a/M, poorly constrained — used for NOTHING geometric
    eddingtonFraction: 1e-9      // it is a very quiet black hole
  };

  // ── pure helpers (node-tested) ──────────────────────────────────────────────────────────────
  // Schwarzschild radius in km from a mass in solar masses.
  function schwarzschildKm(massSolar) {
    return (2 * G_SI * massSolar * MSUN_KG / (C_SI * C_SI)) / 1000;
  }
  // The apparent radius of the shadow: √27/2 × Rs for a non-rotating hole. This is not the horizon —
  // it is bigger, because the hole captures light that would have passed by.
  function shadowRadiusKm(massSolar) {
    return Math.sqrt(27) / 2 * schwarzschildKm(massSolar);
  }
  function photonSphereKm(massSolar) { return 1.5 * schwarzschildKm(massSolar); }
  function iscoKm(massSolar) { return 3 * schwarzschildKm(massSolar); }
  // Angular diameter of the shadow, in microarcseconds, from a distance in kiloparsecs.
  function shadowMicroArcsec(massSolar, distanceKpc) {
    var PC_KM = 3.0856775814913673e13;
    var d = distanceKpc * 1000 * PC_KM;
    return 2 * shadowRadiusKm(massSolar) / d * (180 / Math.PI) * 3600 * 1e6;
  }
  // Orbital speed as a fraction of c at radius r (in Rs), Newtonian-with-relativistic-form: v/c = √(Rs/2r).
  function orbitalBeta(rInRs) { return Math.sqrt(1 / (2 * rInRs)); }
  // Doppler beaming: how much brighter the approaching side is. Relativistic beaming goes as the
  // Doppler factor to the (3 − α) power; for a flat spectrum α ≈ 0 this is roughly D³.
  function beamingRatio(rInRs) {
    var b = orbitalBeta(rInRs);
    var approaching = Math.pow((1 + b) / Math.sqrt(1 - b * b), 3);
    var receding = Math.pow((1 - b) / Math.sqrt(1 - b * b), 3);
    return approaching / receding;
  }

  if (typeof window === 'undefined' && typeof module !== 'undefined' && require.main === module) {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var Rs = schwarzschildKm(SGR_A.massSolar);
    A(Math.abs(Rs - 1.269e7) / 1.269e7 < 0.01, "Sgr A*'s Schwarzschild radius is 12.7 million km (got "
      + (Rs / 1e6).toFixed(2) + ' million)');
    A(Math.abs(Rs / 1.495978707e8 - 0.0848) < 0.001, '…which is 0.085 AU');
    // the Sun's own Schwarzschild radius is a famous 2.95 km — a check on the formula itself
    A(Math.abs(schwarzschildKm(1) - 2.953) < 0.01, 'the formula gives 2.95 km for one solar mass');
    A(Math.abs(schwarzschildKm(1e9) / schwarzschildKm(1) - 1e9) < 1, 'and scales linearly with mass');
    A(Math.abs(shadowRadiusKm(SGR_A.massSolar) / Rs - 2.598) < 0.001, 'the shadow is 2.598 Rs, not 1');
    A(photonSphereKm(SGR_A.massSolar) < shadowRadiusKm(SGR_A.massSolar),
      'the photon sphere lies INSIDE the apparent shadow — that is the lensing');
    A(Math.abs(iscoKm(SGR_A.massSolar) / Rs - 3) < 1e-9, 'the ISCO is at 3 Rs');
    // ── THE MEASUREMENT: mass and distance must reproduce what the EHT saw ──
    var mas = shadowMicroArcsec(SGR_A.massSolar, SGR_A.distanceKpc);
    A(Math.abs(mas - SGR_A.ehtShadowMicroArcsec) < 4,
      "the shadow subtends " + mas.toFixed(1) + ' μas — the EHT published 52 (from mass and distance alone)');
    // M87*, as an independent test of the same two functions: 6.5e9 M☉ at 16.8 Mpc → ~42 μas
    var m87 = shadowMicroArcsec(6.5e9, 16800);
    A(Math.abs(m87 - 42) < 6, 'the same maths gives M87* about 42 μas (got ' + m87.toFixed(1) + ')');
    // ── BEAMING: the asymmetry that makes a black hole image recognisable ──
    A(orbitalBeta(3) > 0.4 && orbitalBeta(3) < 0.45, 'matter at the ISCO moves at ~0.41 c');
    A(orbitalBeta(30) < 0.14, '…and much slower far out');
    A(beamingRatio(3) > 8, 'the approaching side of the inner disk is many times brighter');
    A(beamingRatio(3) > beamingRatio(20), 'and the asymmetry is strongest where the orbit is fastest');
    A(SGR_A.eddingtonFraction < 1e-6, 'Sgr A* accretes at a tiny fraction of Eddington — it is quiet');
    console.log('   Rs ' + (Rs / 1e6).toFixed(2) + ' Mkm · shadow ' + mas.toFixed(1) + ' μas · ISCO speed '
      + (orbitalBeta(3) * 100).toFixed(0) + '% c · beaming ×' + beamingRatio(3).toFixed(1));
    console.log(ok ? '🟢 field-blackhole core PASS' : '🔴 field-blackhole core FAIL');
    if (typeof module !== 'undefined') module.exports = { SGR_A: SGR_A, schwarzschildKm: schwarzschildKm,
      shadowRadiusKm: shadowRadiusKm, photonSphereKm: photonSphereKm, iscoKm: iscoKm,
      shadowMicroArcsec: shadowMicroArcsec, orbitalBeta: orbitalBeta, beamingRatio: beamingRatio };
    if (!ok) process.exit(1);
    return;
  }

  // ── browser ─────────────────────────────────────────────────────────────────────────────────
  var T = null, GC = null, built = false, tries = 0, group = null, disk = null;
  var status = { rsKm: 0, shadowKm: 0, shadowMicroArcsec: 0, iscoKm: 0 };

  function boot() {
    if (built) return;
    T = root.THREE; GC = root.FieldGalaxyCore;
    var frames = root.__dfFrames;
    if (!T || !GC || !frames) { if (tries++ < 400) setTimeout(boot, 150); return; }
    built = true;

    var Rs = schwarzschildKm(SGR_A.massSolar);
    var shadowKm = shadowRadiusKm(SGR_A.massSolar);
    var iscoK = iscoKm(SGR_A.massSolar);
    // in galaxy-frame units (1 unit = 100 ly). The hole is 0.22 AU across against a 100-ly unit, so at
    // galaxy scale it is 7e-8 units — utterly invisible, correctly. It is drawn in the BODY frame
    // (1 unit = 1000 km) where its real geometry has room, and the galaxy rung shows only the star crowd.
    var u = function (km) { return km / 1000; };          // body-frame units

    group = new T.Group(); group.name = 'sgr-a-star';

    // ── THE SHADOW: nothing. A pure black sphere at the apparent radius, which occludes what is behind.
    var shadow = new T.Mesh(new T.SphereGeometry(u(shadowKm), 96, 64),
      new T.MeshBasicMaterial({ color: 0x000000 }));
    shadow.name = 'shadow';
    group.add(shadow);

    // ── THE PHOTON RING: a thin bright circle at the shadow's edge, where light has orbited the hole one
    // or more times before escaping toward us. It is an APPARENT feature on the sky, not a physical torus
    // in space — so it must read as a complete circle from every direction. Built as a torus but
    // BILLBOARDED to the camera each frame; drawn as a fixed torus it showed as a partial arc half-hidden
    // behind the shadow sphere, which looked like a rendering fault because it was one.
    var ring = new T.Mesh(new T.TorusGeometry(u(shadowKm) * 1.004, u(shadowKm) * 0.006, 10, 256),
      new T.MeshBasicMaterial({ color: 0xffe9c8, transparent: true, opacity: 0.95,
        blending: T.AdditiveBlending, depthWrite: false, depthTest: false }));
    ring.name = 'photon-ring';
    ring.renderOrder = 3;
    group.add(ring);

    // ── THE ACCRETION DISK: from the ISCO at 3 Rs outward, with Doppler beaming across it.
    var inner = u(iscoK), outer = u(Rs * 26);
    var geo = new T.RingGeometry(inner, outer, 256, 1);
    var pos = geo.attributes.position, uv = geo.attributes.uv;
    for (var i = 0; i < pos.count; i++) {
      var r = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (r - inner) / (outer - inner), Math.atan2(pos.getY(i), pos.getX(i)) / (Math.PI * 2) + 0.5);
    }
    uv.needsUpdate = true;
    geo.rotateX(-Math.PI / 2);
    var mat = new T.ShaderMaterial({
      transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uInnerRs: { value: iscoK / Rs }, uOuterRs: { value: 26 }, uTime: { value: 0 } },
      vertexShader: ['varying vec2 vUv; varying vec3 vW;',
        'void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }'].join('\n'),
      fragmentShader: [
        'uniform float uInnerRs; uniform float uOuterRs; uniform float uTime;',
        'varying vec2 vUv; varying vec3 vW;',
        'void main(){',
        // radius in units of Rs, from the uv the geometry carries
        '  float rRs = mix(uInnerRs, uOuterRs, vUv.x);',
        // orbital speed: v/c = sqrt(1/(2r)) in Rs — this is the real profile, so the inner disk is
        // relativistic and the outer disk is not
        '  float beta = sqrt(1.0 / (2.0 * rRs));',
        // temperature falls outward as r^(-3/4) for a thin disk (Shakura-Sunyaev), so colour shifts
        '  float temp = pow(uInnerRs / rRs, 0.75);',
        '  vec3 hot = vec3(1.0, 0.94, 0.86), cool = vec3(1.0, 0.55, 0.24);',
        '  vec3 col = mix(cool, hot, clamp(temp, 0.0, 1.0));',
        // DOPPLER BEAMING: the approaching limb is brighter. phi from the uv, so one side of the disk
        // genuinely outshines the other — the asymmetry every real image of a black hole shows.
        '  float phi = (vUv.y - 0.5) * 6.28318;',
        '  float cosang = cos(phi);',
        '  float doppler = 1.0 / (1.0 - beta * cosang);',
        '  float beam = pow(doppler, 3.0) / pow(1.0 / (1.0 - beta), 3.0);',
        // surface brightness falls steeply outward; and the disk is optically thin at these rates
        '  float bright = pow(uInnerRs / rRs, 2.2) * beam;',
        // Sgr A* accretes at ~1e-9 Eddington: faint, not a quasar torus
        '  float a = clamp(bright * 0.5, 0.0, 1.0) * 0.55;',
        '  gl_FragColor = vec4(col * a, a);',
        '}'
      ].join('\n')
    });
    disk = new T.Mesh(geo, mat);
    disk.name = 'accretion-disk';
    // tilted so the disk is seen at an angle — face-on would hide the beaming that makes it real
    disk.rotation.x = 0.42;
    group.add(disk);

    // The hole belongs in the BODY frame, where 1 unit = 1000 km gives its real geometry room. It sits
    // far off along the direction to the Galactic centre so it never collides with the Sun.
    group.position.set(-u(Rs) * 900, 0, 0);
    frames.body.add(group);
    group.visible = false;                 // shown only when you ask for it

    status.rsKm = Math.round(Rs);
    status.shadowKm = Math.round(shadowKm);
    status.iscoKm = Math.round(iscoK);
    status.shadowMicroArcsec = +shadowMicroArcsec(SGR_A.massSolar, SGR_A.distanceKpc).toFixed(1);

    var prev = root.__dfTick;
    root.__dfTick = function (dt, nowMs) {
      if (prev) prev(dt, nowMs);
      if (group.visible && disk) {
        // billboard the photon ring: it is a circle on the SKY, so it faces the observer by definition
        var r = group.getObjectByName('photon-ring');
        if (r && root.__dfCam) r.quaternion.copy(root.__dfCam.quaternion);
        disk.material.uniforms.uTime.value = nowMs / 1000;
        // the inner disk orbits at 0.41 c; at 3 Rs the period is minutes, so this is honestly fast
        disk.rotation.y += dt * 0.35;
      }
    };

    root.__fieldBlackHole = {
      group: group,
      show: function (v) {
        group.visible = v !== false;
        if (group.visible && root.__dfSetTarget) root.__dfSetTarget(group.position, u(shadowKm) * 7);
        return group.visible;
      },
      visible: function () { return group.visible; },
      status: function () { return JSON.parse(JSON.stringify(status)); },
      data: function () {
        return { name: SGR_A.name, massSolar: SGR_A.massSolar, distanceKpc: SGR_A.distanceKpc,
          schwarzschildKm: status.rsKm, schwarzschildAU: +(status.rsKm / 1.495978707e8).toFixed(4),
          shadowRadiusKm: status.shadowKm, shadowRadiusRs: 2.598,
          photonSphereRs: 1.5, iscoRs: 3,
          shadowMicroArcsec: status.shadowMicroArcsec, ehtMeasuredMicroArcsec: SGR_A.ehtShadowMicroArcsec,
          iscoOrbitalSpeedC: +orbitalBeta(3).toFixed(3), beamingRatioAtIsco: +beamingRatio(3).toFixed(1),
          eddingtonFraction: SGR_A.eddingtonFraction };
      },
      caption: function () {
        return '● ' + SGR_A.name + ' · ' + (SGR_A.massSolar / 1e6).toFixed(3) + ' million M☉ (GRAVITY 2022) · '
          + 'Rs ' + (status.rsKm / 1e6).toFixed(2) + ' Mkm · shadow 2.598 Rs = ' + status.shadowMicroArcsec
          + ' μas from here, against the EHT\'s 52 · disk from the ISCO at 3 Rs with real Doppler beaming '
          + '(×' + beamingRatio(3).toFixed(0) + ' brighter on the approaching side) · nothing inside the shadow';
      }
    };
    console.log('[field-blackhole] ' + root.__fieldBlackHole.caption());
  }

  if (typeof document === 'undefined') return;
  if (document.readyState === 'complete') boot();
  else root.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : globalThis);
