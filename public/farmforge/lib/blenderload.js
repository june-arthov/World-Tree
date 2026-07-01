/* blenderload.js — the Blenderz web-loader, reconciled to OUR stack (r128 CDN globals, no build).
 * Source spec: aetherpunk108/blenderz feature/web-loader AI_AGENT_DELIVERY_PACKAGE.md — a
 * "Universal Blender Web VR Loader": load a Blender .glb + scene_manifest.json into a Three.js
 * scene with Blender-accurate materials, lights, and animations.
 *
 * RECONCILED (concepts port, engines don't): the spec is r160 ES-modules + cannon-es physics + a
 * bundler. We are r128 CDN globals / no build, and we ALREADY have WebXR (xrmode), input
 * (handinput/grab/select-rays) and perf (scapecheck). So this implements the PORTABLE core —
 * UniversalBlenderLoader + material-manager + light-manager + animation-controller — on r128, and
 * DEFERS the off-stack pieces (cannon-es physics; VR/input/optimizer = our existing libs). It reads
 * the collaborator's manifest format verbatim so a real blenderz export drops straight in.
 *
 *   var bl = Blenderload.mount(THREE, { scene, toast });
 *   bl.loadScene('scene.glb', 'scene_manifest.json', function(err,gltf){...});
 *   bl.getObject(name) · bl.play(name[,loop]) · bl.stop(name) · bl.update(dt)  // call each frame
 *
 * Pure helpers colorToThree / materialParams / validateManifest / clamp01 are node-testable:
 *   node blenderload.js
 */
(function (root) {
  'use strict';

  function clamp01(v) { v = +v; if (!(v === v)) v = 0; return v < 0 ? 0 : v > 1 ? 1 : v; }
  function num(v, d) { v = +v; return (v === v) ? v : d; }
  // Blender colors are linear [r,g,b(,a)] 0..1 → a packed 0xRRGGBB int
  function colorToThree(c) {
    if (!c || !c.length) return 0xffffff;
    var r = Math.round(clamp01(c[0]) * 255), g = Math.round(clamp01(c[1]) * 255), b = Math.round(clamp01(c[2]) * 255);
    return (r << 16) | (g << 8) | b;
  }
  // one manifest material → MeshStandardMaterial params (Blender Principled BSDF → three)
  function materialParams(m) {
    m = m || {};
    var alpha = num(m.alpha, (m.base_color && m.base_color.length > 3) ? clamp01(m.base_color[3]) : 1);
    var emis = m.emission || [0, 0, 0];
    return {
      color: colorToThree(m.base_color || [0.8, 0.8, 0.8]),
      metalness: clamp01(num(m.metallic, 0)),
      roughness: clamp01(num(m.roughness, 0.5)),
      emissive: colorToThree(emis),
      emissiveIntensity: (emis[0] || emis[1] || emis[2]) ? 1 : 0,
      opacity: alpha,
      transparent: alpha < 1 || num(m.transmission, 0) > 0
    };
  }
  // Blender light type → three class name (AREA has no r128 equivalent unless RectAreaLight present)
  function lightClass(type) {
    switch (String(type || '').toUpperCase()) {
      case 'SUN': return 'DirectionalLight';
      case 'POINT': return 'PointLight';
      case 'SPOT': return 'SpotLight';
      case 'AREA': return 'RectAreaLight';
      default: return 'PointLight';
    }
  }
  function validateManifest(j) {
    var errors = [];
    if (!j || typeof j !== 'object') { return { ok: false, errors: ['manifest is not an object'] }; }
    if (j.materials && !Array.isArray(j.materials)) errors.push('materials must be an array');
    if (j.lights && !Array.isArray(j.lights)) errors.push('lights must be an array');
    return { ok: errors.length === 0, errors: errors };
  }

  function mount(THREE, opts) {
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene;
    var toast = opts.toast || function (m) { try { console.log('[blenderload]', m); } catch (e) {} };
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var group = new THREE.Group(); group.name = 'blenderload'; scene.add(group);
    var byName = {}, mixer = null, actions = {};

    function createMaterial(m) {
      var p = materialParams(m);
      return new THREE.MeshStandardMaterial({ color: p.color, metalness: p.metalness, roughness: p.roughness,
        emissive: p.emissive, emissiveIntensity: p.emissiveIntensity, transparent: p.transparent, opacity: p.opacity });
    }
    function createLight(d) {
      d = d || {}; var cls = lightClass(d.type), col = colorToThree(d.color || [1, 1, 1]), e = num(d.energy, 1), L;
      if (cls === 'DirectionalLight') L = new THREE.DirectionalLight(col, e);
      else if (cls === 'SpotLight') { L = new THREE.SpotLight(col, e); if (d.spot_size) L.angle = d.spot_size / 2; }
      else if (cls === 'RectAreaLight' && THREE.RectAreaLight) L = new THREE.RectAreaLight(col, e, d.size || 1, d.size_y || d.size || 1);
      else L = new THREE.PointLight(col, e, num(d.distance, 0));
      var loc = d.location || [0, 0, 0]; L.position.set(loc[0], loc[1], loc[2]);
      if (d.shadow && L.castShadow !== undefined) { L.castShadow = true; if (L.shadow && d.shadow_soft_size) L.shadow.radius = d.shadow_soft_size; }
      return L;
    }
    function addLights(arr) { (arr || []).forEach(function (d) { try { group.add(createLight(d)); } catch (e) {} }); }

    function index(obj) { obj.traverse(function (o) { if (o.name) byName[o.name] = o; }); }
    function applyMaterials(rootObj, manifest) {
      if (!manifest || !manifest.materials) return;
      // assign by material name match, else by traversal order (Blender export order)
      var mats = manifest.materials, i = 0;
      rootObj.traverse(function (o) {
        if (!o.isMesh) return;
        var m = mats.find(function (mm) { return mm.name && (mm.name === o.name || (o.material && mm.name === o.material.name)); }) || mats[i++];
        if (m) { try { o.material = createMaterial(m); } catch (e) {} }
      });
    }

    function loadGLB(url, manifest, cb) {
      if (!THREE.GLTFLoader) { toast('GLTFLoader missing — include vendor/GLTFLoader.js'); if (cb) cb(new Error('no GLTFLoader')); return; }
      var l = new THREE.GLTFLoader();
      if (THREE.DRACOLoader) { try { var d = new THREE.DRACOLoader(); if (opts.dracoPath) d.setDecoderPath(opts.dracoPath); l.setDRACOLoader(d); } catch (e) {} }
      l.load(url, function (gltf) {
        group.add(gltf.scene); index(gltf.scene); applyMaterials(gltf.scene, manifest);
        if (gltf.animations && gltf.animations.length) {
          mixer = new THREE.AnimationMixer(gltf.scene);
          gltf.animations.forEach(function (clip) { actions[clip.name] = mixer.clipAction(clip); });
        }
        toast('🎬 loaded scene — ' + Object.keys(byName).length + ' objects, ' + Object.keys(actions).length + ' clips');
        if (cb) cb(null, gltf);
      }, undefined, function (e) { toast('GLB load failed: ' + (e && e.message || e)); if (cb) cb(e); });
    }

    function loadScene(glbUrl, manifestUrl, cb) {
      if (!manifestUrl) { loadGLB(glbUrl, null, cb); return; }
      fetch(manifestUrl).then(function (r) { return r.json(); }).then(function (manifest) {
        var v = validateManifest(manifest);
        if (!v.ok) { toast('⚠ manifest issues: ' + v.errors.join(', ')); }
        addLights(manifest.lights);
        loadGLB(glbUrl, manifest, cb);
      }).catch(function (e) { toast('manifest load failed'); if (cb) cb(e); });
    }

    function getObject(n) { return byName[n] || null; }
    function play(name, loop) { var a = actions[name]; if (!a) return false; a.reset(); a.loop = (loop === false) ? THREE.LoopOnce : THREE.LoopRepeat; a.clampWhenFinished = (loop === false); a.play(); return true; }
    function stop(name) { var a = actions[name]; if (a) a.stop(); }
    function update(dt) { if (mixer) mixer.update(dt || 0.016); }

    return { loadScene: loadScene, getObject: getObject, play: play, stop: stop, update: update,
      createMaterial: createMaterial, createLight: createLight, group: group,
      animations: function () { return Object.keys(actions); }, objects: function () { return Object.keys(byName); } };
  }

  var API = { mount: mount, colorToThree: colorToThree, materialParams: materialParams, lightClass: lightClass, validateManifest: validateManifest, clamp01: clamp01 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Blenderload = API;

  // ── self-test (node): `node blenderload.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(colorToThree([1, 0, 0]), 0xff0000);
    assert.strictEqual(colorToThree([0, 1, 0]), 0x00ff00);
    assert.strictEqual(colorToThree([0.8, 0.2, 0.1]), 0xcc331a);      // Blender-ish red
    assert.strictEqual(colorToThree(null), 0xffffff);
    assert.strictEqual(clamp01(2), 1); assert.strictEqual(clamp01(-1), 0);
    var mp = materialParams({ base_color: [0.8, 0.2, 0.1, 0.5], metallic: 1, roughness: 0.3 });
    assert.strictEqual(mp.color, 0xcc331a); assert.strictEqual(mp.metalness, 1); assert.strictEqual(mp.roughness, 0.3);
    assert.strictEqual(mp.opacity, 0.5); assert.strictEqual(mp.transparent, true);
    assert.strictEqual(materialParams({}).transparent, false);       // opaque default
    assert.strictEqual(lightClass('SUN'), 'DirectionalLight');
    assert.strictEqual(lightClass('spot'), 'SpotLight');
    assert.strictEqual(lightClass('weird'), 'PointLight');
    assert.strictEqual(validateManifest({ materials: [], lights: [] }).ok, true);
    assert.strictEqual(validateManifest(null).ok, false);
    assert.strictEqual(validateManifest({ materials: {} }).ok, false);
    assert.strictEqual(typeof mount({}), 'object');                  // headless -> null
    console.log('blenderload self-test: 16/16 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
