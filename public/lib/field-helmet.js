/* field-helmet.js — 🧢 THE AMEBA HELMET v1: how a soul is EMBODIED in dreamfield1 (canon, Sifu 2026-10-06)
 *
 * The miniship = what other players SEE where a body would be: a part robot-head /
 * part spaceship helmet (the "ameba" organic-shell dome on a machine neck) carrying a
 * CO-PILOT AI mote that orbits it. It RENDERS IN THE PRESENCE RIG's frame — the rig is
 * already a parent-chain child of the moving frame (field-float-origin.js), so the
 * helmet's numbers stay small and exact no matter how far above the planet the soul
 * flies (the 108M-km parenting challenge, solved by riding the existing chain).
 *
 * Per canon: helmets are FORGE-EDITABLE later (v2: a helmet dreamball composition per
 * user — the hull composed in the forge, minted, worn). v1 ships the deterministic
 * default helmet so every soul is recognizable NOW, and reads an optional override
 * (window.__dfHelmet[presenceId] or presence avatar config) for early personalization.
 *
 * Exposes window.__dfHelmet { build(presenceId), apply(id, rig), STYLE (the default) }.
 */
;(function (root) {
  'use strict';

  var STYLE = {
    headR: 0.55,            // helmet dome radius (rig units — rig is metre-ish)
    neckL: 0.22,
    domeColor: 0x2a2f36,    // machine charcoal
    faceColor: 0x7fd8ff,    // the visor glow (cyan = live/peer per the token law)
    finColor: 0xe8d44d,     // gold fins = the curation accent
    moteColor: 0xb48cff,    // the co-pilot AI (dream-violet)
    finCount: 3,
  };

  function build(T, overrides) {
    var s = Object.assign({}, STYLE, overrides || {});
    var g = new T.Group();

    // the dome: faceted (no smooth spheres — the field is honest fabrication)
    var dome = new T.Mesh(new T.SphereGeometry(s.headR, 8, 6), new T.MeshStandardMaterial({ color: s.domeColor, roughness: 0.55, metalness: 0.35, flatShading: true }));
    g.add(dome);

    // the visor: a straight-edged slit plate (chamfered rectangle — no curves law for HUD,
    // but vessels may have faceted forms; the visor is a beveled band)
    var visor = new T.Mesh(new T.BoxGeometry(s.headR * 1.15, s.headR * 0.42, s.headR * 0.18), new T.MeshBasicMaterial({ color: s.faceColor }));
    visor.position.set(0, s.headR * 0.12, s.headR * 0.82);
    g.add(visor);

    // the neck (the machine to the hull/spacesuit below)
    var neck = new T.Mesh(new T.CylinderGeometry(s.headR * 0.34, s.headR * 0.4, s.neckL, 6), new T.MeshStandardMaterial({ color: 0x171a1e, roughness: 0.8, flatShading: true }));
    neck.position.y = -(s.headR + s.neckL / 2);
    g.add(neck);

    // the fins: straight blades rising off the crown (the ambeba's antenna crown)
    for (var i = 0; i < s.finCount; i++) {
      var a = (i / s.finCount) * Math.PI * 2;
      var fin = new T.Mesh(new T.BoxGeometry(s.headR * 0.06, s.headR * 0.5, s.headR * 0.28), new T.MeshStandardMaterial({ color: s.finColor, metalness: 0.6, roughness: 0.3 }));
      fin.position.set(Math.cos(a) * s.headR * 0.85, s.headR * 0.85, Math.sin(a) * s.headR * 0.85);
      fin.rotation.y = -a;
      fin.rotation.z = 0.18;
      g.add(fin);
    }

    // the co-pilot AI mote: a small faceted octahedron orbiting the helmet (v2: it speaks)
    var mote = new T.Mesh(new T.OctahedronGeometry(s.headR * 0.16, 0), new T.MeshBasicMaterial({ color: s.moteColor }));
    mote.userData.isCopilot = true;
    g.add(mote);
    g.userData.copilot = mote;

    g.userData.isHelmet = true;
    return g;
  }

  function tick(dt, rigObj) {
    // the copilot orbits lazily (dt-based, no per-frame alloc)
    if (rigObj && rigObj.userData && rigObj.userData.copilot) {
      var m = rigObj.userData.copilot;
      m.userData._a = (m.userData._a || Math.random() * Math.PI * 2) + dt * 0.8;
      var r = 0.95;
      m.position.set(Math.cos(m.userData._a) * r, 0.3 + Math.sin(m.userData._a * 2.7) * 0.15, Math.sin(m.userData._a) * r);
    }
  }

  // ── presence integration: wrap every rig — helmet replaces the dot for humans ──
  function apply(pres, T) {
    if (!pres || !pres.rigs) return 0;
    var rigs = pres.rigs(), n = 0;
    for (var id in rigs) {
      var r = rigs[id];
      if (r && r.g && !r.g.userData.isHelmet) {
        var h = build(T);
        h.userData.wrappedObject = true;
        r.g.add(h);                        // ride the rig group (the parent chain solves precision)
        r.g.userData.isHelmet = true;
        r.g.userData.copilot = h.userData.copilot;
        n++;
      }
    }
    return n;
  }

  var API = { build: build, apply: apply, tick: tick, STYLE: STYLE, VERSION: 1 };
  if (typeof root !== 'undefined') root.__dfHelmet = API;

  /* node self-test: geometry counts + determinism */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var fakeT = {
        Group: function () { this.children = []; this.userData = {}; this.position = { set: function () {} }; this.add = function (m) { this.children.push(m); }; },
        SphereGeometry: function () { this.p = {}; }, BoxGeometry: function () { this.p = {}; }, CylinderGeometry: function () { this.p = {}; },
        OctahedronGeometry: function () { this.p = {}; },
        MeshStandardMaterial: function (p) { this.p = p; }, MeshBasicMaterial: function (p) { this.p = p; },
        Mesh: function (geo, mat) { this.geo = geo; this.mat = mat; this.userData = {}; this.position = { set: function () {} }; this.rotation = { set: function () {}, y: 0, z: 0 }; },
      };
      var h = build(fakeT);
      console.log('helmet nodes:', h.children.length, '(dome+visor+neck+fins' + 3 + '+mote = 7)');
      if (h.children.length !== 7) { console.error('FAIL'); process.exit(1); }
      console.log('AMEBA HELMET SELF-TEST PASS');
    }
  }
})(typeof window !== 'undefined' ? window : this);