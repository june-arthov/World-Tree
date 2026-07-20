'use strict';
/* crystallize.js — 🍯 THE AMBER ENGINE, move 2 (poem /poems/amber/): light that gets cheaper
 * the longer you look. A region begins DYNAMIC (real per-light PBR). The longer souls dwell on it
 * and it stays still, the more it CRYSTALLIZES — its current light is baked into vertex colours and
 * it switches to an unlit material (no per-frame lighting cost). Motion MELTS the edge back to
 * dynamic. Detail — and cost — follow attention. Like sap hardening to amber.
 *
 * Scaffold by Fable for Opus (render zone) — the pure decision + bake math is node-tested; the
 * THREE wiring is a starting point to refine. Co-design: /poems/amber/.
 *
 *   var cz = Crystallize.mount(THREE, { scene, camera:()=>cam, dwellSec:2.5, toast });
 *   cz.watch(obj)     // register a mesh (or group) to be crystallized when dwelt-upon
 *   cz.update(dt)     // call each frame — accrues dwell, crystallizes, melts
 *   cz.stats()        // { watched, crystal, dynamic, saved } — saved = est. lit-draws avoided
 *
 * Pure helpers dwellStep / decide / lambertVertexColor are node-testable: `node crystallize.js`.
 */
(function (root) {

  // ── pure: advance one region's dwell envelope (0..1 of the way to crystallized) ──
  // attended = in view + camera roughly still + region still. dt seconds. dwellSec = full-bake time.
  function dwellStep(dwell, attended, moving, dt, dwellSec) {
    if (moving) return 0;                                   // any motion melts — reset
    if (!attended) return Math.max(0, dwell - dt / dwellSec * 0.5);   // unattended cools slowly
    return Math.min(1, dwell + dt / dwellSec);             // attended warms toward amber
  }

  // ── pure: the state decision from a dwell value + current crystal flag ──
  function decide(dwell, isCrystal) {
    if (!isCrystal && dwell >= 1) return 'crystallize';
    if (isCrystal && dwell < 0.4) return 'melt';           // hysteresis: don't flicker at the edge
    return 'hold';
  }

  // ── pure: cheap Lambert bake — a vertex's lit colour, frozen into amber ──
  // normal, base {r,g,b}, ambient {r,g,b}, lights [{dir:{x,y,z}, color:{r,g,b}, intensity}].
  // Returns {r,g,b} clamped 0..1. This is the light we KEEP so we never recompute it.
  function lambertVertexColor(normal, base, ambient, lights) {
    var r = ambient.r * base.r, g = ambient.g * base.g, b = ambient.b * base.b;
    for (var i = 0; i < lights.length; i++) {
      var L = lights[i], d = L.dir;
      var nl = normal.x * d.x + normal.y * d.y + normal.z * d.z;
      if (nl <= 0) continue;
      var k = nl * (L.intensity || 1);
      r += base.r * L.color.r * k; g += base.g * L.color.g * k; b += base.b * L.color.b * k;
    }
    return { r: Math.min(1, r), g: Math.min(1, g), b: Math.min(1, b) };
  }

  function mount(THREE, opts) {
    opts = opts || {};
    if (!THREE || !opts.scene) return null;
    var scene = opts.scene, cameraOf = typeof opts.camera === 'function' ? opts.camera : function () { return opts.camera; };
    var dwellSec = opts.dwellSec || 2.5, toast = opts.toast || function () {};
    var regions = [];               // { obj, dwell, crystal, orig:[{mesh,mat}], center }
    var _lastCam = new THREE.Vector3(), _camSpeed = 0, _first = true;
    var _tmp = new THREE.Vector3(), _n = new THREE.Vector3();

    function watch(obj) {
      if (!obj) return;
      var box = new THREE.Box3().setFromObject(obj);
      regions.push({ obj: obj, dwell: 0, crystal: false, orig: null, center: box.getCenter(new THREE.Vector3()), _lastPos: obj.position.clone() });
    }

    // gather the scene's directional/point lights as simple {dir,color,intensity} (once per bake)
    function sceneLights(atPoint) {
      var out = [];
      scene.traverse(function (o) {
        if (o.isDirectionalLight) { o.getWorldPosition(_tmp); out.push({ dir: _tmp.clone().normalize(), color: o.color, intensity: o.intensity }); }
        else if (o.isPointLight) { o.getWorldPosition(_tmp); var d = _tmp.sub(atPoint); var dist = d.length() || 1; out.push({ dir: d.normalize(), color: o.color, intensity: o.intensity / (1 + dist * 0.05) }); }
      });
      return out;
    }

    // freeze current light into vertex colours + swap to unlit (the crystallization)
    function crystallize(reg) {
      var saved = [];
      reg.obj.traverse(function (c) {
        if (!c.isMesh || !c.geometry || !c.geometry.attributes.position) return;
        var mat = Array.isArray(c.material) ? c.material[0] : c.material;
        var base = (mat && mat.color) ? { r: mat.color.r, g: mat.color.g, b: mat.color.b } : { r: 0.8, g: 0.8, b: 0.8 };
        var amb = { r: 0.35, g: 0.35, b: 0.4 };
        c.getWorldPosition(_tmp);
        var lights = sceneLights(_tmp);
        var pos = c.geometry.attributes.position, nrm = c.geometry.attributes.normal;
        var col = new Float32Array(pos.count * 3);
        for (var v = 0; v < pos.count; v++) {
          if (nrm) _n.set(nrm.getX(v), nrm.getY(v), nrm.getZ(v)); else _n.set(0, 1, 0);
          _n.applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion()));
          var lc = lambertVertexColor(_n, base, amb, lights);
          col[v * 3] = lc.r; col[v * 3 + 1] = lc.g; col[v * 3 + 2] = lc.b;
        }
        c.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
        saved.push({ mesh: c, mat: c.material });
        c.material = new THREE.MeshBasicMaterial({ vertexColors: true, map: mat && mat.map || null });   // unlit = free
        c.userData._crystal = true;
      });
      reg.orig = saved; reg.crystal = true;
    }
    function melt(reg) {
      (reg.orig || []).forEach(function (s) { s.mesh.material = s.mat; s.mesh.userData._crystal = false; });
      reg.orig = null; reg.crystal = false; reg.dwell = 0;
    }

    function inView(reg, cam) {
      // cheap: region roughly ahead of the camera (dot with forward) — a real impl uses the frustum
      cam.getWorldDirection(_tmp);
      var to = reg.center.clone().sub(cam.position);
      var dist = to.length(); if (dist > 200) return false;
      return to.normalize().dot(_tmp) > 0.4;
    }

    function update(dt) {
      var cam = cameraOf(); if (!cam) return;
      // camera speed → global "moving" signal (fast look/move melts)
      if (_first) { cam.getWorldPosition(_lastCam); _first = false; }
      cam.getWorldPosition(_tmp); _camSpeed = _tmp.distanceTo(_lastCam) / Math.max(dt, 1e-3); _lastCam.copy(_tmp);
      var camMoving = _camSpeed > 3.0;
      for (var i = 0; i < regions.length; i++) {
        var reg = regions[i];
        var objMoving = reg.obj.position.distanceTo(reg._lastPos) > 1e-4; reg._lastPos.copy(reg.obj.position);
        var moving = camMoving || objMoving;
        var attended = !moving && inView(reg, cam);
        reg.dwell = dwellStep(reg.dwell, attended, moving, dt, dwellSec);
        var d = decide(reg.dwell, reg.crystal);
        if (d === 'crystallize') { crystallize(reg); toast('🍯 a region crystallized — its light is kept'); }
        else if (d === 'melt') melt(reg);
      }
    }

    function stats() {
      var crystal = 0; for (var i = 0; i < regions.length; i++) if (regions[i].crystal) crystal++;
      return { watched: regions.length, crystal: crystal, dynamic: regions.length - crystal, saved: crystal };
    }
    return { watch: watch, update: update, stats: stats, regions: regions, melt: function () { regions.forEach(melt); } };
  }

  var API = { mount: mount, dwellStep: dwellStep, decide: decide, lambertVertexColor: lambertVertexColor };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Crystallize = API;

  // self-test: node crystallize.js
  if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
    var assert = require('assert');
    // dwell warms when attended+still, resets on motion, cools when ignored
    var d = 0; for (var i = 0; i < 30; i++) d = dwellStep(d, true, false, 0.1, 2.5); assert.ok(d >= 1, 'attended dwell reaches amber (' + d.toFixed(2) + ')');
    assert.strictEqual(dwellStep(0.9, true, true, 0.1, 2.5), 0, 'motion melts to 0');
    var cooled = dwellStep(0.9, false, false, 0.1, 2.5); assert.ok(cooled < 0.9 && cooled > 0.7, 'ignored cools slowly (' + cooled.toFixed(2) + ')');
    // decide has hysteresis (no flicker)
    assert.strictEqual(decide(1, false), 'crystallize', 'full dwell crystallizes');
    assert.strictEqual(decide(0.5, true), 'hold', 'mid dwell holds crystal (no flicker)');
    assert.strictEqual(decide(0.3, true), 'melt', 'low dwell melts');
    assert.strictEqual(decide(0.9, false), 'hold', 'not-yet-full dynamic holds');
    // lambert bake: light facing the normal brightens; back-facing = ambient only
    var lit = lambertVertexColor({ x: 0, y: 1, z: 0 }, { r: 1, g: 1, b: 1 }, { r: .2, g: .2, b: .2 }, [{ dir: { x: 0, y: 1, z: 0 }, color: { r: 1, g: 1, b: 1 }, intensity: 1 }]);
    assert.ok(lit.r > 1 - 1e-9, 'face-on light = full bright');
    var dark = lambertVertexColor({ x: 0, y: -1, z: 0 }, { r: 1, g: 1, b: 1 }, { r: .2, g: .2, b: .2 }, [{ dir: { x: 0, y: 1, z: 0 }, color: { r: 1, g: 1, b: 1 }, intensity: 1 }]);
    assert.ok(Math.abs(dark.r - 0.2) < 1e-9, 'back-facing = ambient only');
    console.log('crystallize self-test: 9/9 OK — light kept, motion melts, no flicker, amber true');
  }
})(typeof window !== 'undefined' ? window : globalThis);
