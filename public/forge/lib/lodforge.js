/* lodforge.js — reinvented Nanite/LOD pipeline for the Forge (WebGL r168).  bd dashboard_v3-ejy
 *
 * WHAT IT REPLACES: the old buildNaniteLOD ran THREE.SimplifyModifier synchronously, twice per
 * mesh, on the main thread. Three defects: (1) it froze the tab on every model load; (2)
 * SimplifyModifier is position-only — it DROPS UVs and skin weights, so textured models lost
 * their mapping and rigged avatars deformed wrong; (3) it regenerated every load and swapped by
 * a hardcoded distance (25/60) that means different pixel coverage on a phone vs a 4K desktop.
 *
 * WHAT THIS IS — an honest, shippable "Nanite-inspired" pipeline on WebGL:
 *   • meshoptimizer WASM simplifier, INDEX-ONLY → every attribute (UV/normal/skin/morph) stays valid.
 *   • runs in a Web Worker → the main thread never stalls; the full-res mesh shows instantly and
 *     coarse levels attach when the worker finishes.
 *   • generated ONCE, cached in IndexedDB keyed by geometry hash → free on every later load.
 *   • levels placed by SCREEN-SPACE PIXEL ERROR (Nanite's core idea): the distance for each level
 *     is derived from its world-space geometric error + the live viewport height + camera FOV, so
 *     the swap happens when the error crosses a pixel budget — correct on any device/resolution.
 *   • fails SAFE: worker error / offline / no-index / tiny mesh → the original full-res mesh, never
 *     a crash and never a broken mesh.
 *   • SkinnedMesh (rigged avatars): LOD by swapping geometry IN PLACE (skeleton/bindMatrix/material
 *     untouched) — index-only simplify keeps skinIndex/skinWeight valid, so rigs deform correctly at
 *     every level. No THREE.LOD wrapper (it would fight the bone-driven transform).
 *
 * True UE5 Nanite (virtual micro-geometry + cluster culling on the GPU) needs compute shaders →
 * the WebGPU meshlet path (program phase P5, bd si9). This is the WebGL reality, done right.
 *
 *   LODForge.init(THREE);
 *   var out = LODForge.build(gltf.scene, { pixelError:1.5 });   // drop-in for the old buildNaniteLOD
 *   // in the render loop (after camera moves):  LODForge.update(camera, renderer);
 */
(function (root) {
  'use strict';

  // ── pure, testable core (no DOM/THREE/Worker) — node self-test exercises these ──────────
  // distance at which a level's on-screen error equals the pixel budget.
  //   k = viewportHeightPx / (2·tan(fov/2))  = pixels-per-world-unit at distance 1
  //   screenErrorPx(d) = worldError · k / d  →  solve = budget  →  d = worldError·k/budget
  function sseDistance(worldError, viewportH, fovDeg, pixelBudget) {
    if (!(worldError > 0) || !(viewportH > 0) || !(pixelBudget > 0)) return 0;
    var k = viewportH / (2 * Math.tan((fovDeg || 55) * Math.PI / 360));
    return (worldError * k) / pixelBudget;
  }
  // fast, allocation-free 32-bit hash of a geometry (strided sample of the bytes + shape) → cache key.
  // full-buffer hashing of multi-MB meshes would itself stall; a strided sample + lengths is plenty
  // to key a cache (a false hit needs two different meshes to match length AND every sampled float).
  function geoHash(posArr, idxArr, salt) {
    var h = 0x811c9dc5 >>> 0;   // FNV-ish seed
    function mix(v) { h ^= v >>> 0; h = Math.imul(h, 0x01000193) >>> 0; }
    mix(posArr.length); mix(idxArr.length); mix((salt | 0) || 0);
    var pstep = Math.max(1, (posArr.length / 512) | 0);
    for (var i = 0; i < posArr.length; i += pstep) { mix((posArr[i] * 4096) | 0); }
    var istep = Math.max(1, (idxArr.length / 512) | 0);
    for (var j = 0; j < idxArr.length; j += istep) { mix(idxArr[j]); }
    return (h >>> 0).toString(36);
  }
  function triCountOf(index, posCount) { return index ? (index.length / 3) : (posCount / 3); }

  if (typeof window === 'undefined') {   // node self-test
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    // SSE: doubling the error doubles the swap distance; halving the budget doubles it.
    var d1 = sseDistance(0.1, 1080, 55, 1.5), d2 = sseDistance(0.2, 1080, 55, 1.5), d3 = sseDistance(0.1, 1080, 55, 0.75);
    A(Math.abs(d2 - 2 * d1) < 1e-6, 'SSE linear in error');
    A(Math.abs(d3 - 2 * d1) < 1e-6, 'SSE inverse in pixel budget');
    A(sseDistance(0, 1080, 55, 1.5) === 0 && sseDistance(0.1, 0, 55, 1.5) === 0, 'SSE guards zeros');
    // hash: stable + sensitive to shape
    var p = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), ix = new Uint32Array([0, 1, 2, 0, 2, 3]);
    A(geoHash(p, ix, 0) === geoHash(p, ix, 0), 'hash stable');
    A(geoHash(p, ix, 0) !== geoHash(p, ix, 1), 'hash salted by level-config');
    A(geoHash(p, ix, 0) !== geoHash(p, new Uint32Array([0, 1, 2]), 0), 'hash sees index length');
    A(triCountOf(ix, 4) === 2, 'triCount from index');
    console.log(ok ? '🟢 LODForge core PASS' : '🔴 LODForge core FAIL');
    module.exports = { sseDistance: sseDistance, geoHash: geoHash, triCountOf: triCountOf };
    return;
  }

  // ── browser runtime ──────────────────────────────────────────────────────────────────
  var THREE = null, worker = null, jobs = {}, jid = 0;
  var DEFAULTS = {
    pixelError: 1.5,          // target screen-space error budget (px) that triggers a level swap
    nearMargin: 1.5,          // a level never swaps in closer than radius·(level+1)·this — so a
                              // near-zero-error simplification can't replace the original point-blank
    minTris: 800,             // meshes below this keep full-res (LOD overhead not worth it)
    levels: [                 // ratio = fraction of tris kept; error = meshopt target (normalized)
      { ratio: 0.5, error: 0.02 },
      { ratio: 0.2, error: 0.06 },
      { ratio: 0.08, error: 0.14 }
    ]
  };
  var CFG = assign({}, DEFAULTS);
  var LEVEL_SALT = 1;         // bump if the level config format changes (invalidates cache)
  var registry = [];          // static meshes: [{ lod, errors:[worldErr…] }] — SSE distance recompute on resize
  var skinnedReg = [];        // skinned meshes: [{ mesh, geos:[…], dists:[…], errors:[…], cur }] — in-place geometry swap
  var _tmpCam = null, _tmpObj = null;   // scratch Vector3 for skinned distance (lazy: THREE is null at module eval)
  var _viewportH = 1080, _fov = 55;   // last known, updated by update()
  var stat = { built: 0, cached: 0, skipped: 0, trisSaved: 0, meshes: 0, skinned: 0 };

  function assign(t, s1, s2) { [s1, s2].forEach(function (s) { if (s) for (var k in s) t[k] = s[k]; }); return t; }

  // ── IndexedDB cache (generate once, reuse forever) ──
  var dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (res) {
      try {
        var rq = indexedDB.open('lodforge', 1);
        rq.onupgradeneeded = function () { try { rq.result.createObjectStore('lods'); } catch (_) {} };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { res(null); };
      } catch (_) { res(null); }
    });
    return dbP;
  }
  function cacheGet(key) {
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) {
        try { var r = d.transaction('lods', 'readonly').objectStore('lods').get(key); r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { res(null); }; }
        catch (_) { res(null); }
      });
    });
  }
  function cachePut(key, val) {
    db().then(function (d) { if (!d) return; try { d.transaction('lods', 'readwrite').objectStore('lods').put(val, key); } catch (_) {} });
  }

  // ── worker orchestration ──
  function ensureWorker() {
    if (worker) return worker;
    try {
      worker = new Worker('/forge/lib/lodforge.worker.js?v=1', { type: 'module' });
      worker.onmessage = function (e) {
        var m = e.data || {}, j = jobs[m.id]; if (!j) return; delete jobs[m.id];
        if (m.error) j.rej(new Error(m.error)); else j.res(m);
      };
      worker.onerror = function () { Object.keys(jobs).forEach(function (id) { jobs[id].rej(new Error('worker error')); delete jobs[id]; }); worker = null; };
    } catch (_) { worker = null; }
    return worker;
  }
  function simplifyAsync(positions, index, targets, radius) {
    var w = ensureWorker();
    if (!w) return Promise.reject(new Error('no worker'));
    var id = ++jid;
    return new Promise(function (res, rej) {
      jobs[id] = { res: res, rej: rej };
      // COPY (do not transfer) the inputs — the main thread still needs positions/index for the mesh.
      w.postMessage({ id: id, positions: positions, index: index, targets: targets, radius: radius });
    });
  }

  // shared simplify pipeline: cache → worker → applyFn(scale, [{ratio,error,index:Uint32Array}]).
  // applyFn differs per mesh kind (static builds LOD levels; skinned swaps geometry in place).
  function eligible(geo) {
    if (!geo || !geo.index || !geo.attributes || !geo.attributes.position) return false;
    return triCountOf(geo.index.array, geo.attributes.position.count) >= CFG.minTris;
  }
  function radiusOf(geo) { if (!geo.boundingSphere) { try { geo.computeBoundingSphere(); } catch (_) {} } return (geo.boundingSphere && geo.boundingSphere.radius) || 1; }
  // swap distance for level i: screen-space-error distance, but never closer than a radius-based
  // floor (so a trivially-simplifiable mesh with ~0 error still shows full-res up close).
  function levelDistance(worldErr, radius, i) {
    return Math.max(sseDistance(worldErr, _viewportH, _fov, CFG.pixelError), radius * (i + 1) * CFG.nearMargin);
  }
  function simplifyGeometry(posArr, idxArr, radius, keyPrefix, applyFn) {
    var key = keyPrefix + geoHash(posArr, idxArr, LEVEL_SALT);
    cacheGet(key).then(function (hit) {
      if (hit && hit.levels) {   // rehydrate stored plain arrays → typed arrays
        stat.cached++;
        applyFn(hit.scale, hit.levels.map(function (L) { return { ratio: L.ratio, error: L.error, index: new Uint32Array(L.index) }; }));
        return;
      }
      return simplifyAsync(posArr, idxArr, CFG.levels, radius).then(function (r) {
        stat.built++;
        cachePut(key, { scale: r.scale, levels: r.levels.map(function (L) { return { ratio: L.ratio, error: L.error, index: Array.from(L.index) }; }) });
        applyFn(r.scale, r.levels);
      });
    }).catch(function () { /* fail safe: original full-res geometry stays, never a crash */ });
  }

  // ── static mesh → THREE.LOD (level 0 = original now; coarser levels attach async) ──
  function buildMesh(mesh) {
    var geo = mesh.geometry;
    if (!eligible(geo)) { stat.skipped++; return null; }
    var radius = radiusOf(geo);
    var lod = new THREE.LOD();
    lod.name = (mesh.name || 'mesh') + ' (LOD)';
    lod.addLevel(mesh, 0);
    var rec = { lod: lod, errors: [], radius: radius };
    registry.push(rec);
    stat.meshes++;
    var idxLen = geo.index.array.length;
    simplifyGeometry(geo.attributes.position.array, geo.index.array, radius, 'g:', function (scale, levels) {
      if (!levels || !levels.length) return;
      levels.forEach(function (L, idx) {
        try {
          var g = geo.clone();                     // shares attribute buffers; only the index differs
          g.setIndex(new THREE.BufferAttribute(L.index, 1));
          var m = mesh.clone(); m.geometry = g; m.userData.__lodLevel = L.ratio;
          var worldErr = (L.error || 0) * (scale || radius);
          rec.errors.push(worldErr);
          lod.addLevel(m, levelDistance(worldErr, radius, idx));
          stat.trisSaved += Math.max(0, (idxLen - L.index.length) / 3) | 0;
        } catch (_) {}
      });
      report();
    });
    return lod;
  }

  // ── skinned mesh → in-place geometry swap by screen-space error. A THREE.LOD wrapper would
  //    fight the bone-driven transform + bindMatrix; instead we keep the SkinnedMesh, its skeleton
  //    and bind untouched, and swap ONLY mesh.geometry. Index-only simplify is skin-safe: the
  //    reduced index references the same vertices, so skinIndex/skinWeight stay valid per vertex. ──
  function buildSkinned(mesh) {
    var geo = mesh.geometry;
    if (!eligible(geo)) { stat.skipped++; return; }
    var radius = radiusOf(geo);
    var rec = { mesh: mesh, geos: [geo], dists: [0], errors: [], cur: 0, radius: radius };
    skinnedReg.push(rec); stat.meshes++; stat.skinned++;
    var idxLen = geo.index.array.length;
    simplifyGeometry(geo.attributes.position.array, geo.index.array, radius, 's:', function (scale, levels) {
      if (!levels || !levels.length) return;
      levels.forEach(function (L, idx) {
        try {
          var g = geo.clone(); g.setIndex(new THREE.BufferAttribute(L.index, 1));   // shares skinIndex/skinWeight buffers
          rec.geos.push(g);
          var worldErr = (L.error || 0) * (scale || radius);
          rec.errors.push(worldErr);
          rec.dists.push(levelDistance(worldErr, radius, idx));
          stat.trisSaved += Math.max(0, (idxLen - L.index.length) / 3) | 0;
        } catch (_) {}
      });
      report();
    });
  }

  // ── public build: drop-in replacement for the old buildNaniteLOD(obj) ──
  function build(obj, o) {
    if (o) CFG = assign(assign({}, DEFAULTS), o);
    if (!THREE || !API.enabled || !obj) return obj;
    try {
      if (obj.isSkinnedMesh) { buildSkinned(obj); return obj; }          // in place — no LOD wrapper
      if (obj.isMesh) { var l = buildMesh(obj); return l || obj; }
      var meshes = [];
      obj.traverse(function (c) { if (c.isMesh) meshes.push(c); });
      meshes.forEach(function (mesh) {
        if (mesh.isSkinnedMesh) { buildSkinned(mesh); return; }           // geometry-swap in place; skeleton untouched
        var parent = mesh.parent; if (!parent) return;
        var lod = buildMesh(mesh); if (!lod) return;
        var p = mesh.position.clone(), q = mesh.quaternion.clone(), s = mesh.scale.clone();
        // every LOD level carries the mesh's original local transform (from clone) — zero them so
        // they align under the LOD, then give the LOD the transform.
        lod.children.forEach(function (lv) { lv.position.set(0, 0, 0); lv.quaternion.identity(); lv.scale.set(1, 1, 1); });
        lod.position.copy(p); lod.quaternion.copy(q); lod.scale.copy(s);
        parent.add(lod);
      });
    } catch (_) {}
    return obj;
  }

  // ── per-frame: pick the level by screen-space error. Recompute distances only when the
  //    viewport height or FOV actually changed (device rotate / resize / fov tween), then let
  //    THREE.LOD do the cheap distance compare. ──
  function update(camera, renderer) {
    if (!THREE || !camera) return;
    if (!_tmpCam) { _tmpCam = new THREE.Vector3(); _tmpObj = new THREE.Vector3(); }
    var h = (renderer && renderer.domElement && renderer.domElement.height) || _viewportH;
    var fov = camera.fov || _fov;
    if (h !== _viewportH || fov !== _fov) {   // viewport/FOV changed → recompute every SSE distance
      _viewportH = h; _fov = fov;
      for (var i = 0; i < registry.length; i++) {
        var rec = registry[i], lv = rec.lod.levels;
        for (var n = 0; n < rec.errors.length && (n + 1) < lv.length; n++) {
          lv[n + 1].distance = levelDistance(rec.errors[n], rec.radius, n);
        }
      }
      for (var s = 0; s < skinnedReg.length; s++) {
        var sr = skinnedReg[s];
        for (var e = 0; e < sr.errors.length && (e + 1) < sr.dists.length; e++) {
          sr.dists[e + 1] = levelDistance(sr.errors[e], sr.radius, e);
        }
      }
    }
    // static: THREE.LOD does the cheap distance compare
    for (var m = 0; m < registry.length; m++) { try { registry[m].lod.update(camera); } catch (_) {} }
    // skinned: pick the coarsest level whose swap distance ≤ camera distance, swap geometry only on change
    camera.getWorldPosition(_tmpCam);
    for (var k = 0; k < skinnedReg.length; k++) {
      var r = skinnedReg[k];
      if (r.dists.length <= 1) continue;
      try {
        r.mesh.getWorldPosition(_tmpObj);
        var d = _tmpObj.distanceTo(_tmpCam);
        var pick = 0;
        for (var j = r.dists.length - 1; j >= 0; j--) { if (d >= r.dists[j]) { pick = j; break; } }
        if (pick !== r.cur && r.geos[pick]) { r.cur = pick; r.mesh.geometry = r.geos[pick]; }
      } catch (_) {}
    }
  }

  // ── telemetry → PerfScope (Dr XR / Percy can perceive the LOD savings) ──
  function report() {
    try { if (root.PerfScope && root.PerfScope.note) root.PerfScope.note('lodforge', stats()); } catch (_) {}
  }
  function stats() { return assign({}, stat); }

  var API = {
    enabled: true,
    init: function (t) { THREE = t || root.THREE; return API; },
    build: build,
    update: update,
    stats: stats,
    config: function (o) { if (o) CFG = assign(assign({}, DEFAULTS), o); return assign({}, CFG); },
    // expose pure core for tests / tools
    __core: { sseDistance: sseDistance, geoHash: geoHash, triCountOf: triCountOf }
  };
  root.LODForge = API;
})(typeof window !== 'undefined' ? window : this);
