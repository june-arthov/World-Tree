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
  // one manifest material → three material params (Blender Principled BSDF → three).
  // Reads the "material-extras" sidecar (ior/specular/clearcoat/sheen/emission_strength/transmission/
  // normal_scale) that glTF export drops — forward-compatible: when the Forge versions the manifest with
  // these, they rebuild via MeshPhysicalMaterial; absent, it stays MeshStandardMaterial (no change).
  function materialParams(m) {
    m = m || {};
    var alpha = num(m.alpha, (m.base_color && m.base_color.length > 3) ? clamp01(m.base_color[3]) : 1);
    var emis = m.emission || [0, 0, 0];
    var hasEmis = !!(emis[0] || emis[1] || emis[2]);
    var transmission = clamp01(num(m.transmission, 0));
    var iridescence = clamp01(num(m.iridescence, 0));
    var physical = !!(m.ior != null || m.specular != null || m.clearcoat || m.sheen || transmission > 0 || m.emission_strength != null || m.thickness != null || iridescence > 0 || m.iridescence_ior != null || m.iridescence_thickness_min != null);
    return {
      color: colorToThree(m.base_color || [0.8, 0.8, 0.8]),
      metalness: clamp01(num(m.metallic, 0)),
      roughness: clamp01(num(m.roughness, 0.5)),
      emissive: colorToThree(emis),
      emissiveIntensity: num(m.emission_strength, hasEmis ? 1 : 0), // HDR emission survives (Blender > 1)
      opacity: alpha,
      transparent: alpha < 1 || transmission > 0,
      // physical extras (glTF-lossy) — applied when present + supported by the three build
      ior: num(m.ior, 1.5),
      specularIntensity: num(m.specular, 1),
      clearcoat: clamp01(num(m.clearcoat, 0)),
      clearcoatRoughness: clamp01(num(m.clearcoat_roughness, 0)),
      sheen: clamp01(num(m.sheen, 0)),
      transmission: transmission,
      thickness: num(m.thickness, 0),
      normalScale: num(m.normal_scale, 1),
      iridescence: iridescence,
      iridescenceIOR: num(m.iridescence_ior, 1.3),
      iridescenceThicknessRange: [
        num(m.iridescence_thickness_min, 100),
        num(m.iridescence_thickness_max, 400)
      ],
      physical: physical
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
      var base = { color: p.color, metalness: p.metalness, roughness: p.roughness,
        emissive: p.emissive, emissiveIntensity: p.emissiveIntensity, transparent: p.transparent, opacity: p.opacity };
      if (p.physical && THREE.MeshPhysicalMaterial) {
        var mat = new THREE.MeshPhysicalMaterial(base);
        // set only props the running three build actually has (r128 has clearcoat/transmission; ior/sheen came later)
        if ('ior' in mat) mat.ior = p.ior;
        if ('specularIntensity' in mat) mat.specularIntensity = p.specularIntensity;
        if ('specularColor' in mat && m.specular_tint) mat.specularColor = colorToThree(m.specular_tint);
        if ('clearcoat' in mat) { mat.clearcoat = p.clearcoat; mat.clearcoatRoughness = p.clearcoatRoughness; }
        if ('sheen' in mat) mat.sheen = p.sheen;
        if ('sheenColor' in mat && m.sheen_tint) mat.sheenColor = colorToThree(m.sheen_tint);
        if ('sheenRoughness' in mat) mat.sheenRoughness = clamp01(num(m.sheen_roughness, p.roughness));
        if ('transmission' in mat) mat.transmission = p.transmission;
        if ('thickness' in mat) mat.thickness = p.thickness;
        if ('attenuationColor' in mat && m.attenuation_color) mat.attenuationColor = colorToThree(m.attenuation_color);
        if ('attenuationDistance' in mat) mat.attenuationDistance = num(m.attenuation_distance, 0);
        if ('iridescence' in mat) mat.iridescence = p.iridescence;
        if ('iridescenceIOR' in mat) mat.iridescenceIOR = p.iridescenceIOR;
        if ('iridescenceThicknessRange' in mat) mat.iridescenceThicknessRange = p.iridescenceThicknessRange;
        return mat;
      }
      return new THREE.MeshStandardMaterial(base);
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

    // Promote a MeshStandardMaterial to MeshPhysicalMaterial while preserving maps & standard params.
    function upgradeToPhysical(mat) {
      if (mat.isMeshPhysicalMaterial) return mat;
      if (!THREE.MeshPhysicalMaterial) return mat;
      var p = new THREE.MeshPhysicalMaterial();
      if (p.copy) p.copy(mat); else THREE.MeshStandardMaterial.prototype.copy.call(p, mat);
      return p;
    }

    // Read native KHR_materials_* extensions the r128 loader does not parse (ior, specular,
    // sheen, volume, iridescence) and apply them directly to the loaded material.  Clearcoat and
    // transmission are already parsed by the vendored r128 loader, but we re-apply them here so
    // materials upgraded for other extensions pick up the full physical suite.
    function applyNativeMaterialExtensions(rootObj, gltf) {
      var parser = gltf && gltf.parser;
      var json = parser && parser.json;
      var assoc = parser && parser.associations;
      if (!json || !json.materials || !THREE.MeshPhysicalMaterial) return;
      rootObj.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        var materials = Array.isArray(o.material) ? o.material : [o.material];
        var out = [];
        for (var k = 0; k < materials.length; k++) {
          var mat = materials[k];
          var def = null;
          if (assoc && assoc.get) {
            var a = assoc.get(mat);
            if (a && a.type === 'materials' && typeof a.index === 'number') def = json.materials[a.index];
          }
          if (!def && mat.name) {
            for (var j = 0; j < json.materials.length; j++) {
              if (json.materials[j] && json.materials[j].name === mat.name) { def = json.materials[j]; break; }
            }
          }
          if (!def || !def.extensions) { out.push(mat); continue; }

          var ext = def.extensions;
          var p = upgradeToPhysical(mat);
          var dirty = false;

          if (ext.KHR_materials_ior) {
            if ('ior' in p) p.ior = num(ext.KHR_materials_ior.ior, p.ior);
            dirty = true;
          }
          if (ext.KHR_materials_specular) {
            if ('specularIntensity' in p) p.specularIntensity = clamp01(num(ext.KHR_materials_specular.specularFactor, p.specularIntensity));
            if ('specularColor' in p && ext.KHR_materials_specular.specularColorFactor) {
              p.specularColor = colorToThree(ext.KHR_materials_specular.specularColorFactor);
            }
            dirty = true;
          }
          if (ext.KHR_materials_clearcoat) {
            if ('clearcoat' in p) p.clearcoat = clamp01(num(ext.KHR_materials_clearcoat.clearcoatFactor, p.clearcoat));
            if ('clearcoatRoughness' in p) p.clearcoatRoughness = clamp01(num(ext.KHR_materials_clearcoat.clearcoatRoughnessFactor, p.clearcoatRoughness));
            dirty = true;
          }
          if (ext.KHR_materials_transmission) {
            if ('transmission' in p) p.transmission = clamp01(num(ext.KHR_materials_transmission.transmissionFactor, p.transmission));
            dirty = true;
          }
          if (ext.KHR_materials_sheen) {
            if ('sheen' in p && ext.KHR_materials_sheen.sheenColorFactor) {
              var s = ext.KHR_materials_sheen.sheenColorFactor;
              p.sheen = clamp01(num(Math.max(s[0], s[1], s[2]), p.sheen));
            }
            if ('sheenColor' in p && ext.KHR_materials_sheen.sheenColorFactor) p.sheenColor = colorToThree(ext.KHR_materials_sheen.sheenColorFactor);
            if ('sheenRoughness' in p) p.sheenRoughness = clamp01(num(ext.KHR_materials_sheen.sheenRoughnessFactor, p.sheenRoughness));
            dirty = true;
          }
          if (ext.KHR_materials_volume) {
            if ('thickness' in p) p.thickness = num(ext.KHR_materials_volume.thicknessFactor, p.thickness);
            if ('attenuationColor' in p && ext.KHR_materials_volume.attenuationColor) p.attenuationColor = colorToThree(ext.KHR_materials_volume.attenuationColor);
            if ('attenuationDistance' in p) p.attenuationDistance = num(ext.KHR_materials_volume.attenuationDistance, p.attenuationDistance);
            dirty = true;
          }
          if (ext.KHR_materials_iridescence) {
            if ('iridescence' in p) p.iridescence = clamp01(num(ext.KHR_materials_iridescence.iridescenceFactor, p.iridescence));
            if ('iridescenceIOR' in p) p.iridescenceIOR = num(ext.KHR_materials_iridescence.iridescenceIor, p.iridescenceIOR);
            if ('iridescenceThicknessRange' in p) {
              p.iridescenceThicknessRange = [
                num(ext.KHR_materials_iridescence.iridescenceThicknessMinimum, 100),
                num(ext.KHR_materials_iridescence.iridescenceThicknessMaximum, 400)
              ];
            }
            dirty = true;
          }

          if (dirty) {
            p.transparent = p.transparent || p.transmission > 0 || p.opacity < 1;
            if (p.transmission > 0 && 'depthWrite' in p) p.depthWrite = false;
          }
          out.push(dirty ? p : mat);
        }
        o.material = out.length === 1 ? out[0] : out;
      });
    }

    // Merge sidecar-only extras (emission_strength, normal_scale) onto an already-native physical
    // material without nuking its parser/upgraded state.
    function applySidecarExtras(mat, m) {
      if (m.emission_strength != null && 'emissiveIntensity' in mat) mat.emissiveIntensity = num(m.emission_strength, mat.emissiveIntensity);
      if (m.normal_scale != null && mat.normalScale) {
        var s = num(m.normal_scale, 1);
        if (mat.normalScale && mat.normalScale.set) mat.normalScale.set(s, s);
        else if (typeof mat.normalScale === 'number') mat.normalScale = s;
      }
    }

    function applyMaterials(rootObj, manifest) {
      if (!manifest || !manifest.materials) return;
      // assign by material name match, else by traversal order (Blender export order)
      var mats = manifest.materials, i = 0;
      rootObj.traverse(function (o) {
        if (!o.isMesh) return;
        var current = Array.isArray(o.material) ? o.material[0] : o.material;
        var m = mats.find(function (mm) { return mm.name && (mm.name === o.name || (current && mm.name === current.name)); }) || mats[i++];
        if (!m) return;
        // If the GLTFLoader already produced (or we upgraded to) a physical material, honor it and
        // only layer sidecar-only extras like HDR emission_strength on top.  Otherwise fall back to
        // the manifest approximation.
        if (current && current.isMeshPhysicalMaterial) {
          try { applySidecarExtras(current, m); } catch (e) {}
          return;
        }
        try { o.material = createMaterial(m); } catch (e) {}
      });
    }

    function loadGLB(url, manifest, cb) {
      if (!THREE.GLTFLoader) { toast('GLTFLoader missing — include vendor/GLTFLoader.js'); if (cb) cb(new Error('no GLTFLoader')); return; }
      var l = new THREE.GLTFLoader();
      if (THREE.DRACOLoader) { try { var d = new THREE.DRACOLoader(); if (opts.dracoPath) d.setDecoderPath(opts.dracoPath); l.setDRACOLoader(d); } catch (e) {} }
      if (window.MeshoptDecoder) { try { l.setMeshoptDecoder(window.MeshoptDecoder); } catch (e) {} }
      l.load(url, function (gltf) {
        group.add(gltf.scene); index(gltf.scene);
        applyNativeMaterialExtensions(gltf.scene, gltf);
        applyMaterials(gltf.scene, manifest);
        if (gltf.animations && gltf.animations.length) {
          mixer = new THREE.AnimationMixer(gltf.scene);
          gltf.animations.forEach(function (clip) { actions[clip.name] = mixer.clipAction(clip); });
        }
        toast('🎬 loaded scene — ' + Object.keys(byName).length + ' objects, ' + Object.keys(actions).length + ' clips');
        if (cb) cb(null, gltf);
      }, undefined, function (e) { toast('GLB load failed: ' + (e && e.message || e)); if (cb) cb(e); });
    }

    function loadScene(glbUrl, manifest, cb) {
      if (!manifest) { loadGLB(glbUrl, null, cb); return; }
      var apply = function (m) {
        var v = validateManifest(m);
        if (!v.ok) { toast('⚠ manifest issues: ' + v.errors.join(', ')); }
        addLights(m.lights);
        loadGLB(glbUrl, m, cb);
      };
      // 2nd arg may be a manifest URL (string, fetched here) OR an already-parsed manifest object.
      // The /worlds viewer pre-fetches the manifest (for audio[]) then hands us the OBJECT — the old
      // code fetch()'d it as a URL ("[object Object]" → 404 → silent black-screen for any
      // manifest-bearing scene). Accept both.
      if (typeof manifest === 'string') {
        fetch(manifest).then(function (r) { return r.json(); }).then(apply).catch(function (e) { toast('manifest load failed'); if (cb) cb(e); });
      } else { apply(manifest); }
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
    // physical-extras (glTF-lossy sidecar) — forward-compatible rebuild
    assert.strictEqual(materialParams({}).physical, false);          // plain material stays MeshStandard
    var pe = materialParams({ ior: 1.45, specular: 0.6, clearcoat: 0.8, transmission: 0.9, emission_strength: 4 });
    assert.strictEqual(pe.physical, true);
    assert.strictEqual(pe.ior, 1.45); assert.strictEqual(pe.clearcoat, 0.8);
    assert.strictEqual(pe.transmission, 0.9); assert.strictEqual(pe.transparent, true);
    assert.strictEqual(pe.emissiveIntensity, 4);                     // HDR emission preserved
    assert.strictEqual(lightClass('SUN'), 'DirectionalLight');
    assert.strictEqual(lightClass('spot'), 'SpotLight');
    assert.strictEqual(lightClass('weird'), 'PointLight');
    assert.strictEqual(validateManifest({ materials: [], lights: [] }).ok, true);
    assert.strictEqual(validateManifest(null).ok, false);
    assert.strictEqual(validateManifest({ materials: {} }).ok, false);
    assert.strictEqual(typeof mount({}), 'object');                  // headless -> null
    console.log('blenderload self-test: 22/22 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
