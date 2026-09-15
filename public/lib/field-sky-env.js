/* field-sky-env.js — astronomically-correct sky backdrop + sun HDRI (master's ask, 2026-07-21).
 * Two things, both grounded in astronomy:
 *
 *  1. INFINITE SELF-LIT STAR SPHERE. Real stars have no measurable parallax at solar-system scales —
 *     the celestial sphere sits at "infinity". We realise that by CAMERA-LOCKING the NASA star dome
 *     (+ constellation dome) so it never shifts as you fly cislunar space (the true intent of "scale
 *     it ×10000"), and making it SELF-LIT: material.toneMapped=false (renders at the map's true
 *     brightness, unaffected by exposure/ACES). Because the domes are transparent for distance-
 *     driven fade, they draw in the transparent pass AFTER opaque objects; depthTest stays ON and
 *     depthWrite stays OFF so foreground objects occlude the stars, while the very negative
 *     renderOrder keeps the dome behind other transparents. Literal 1e6-unit geometry is the WRONG
 *     fix — it exceeds the camera far-plane and destroys depth precision.
 *
 *  2. SUN HDRI (image-based lighting). We build a PMREM environment whose bright lobe sits at the
 *     REAL sun direction (the same vector that positions the Sun object + its DirectionalLight), so
 *     Earth's PBR surface catches sunlight from the astronomically-correct side, with a faint cool
 *     starlight fill elsewhere (space has near-zero ambient — earthshine/starlight only).
 *
 *   FieldSkyEnv.mount(THREE, { renderer, scene, getCamera, getSunDir, getDomes,
 *                              sunColor?, sunAngularDeg?, fill? }) -> { refresh, dispose }
 *
 * Works on r128 (classic global THREE) and r168 (module). node-safe stub + a pure dir<->equirect
 * self-test so the sun lands where the maths says it should.
 */
(function (root) {
  'use strict';

  // pure: equirect pixel (u,v in 0..1) -> unit direction, matching three's envMap equirect sampling
  // (sampleUV.x = atan2(z,x)/2π + .5 ; sampleUV.y = asin(y)/π + .5). Exported for the self-test.
  function uvToDir(u, v) {
    var lon = (u - 0.5) * Math.PI * 2, lat = (v - 0.5) * Math.PI;
    var cl = Math.cos(lat);
    return [cl * Math.cos(lon), Math.sin(lat), cl * Math.sin(lon)];
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.FieldSkyEnv = { mount: function () { return { refresh: function () {}, dispose: function () {} }; }, _uvToDir: uvToDir };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldSkyEnv;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var d = uvToDir(0.5, 0.5); assert.ok(Math.abs(d[0] - 1) < 1e-9 && Math.abs(d[1]) < 1e-9 && Math.abs(d[2]) < 1e-9, 'centre → +x');
      var up = uvToDir(0.5, 1); assert.ok(up[1] > 0.999, 'top → +y (up)');
      var dn = uvToDir(0.5, 0); assert.ok(dn[1] < -0.999, 'bottom → -y (down)');
      assert.ok(module.exports.mount(null, {}).dispose, 'headless stub');
      console.log('field-sky-env self-test: 4/4 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    if (!THREE) return { refresh: function () {}, dispose: function () {} };
    var renderer = opts.renderer, scene = opts.scene;
    var getCam = opts.getCamera || function () { return opts.camera; };
    var getSunDir = opts.getSunDir || function () { return opts.sunDir || new THREE.Vector3(1, 0, 0); };
    var getDomes = opts.getDomes || function () { return []; };
    var sunColor = opts.sunColor || [7.0, 6.2, 5.2];        // HDR (>1) so PMREM yields a real sun highlight
    var cosCore = Math.cos((opts.sunAngularDeg || 6) * Math.PI / 180);   // soft sun lobe half-angle
    var fill = (opts.fill != null) ? opts.fill : 0.015;     // faint cool starlight ambient

    // ── 1. self-lit + camera-locked domes (+ distance-driven brightness, bd 8nc) ────────
    var earthR = opts.earthR || 100;                      // Earth radius in scene units (WORLDSCALE)
    var _v = new THREE.Vector3(), _e = new THREE.Vector3(), locked = [], applied = new WeakSet();
    function applyDome(m) {
      if (!m || applied.has(m)) return; applied.add(m);
      try {
        if (m.material) { m.material.toneMapped = false; m.material.depthTest = true; m.material.depthWrite = false; m.material.fog = false; m.material.transparent = true; m.material.needsUpdate = true; }
        m.userData._baseOpacity = (m.material && m.material.opacity != null) ? m.material.opacity : 1;
        m.renderOrder = -1e6; m.frustumCulled = false;
        // camera-lock: recentre on the camera right before this mesh draws, so the star sphere has
        // ZERO parallax — it reads as infinitely far however near the geometric radius is. The domes
        // live inside a GMST-rotated skyGroup, so convert the camera's WORLD position into the
        // parent's LOCAL frame (position-only; the sidereal rotation itself is preserved).
        m.onBeforeRender = function (r, s, cam) { try {
          cam.getWorldPosition(_v);
          // distance-driven sky (light-pollution feel): near Earth its glare mutes the stars; in deep
          // space they blaze. altitude in Earth radii → opacity base×(0.35 … 1) over ~0.02R…2R up.
          var h = _v.distanceTo(_e) / earthR - 1;
          m.material.opacity = m.userData._baseOpacity * (0.35 + 0.65 * Math.max(0, Math.min(1, (h - 0.02) / 2)));
          if (m.parent) m.parent.worldToLocal(_v); m.position.copy(_v); m.updateMatrixWorld(true);
        } catch (e) {} };
        locked.push(m);
      } catch (e) {}
    }
    // domes may load async — poll briefly until present
    var tries = 0, pollT = null;
    (function poll() {
      (getDomes() || []).forEach(applyDome);
      if (locked.length < 1 && tries++ < 40) pollT = setTimeout(poll, 250);
    })();

    // ── 2. sun HDRI environment (PMREM) ────────────────────────────────────────────────
    var pmrem = null, envRT = null, srcTex = null;
    var W = 256, H = 128, data = new Float32Array(W * H * 4);
    function buildEquirect(sun) {
      var sx = sun.x, sy = sun.y, sz = sun.z, l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
      for (var y = 0; y < H; y++) {
        for (var x = 0; x < W; x++) {
          var d = uvToDir((x + 0.5) / W, (y + 0.5) / H);
          var dot = d[0] * sx + d[1] * sy + d[2] * sz;               // alignment with the sun
          var core = dot > cosCore ? (dot - cosCore) / (1 - cosCore) : 0;   // 0..1 sun lobe
          core = core * core;                                         // tighten the falloff
          var i = (y * W + x) * 4;
          data[i] = fill * 0.5 + sunColor[0] * core;                 // faint blue fill + warm sun
          data[i + 1] = fill * 0.7 + sunColor[1] * core;
          data[i + 2] = fill * 1.0 + sunColor[2] * core;
          data[i + 3] = 1;
        }
      }
    }
    function refresh() {
      try {
        var sun = getSunDir(); if (!sun) return;
        buildEquirect(sun);
        if (!srcTex) {
          srcTex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
          if (THREE.SRGBColorSpace !== undefined) srcTex.colorSpace = THREE.LinearSRGBColorSpace;   // HDR light values are linear
          srcTex.magFilter = THREE.LinearFilter; srcTex.minFilter = THREE.LinearFilter;
          srcTex.mapping = THREE.EquirectangularReflectionMapping;
        }
        srcTex.needsUpdate = true;
        if (!pmrem) { pmrem = new THREE.PMREMGenerator(renderer); pmrem.compileEquirectangularShader(); }
        var next = pmrem.fromEquirectangular(srcTex);
        if (envRT) envRT.dispose();
        envRT = next; scene.environment = envRT.texture;
      } catch (e) { /* leave existing lighting intact on any failure */ }
    }
    if (renderer && scene) refresh();

    // ── 3. Sun heat-bloom (bd 8nc, Dr XR / Outer Wilds): the Sun should feel DANGEROUS up close.
    // Bloom strength ramps from its page baseline toward ×2.6 as you approach the Sun disc.
    var getBloom = opts.getBloom || function () { return null; };
    var getSunPos = opts.getSunPos || function () { return null; };
    var heatDist = opts.heatDist || earthR * 10;          // full heat inside this range of the disc
    var _s = new THREE.Vector3(), baseStrength = null, lastWritten = null, heatRaf = 0, _hl = 0;
    function heatTick(t) {
      heatRaf = requestAnimationFrame(heatTick);
      if (t - _hl < 120) return; _hl = t;                 // ~8 Hz is plenty for a slow ramp
      try {
        var bloom = getBloom(), sunP = getSunPos(), cam = getCam();
        if (!bloom || !sunP || !cam) return;
        // adopt-external-changes baseline: if anything else set bloom.strength since our last write
        // (the settings-console slider, tier gating), treat THAT as the new baseline — never fight it.
        if (baseStrength == null || bloom.strength !== lastWritten) baseStrength = bloom.strength;
        cam.getWorldPosition(_v); _s.copy(sunP.isVector3 ? sunP : sunP.position || sunP);
        var d = _v.distanceTo(_s);
        var heat = Math.max(0, Math.min(1, 1 - (d - heatDist) / (heatDist * 5)));   // 0 beyond 6×, 1 inside
        bloom.strength = lastWritten = baseStrength * (1 + 1.6 * heat * heat);
      } catch (e) {}
    }
    if (getBloom() || opts.getBloom) heatRaf = requestAnimationFrame(heatTick);

    var api = {
      refresh: refresh,
      dispose: function () {
        try {
          if (pollT) clearTimeout(pollT);
          if (heatRaf) cancelAnimationFrame(heatRaf);
          var b = getBloom(); if (b && baseStrength != null) b.strength = baseStrength;
          locked.forEach(function (m) { m.onBeforeRender = function () {}; });
          if (envRT) envRT.dispose(); if (pmrem) pmrem.dispose(); if (srcTex) srcTex.dispose();
          if (scene && scene.environment === (envRT && envRT.texture)) scene.environment = null;
        } catch (e) {}
      }
    };
    root.__fieldSkyEnv = api; return api;
  }

  root.FieldSkyEnv = { mount: mount, _uvToDir: uvToDir };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldSkyEnv;
})(typeof window !== 'undefined' ? window : this);
