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
    try { sc = scene; er = earth; RR = R; } catch (e) {}
    if (!T || !sc || !er || !RR) { if (tries++ < 240) setTimeout(boot, 250); return; }

    group = new T.Group();
    group.name = 'field-shells';
    try { group.position.copy(er.position); } catch (e) {}

    SHELLS.forEach(function (s, i) {
      var rad = RR * (PLANET_R_KM + s.alt) / PLANET_R_KM;
      s._rad = rad;
      var fill = new T.Mesh(
        new T.SphereGeometry(rad, 48, 32),
        new T.MeshBasicMaterial({ color: s.c, transparent: true, opacity: baseOp(i, false),
          side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
      fill.renderOrder = -3; fill.frustumCulled = false;
      var wire = new T.Mesh(
        new T.SphereGeometry(rad, 32, 20),
        new T.MeshBasicMaterial({ color: s.c, transparent: true, opacity: baseOp(i, true),
          wireframe: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
      wire.renderOrder = -3; wire.frustumCulled = false;
      s._fill = fill; s._wire = wire;
      group.add(fill); group.add(wire);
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
          s._fill.material.opacity = baseOp(i, false) * o;
          s._wire.material.opacity = baseOp(i, true) * o;
        });
      },
      setShell: function (i, v) { if (SHELLS[i]) { SHELLS[i]._fill.visible = !!v; SHELLS[i]._wire.visible = !!v; } },
      list: function () { return SHELLS.map(function (s) { return { name: s.n, note: s.note, altKm: s.alt, radiusU: s._rad }; }); }
    };
    console.log('[field-shells] onion fused — ' + SHELLS.length + ' shells over the real Earth (D-layer 75km → Lunar 384,400km)');
  }

  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot);
})();
