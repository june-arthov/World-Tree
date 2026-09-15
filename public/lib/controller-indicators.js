/* controller-indicators.js — VR controller feedback (BOOP #1 quest / the "meeting" north-star).
 * Today a dreamer in VR sees only a bare ray — no sign a press registered, no labels for what each
 * control does. This dresses each XR controller with a row of small indicator dots (trigger · grip ·
 * thumbstick · A/X · B/Y) that GLOW GOLD when pressed (continuous by button value / stick deflection),
 * plus a canvas label under each dot classifying its function. One shared lib; every scape mounts it.
 *
 *   ControllerIndicators.mount(THREE, { renderer, toast, labels }) -> { update(), setLabels() }
 *     labels (optional): { left:{trigger,grip,stick,a,b}, right:{...} } overrides the defaults.
 * Self-creates controllers via renderer.xr.getController(i) (idempotent — safe in scapes that make none).
 * Only visible while renderer.xr.isPresenting. Pure helpers readPad()/classify() are node-testable:
 *   node controller-indicators.js
 * Standard XR gamepad map: buttons[0]=trigger [1]=grip [3]=stick-press [4]=A/X [5]=B/Y; axes[2/3]=stick.
 */
(function (root) {
  'use strict';
  var DIM = 0x2a5a78, HOT = 0xffc078;   // idle dim-cyan -> pressed gold
  var ORDER = ['trigger', 'grip', 'stick', 'a', 'b'];
  var DEFAULTS = {
    left:  { trigger: 'select', grip: 'menu',  stick: 'move',  a: 'X', b: 'Y' },
    right: { trigger: 'grab',   grip: 'grip',  stick: 'turn',  a: 'A', b: 'B' },
  };

  // ── pure: read a normalized 0..1 press value per control from an XR gamepad ──
  function readPad(gp) {
    if (!gp) return null;
    var b = gp.buttons || [], ax = gp.axes || [];
    function v(n) { var x = b[n]; return x ? (x.pressed ? 1 : (x.value || 0)) : 0; }
    var stickX = ax[2] || 0, stickY = ax[3] || 0;
    var stickMag = Math.min(1, Math.max(v(3), Math.abs(stickX), Math.abs(stickY)));
    return { trigger: v(0), grip: v(1), stick: stickMag, a: v(4), b: v(5), stickX: stickX, stickY: stickY };
  }
  // ── pure: the label set for a hand, defaults merged with overrides ──
  function classify(handedness, labels) {
    var base = DEFAULTS[handedness] || DEFAULTS.right;
    var over = (labels && labels[handedness]) || {};
    var out = {};
    for (var i = 0; i < ORDER.length; i++) { var k = ORDER[i]; out[k] = over[k] || base[k]; }
    return out;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    if (!THREE) return null;
    var renderer = opts.renderer, toast = opts.toast || function () {};
    if (!renderer || !renderer.xr) return null;
    var labels = opts.labels || null;

    function makeLabel(text) {
      var cv = document.createElement('canvas'); cv.width = 128; cv.height = 48;
      var g = cv.getContext('2d'); g.fillStyle = 'rgba(6,14,22,0.0)'; g.fillRect(0, 0, 128, 48);
      g.font = 'bold 26px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#bff0ff'; g.fillText(String(text).slice(0, 8), 64, 24);
      var tex = new THREE.CanvasTexture(cv); tex.needsUpdate = true;
      var m = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.010),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      return m;
    }

    // build one indicator rig (row of dots + labels) — attached to a controller
    function buildRig() {
      var g = new THREE.Group();
      g.position.set(0, 0.024, -0.03);          // ride just above/ahead of the controller
      g.rotation.x = -0.5;                        // tilt the panel up toward the dreamer's eyes
      var geo = new THREE.SphereGeometry(0.007, 10, 10);
      var dots = {};
      for (var i = 0; i < ORDER.length; i++) {
        var key = ORDER[i];
        var mat = new THREE.MeshBasicMaterial({ color: DIM, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
        var dot = new THREE.Mesh(geo, mat);
        var x = (i - (ORDER.length - 1) / 2) * 0.02;
        dot.position.set(x, 0, 0);
        g.add(dot); dots[key] = dot;
      }
      g.userData.dots = dots;
      return g;
    }

    var _dim = new THREE.Color(DIM), _hot = new THREE.Color(HOT), _tmp = new THREE.Color();
    var host = opts.parent || opts.scene || null;   // scapes that never add controllers to the graph pass one
    var rigs = [];   // per controller: { ctrl, rig, labelled }
    for (var c = 0; c < 2; c++) {
      var ctrl = renderer.xr.getController(c);
      if (host && !ctrl.parent) host.add(ctrl);      // if orphaned, parent it so the rig renders (idempotent)
      var rig = buildRig(); rig.visible = false; ctrl.add(rig);
      ctrl.addEventListener('connected', function (e) { this.userData.xrIS = e.data; this.userData._needLabels = true; });
      ctrl.addEventListener('disconnected', function () { this.userData.xrIS = null; });
      rigs.push({ ctrl: ctrl, rig: rig, labelled: false });
    }

    function applyLabels(entry, handedness) {
      var set = classify(handedness, labels), dots = entry.rig.userData.dots;
      for (var i = 0; i < ORDER.length; i++) {
        var key = ORDER[i], dot = dots[key];
        if (dot.userData.lbl) { dot.remove(dot.userData.lbl); }
        var lbl = makeLabel(set[key]); lbl.position.set(0, 0.014, 0); dot.add(lbl); dot.userData.lbl = lbl;
      }
      entry.labelled = true;
    }

    var announced = false;
    function update() {
      if (!renderer.xr.isPresenting) { for (var k = 0; k < rigs.length; k++) rigs[k].rig.visible = false; return; }
      for (var i = 0; i < rigs.length; i++) {
        var e = rigs[i], is = e.ctrl.userData.xrIS, gp = is && is.gamepad;
        if (!gp) { e.rig.visible = false; continue; }
        if (!e.labelled || e.ctrl.userData._needLabels) { applyLabels(e, is.handedness || 'right'); e.ctrl.userData._needLabels = false; }
        e.rig.visible = true;
        var pad = readPad(gp), dots = e.rig.userData.dots;
        for (var j = 0; j < ORDER.length; j++) {
          var key = ORDER[j], v = Math.min(1, Math.max(0, pad[key] || 0)), dot = dots[key];
          _tmp.copy(_dim).lerp(_hot, v); dot.material.color.copy(_tmp);
          dot.material.opacity = 0.55 + 0.45 * v;
          dot.scale.setScalar(1 + v * 0.9);
        }
      }
      if (!announced) { announced = true; toast('🎮 controller guides on — press a control to see it glow'); }
    }
    function setLabels(next) { labels = next || labels; for (var i = 0; i < rigs.length; i++) rigs[i].labelled = false; }
    return { update: update, setLabels: setLabels, rigs: rigs };
  }

  var API = { mount: mount, readPad: readPad, classify: classify };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ControllerIndicators = API;

  // ── self-test (node): `node controller-indicators.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var p = readPad({ buttons: [{ pressed: true, value: 1 }, { value: 0.3 }, {}, { value: 0 }, { pressed: false, value: 0 }, {}], axes: [0, 0, 0.5, -0.9] });
    assert.strictEqual(p.trigger, 1, 'trigger pressed=1');
    assert.ok(Math.abs(p.grip - 0.3) < 1e-9, 'grip analog 0.3');
    assert.ok(Math.abs(p.stick - 0.9) < 1e-9, 'stick from axis magnitude 0.9');
    assert.strictEqual(readPad(null), null, 'no gamepad -> null');
    var L = classify('left', { left: { trigger: 'zap' } });
    assert.strictEqual(L.trigger, 'zap', 'override applied');
    assert.strictEqual(L.grip, 'menu', 'default kept');
    assert.strictEqual(classify('right', null).trigger, 'grab', 'right defaults');
    console.log('controller-indicators self-test: 7/7 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
