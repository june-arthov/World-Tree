/* ══════════════════════════════════════════════════════════════
   field-shells.js — THE ONION over the real Earth
   Concentric ionosphere → magnetosphere → lunar shells at TRUE
   altitude, fused onto the Dreamfield real-scale scene.
   (rnd/WORLDSCALE.md — Earth radius R units = 6371 km.)
   Harvested from the onion-planet cockpit; additive + guarded.
   Exposes window.__fieldShells so the HUD layer panel can drive it.
   Fable's lane in the split; Kimi owns the panels. Upgrades for all. 🌙
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  var PLANET_R_KM = 6371.0;
  // The musical octave ladder — each shell tuned to a note, placed at its real altitude (km).
  var SHELLS = [
    { n: 'D LAYER',       alt: 75,     c: 0xff2200, note: 'C3' },
    { n: 'E LAYER',       alt: 110,    c: 0xff7700, note: 'G3' },
    { n: 'F1 LAYER',      alt: 200,    c: 0xffe600, note: 'C4' },
    { n: 'F2 LAYER',      alt: 350,    c: 0x39ff14, note: 'G4' },
    { n: 'PLASMASPHERE',  alt: 1000,   c: 0x00ffff, note: 'C5' },
    { n: 'MAGNETOSPHERE', alt: 20000,  c: 0xb400ff, note: 'G5' },
    { n: 'VAN ALLEN',     alt: 25000,  c: 0x8844ff, note: 'C6' },
    { n: 'MAGNETOPAUSE',  alt: 65000,  c: 0x4488ff, note: 'G6' },
    { n: 'SOLAR WIND',    alt: 100000, c: 0x00aaff, note: 'C7' },
    { n: 'CISLUNAR',      alt: 200000, c: 0xaaffff, note: 'G7' },
    { n: 'LUNAR ORBIT',   alt: 384400, c: 0xffffff, note: 'C8' }
  ];

  var built = false, tries = 0, group = null;

  function baseOp(i, wire) { return (i < 4 ? 0.05 : 0.028) * (wire ? 0.9 : 1); }

  function boot() {
    if (built) return;
    var T = window.THREE, sc, er, RR;
    try { sc = (window.__earthRoot || scene); er = earth; RR = R; } catch (e) {}
    if (!T || !sc || !er || !RR) { if (tries++ < 240) setTimeout(boot, 250); return; }

    group = new T.Group();
    group.name = 'field-shells';
    try { group.position.copy(er.position); } catch (e) {}

    // ── HOW A SHELL IS DRAWN (rebuilt 2026-07-29 — master: "make the shells not look like dashes") ──
    // Each shell used to be TWO meshes: a flat translucent sphere plus a `wireframe: true` sphere at
    // 32x20 segments. A wireframe sphere seen edge-on at the limb is a row of polygon edges, and with
    // additive blending on the hot inner colours (D layer red, E orange, F1 yellow) that is exactly the
    // broken pink dashes on the upper and lower limb. A real atmospheric shell has no edges: it is
    // faint face-on and bright at the limb, because you are looking through more of it there.
    // So: ONE mesh per shell, no wireframe, and a Fresnel limb term — opacity rises as the view
    // direction becomes tangent to the surface. Smooth silhouette (128x72 segments), DoubleSide so it
    // still reads when the camera is INSIDE the big outer shells (the magnetosphere reaches 414 u and
    // the camera normally sits nearer than that).
    SHELLS.forEach(function (s, i) {
      var rad = RR * (PLANET_R_KM + s.alt) / PLANET_R_KM;
      s._rad = rad;
      var mat = new T.ShaderMaterial({
        uniforms: {
          uColour: { value: new T.Color(s.c) },
          uOpacity: { value: baseOp(i, false) },
          // Higher power = the glow HUGS the limb instead of spreading across the disc. Measured by
          // eye at 3.4/2.6 with a x9 gain: a thick warm haze over the whole planet edge, which dulled
          // the imagery. The ionospheric layers are 75-350 km thick against a 6371 km planet, so a
          // tight rim is also the truthful shape.
          uPower: { value: i < 4 ? 6.0 : 3.2 }
        },
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        side: T.DoubleSide, fog: false,
        vertexShader:
          'varying vec3 vN; varying vec3 vV;\n' +
          'void main(){\n' +
          '  vec4 wp = modelMatrix * vec4(position, 1.0);\n' +
          '  vN = normalize(mat3(modelMatrix) * normal);\n' +
          '  vV = normalize(cameraPosition - wp.xyz);\n' +
          '  gl_Position = projectionMatrix * viewMatrix * wp;\n' +
          '}',
        fragmentShader:
          'uniform vec3 uColour; uniform float uOpacity; uniform float uPower;\n' +
          'varying vec3 vN; varying vec3 vV;\n' +
          'void main(){\n' +
          // 1 at the limb (view tangent to the shell), 0 looking straight through it
          '  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));\n' +
          '  float rim = pow(clamp(f, 0.0, 1.0), uPower);\n' +
          '  gl_FragColor = vec4(uColour, rim * uOpacity * 2.2);\n' +   // peak ~0.11 inner / ~0.06 outer
          '}'
      });
      var shell = new T.Mesh(new T.SphereGeometry(rad, 128, 72), mat);
      shell.renderOrder = -3; shell.frustumCulled = false;
      shell.name = 'shell-' + s.n.toLowerCase().replace(/\s+/g, '-');
      shell.userData.realismKeep = true;
      s._fill = shell; s._wire = null;               // _wire kept null: nothing draws edges any more
      group.add(shell);
    });

    sc.add(group);
    built = true;

    // ── Public API for the HUD layer panel (Kimi's lane) ──
    window.__fieldShells = {
      group: group,
      shells: SHELLS,
      setVisible: function (v) { group.visible = !!v; },
      setOpacity: function (o) {
        SHELLS.forEach(function (s, i) {
          if (s._fill && s._fill.material.uniforms) s._fill.material.uniforms.uOpacity.value = baseOp(i, false) * o;
          if (s._wire) s._wire.material.opacity = baseOp(i, true) * o;      // legacy path, now unused
        });
      },
      setShell: function (i, v) {
        if (!SHELLS[i]) return;
        if (SHELLS[i]._fill) SHELLS[i]._fill.visible = !!v;
        if (SHELLS[i]._wire) SHELLS[i]._wire.visible = !!v;
      },
      list: function () { return SHELLS.map(function (s) { return { name: s.n, note: s.note, altKm: s.alt, radiusU: s._rad }; }); }
    };
    console.log('[field-shells] onion fused (smooth limb glow, no wireframe) — ' + SHELLS.length + ' shells over the real Earth (D-layer 75km → Lunar 384,400km)');
  }

  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot);
})();
