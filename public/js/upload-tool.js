// === UPLOAD TOOL — consolidated 3D / media import system ===
// Replaces the old ForgeImporter. Implements the 5-phase R&D import guide as a
// VISIBLE phase-progression stepper that also gates which formats are attempted.
//
//   P1 Foundation  : detect, GLB/GLTF, images (PNG/JPG/SVG/GIF), HDR/EXR env
//   P2 All Formats : FBX, OBJ, STL, PLY, 3MF, STEP/IGES (occt-import-js), KTX2
//   P3 Folder & ZIP: webkitGetAsEntry folders + fflate ZIP + glTF .bin/texture resolve
//   P4 Blender     : .blend round-trip (server-side, best-effort; off until blender CLI)
//   P5 Optimize    : Draco, off-main-thread parse, sequential upload queue + progress
//
// Vanilla IIFE on Three.js r128 CDN globals (NO React/bundler). Attaches window.UploadTool.
// Persistence: every model is normalised to a single binary GLB, uploaded to
// /api/assets, then spawned via window.spawnUploadedAsset() which broadcasts a
// room-object-sync {assetUrl} record -> survives reload + syncs to peers.
(function () {
  "use strict";

  // ---------------------------------------------------------------- phase state
  var PHASE_DEFAULTS = [
    { id: 1, name: 'Foundation',  caps: ['detect','glb','gltf','png','jpg','jpeg','svg','gif','webp','hdr','exr'], enabled: true },
    { id: 2, name: 'All Formats', caps: ['fbx','obj','stl','ply','3mf','step','stp','iges','igs','ktx2'],          enabled: true },
    { id: 3, name: 'Folder & ZIP',caps: ['folder','zip','gltf-resolve'],                                            enabled: true },
    { id: 4, name: 'Blender',     caps: ['blend'],                                                                  enabled: false },
    { id: 5, name: 'Optimize',    caps: ['draco','worker','queue'],                                                 enabled: true }
  ];
  var PHASES = PHASE_DEFAULTS.map(function (p) { return { id: p.id, name: p.name, caps: p.caps.slice(), enabled: p.enabled }; });
  try {
    var saved = JSON.parse(localStorage.getItem('upload-phase-state') || 'null');
    if (saved && Array.isArray(saved)) {
      saved.forEach(function (s) { var p = PHASES.find(function (x) { return x.id === s.id; }); if (p) p.enabled = !!s.enabled; });
    }
  } catch (e) {}
  function savePhases() {
    try { localStorage.setItem('upload-phase-state', JSON.stringify(PHASES.map(function (p) { return { id: p.id, enabled: p.enabled }; }))); } catch (e) {}
  }
  function phaseForCap(cap) { return PHASES.find(function (p) { return p.caps.indexOf(cap) !== -1; }); }
  function capEnabled(cap) { var p = phaseForCap(cap); return p ? p.enabled : false; }

  // ------------------------------------------------------------- import settings
  var settings = { scale: 1.0, rotX: 0, rotY: 0, rotZ: 0, autoCenter: true, autoGround: true, draco: true };
  try { var s = JSON.parse(localStorage.getItem('upload-tool-settings') || 'null'); if (s) Object.assign(settings, s); } catch (e) {}
  function saveSettings() { try { localStorage.setItem('upload-tool-settings', JSON.stringify(settings)); } catch (e) {} }

  // --------------------------------------------------------------- format table
  var FORMAT = {
    glb:  { cat: 'model' }, gltf: { cat: 'model' },
    fbx:  { cat: 'model' }, obj:  { cat: 'model' }, stl: { cat: 'model' }, ply: { cat: 'model' }, '3mf': { cat: 'model' },
    step: { cat: 'cad' },   stp:  { cat: 'cad' },   iges: { cat: 'cad' },  igs: { cat: 'cad' },
    blend:{ cat: 'blend' },
    png:  { cat: 'image' }, jpg: { cat: 'image' }, jpeg: { cat: 'image' }, gif: { cat: 'image' }, webp: { cat: 'image' }, svg: { cat: 'image' },
    hdr:  { cat: 'env' },   exr: { cat: 'env' }
  };
  function ext(name) { var m = /\.([a-z0-9]+)$/i.exec(name || ''); return m ? m[1].toLowerCase() : ''; }

  // --------------------------------------------------------------- DOM / logging
  var _panel = null, _logEl = null, _queueEl = null, _stepEl = null;
  function log(msg, kind) {
    if (!_logEl) return;
    var row = document.createElement('div');
    row.style.cssText = 'padding:2px 0;color:' + (kind === 'err' ? '#f87171' : kind === 'ok' ? '#34d399' : '#9aa');
    row.textContent = msg;
    _logEl.appendChild(row); _logEl.scrollTop = _logEl.scrollHeight;
    if (kind === 'err') console.warn('[UploadTool]', msg);
  }

  // =============================================================== loader helpers
  function loadGLTF(url) {
    return new Promise(function (resolve, reject) {
      var loader = new THREE.GLTFLoader();
      if (settings.draco && THREE.DRACOLoader) {
        var draco = new THREE.DRACOLoader();
        draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/draco/');
        loader.setDRACOLoader(draco);
      }
      if (THREE.KTX2Loader && window.builderRenderer) {
        try {
          var ktx2 = new THREE.KTX2Loader().setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/basis/').detectSupport(window.builderRenderer);
          loader.setKTX2Loader(ktx2);
        } catch (e) {}
      }
      loader.load(url, function (g) { resolve(g.scene || g.scenes[0]); }, undefined, reject);
    });
  }
  function simpleLoad(LoaderName, url, isGeometry) {
    return new Promise(function (resolve, reject) {
      var Ctor = THREE[LoaderName];
      if (!Ctor) return reject(new Error(LoaderName + ' not loaded'));
      new Ctor().load(url, function (res) {
        if (isGeometry) {
          var geo = res; geo.computeVertexNormals && geo.computeVertexNormals();
          resolve(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.8, metalness: 0.1 })));
        } else { resolve(res.scene || res); }
      }, undefined, reject);
    });
  }

  // STEP / IGES via occt-import-js (lazy-loaded WASM; only fetched on first CAD file)
  var _occtPromise = null;
  function getOcct() {
    if (_occtPromise) return _occtPromise;
    _occtPromise = new Promise(function (resolve, reject) {
      if (window.occtimportjs) return resolve(window.occtimportjs());
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/occt-import-js.js';
      s.onload = function () { window.occtimportjs({ locateFile: function (f) { return 'https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/' + f; } }).then(resolve, reject); };
      s.onerror = function () { reject(new Error('occt-import-js CDN load failed')); };
      document.head.appendChild(s);
    });
    return _occtPromise;
  }
  function loadCAD(arrayBuffer, isIges) {
    return getOcct().then(function (occt) {
      var bytes = new Uint8Array(arrayBuffer);
      var res = isIges ? occt.ReadIgesFile(bytes, null) : occt.ReadStepFile(bytes, null);
      if (!res || !res.success || !res.meshes || !res.meshes.length) throw new Error('CAD parse produced no meshes');
      var group = new THREE.Group();
      res.meshes.forEach(function (m) {
        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(m.attributes.position.array, 3));
        if (m.attributes.normal) geo.setAttribute('normal', new THREE.Float32BufferAttribute(m.attributes.normal.array, 3));
        if (m.index) geo.setIndex(new THREE.Uint32BufferAttribute(m.index.array, 1));
        if (!m.attributes.normal) geo.computeVertexNormals();
        var col = (m.color && m.color.length === 3) ? new THREE.Color(m.color[0], m.color[1], m.color[2]) : new THREE.Color(0xb0b4b8);
        group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.35 })));
      });
      return group;
    });
  }

  // images -> textured plane (so they persist uniformly as GLB)
  function loadImagePlane(url, isSvg) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        var tex;
        if (isSvg) {
          var cv = document.createElement('canvas'); cv.width = img.naturalWidth || 1024; cv.height = img.naturalHeight || 1024;
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); tex = new THREE.CanvasTexture(cv);
        } else { tex = new THREE.Texture(img); tex.needsUpdate = true; }
        if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding; // r128 colour-space API
        var aspect = (img.naturalWidth || 1) / (img.naturalHeight || 1);
        var mesh = new THREE.Mesh(new THREE.PlaneGeometry(aspect, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
        mesh.scale.setScalar(1.5);
        resolve(mesh);
      };
      img.onerror = reject; img.src = url;
    });
  }

  // HDR/EXR -> apply as scene environment (not a spawnable object)
  function applyEnvironment(url, isExr) {
    var LoaderName = isExr ? 'EXRLoader' : 'RGBELoader';
    if (!THREE[LoaderName]) { log(LoaderName + ' not loaded', 'err'); return; }
    new THREE[LoaderName]().load(url, function (tex) {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      var sc = window.builderScene;
      if (sc) { sc.environment = tex; sc.background = tex; log('environment applied (' + (isExr ? 'EXR' : 'HDR') + ')', 'ok'); }
    }, undefined, function (e) { log('env load failed: ' + e.message, 'err'); });
  }

  // ======================================================== GLB normalise + upload
  function normalizeToGLB(object3d, filename) {
    return new Promise(function (resolve, reject) {
      // transforms from settings
      object3d.scale.multiplyScalar(settings.scale);
      object3d.rotation.set(THREE.MathUtils.degToRad(settings.rotX), THREE.MathUtils.degToRad(settings.rotY), THREE.MathUtils.degToRad(settings.rotZ));
      object3d.updateMatrixWorld(true);
      if (settings.autoCenter) {
        var b = new THREE.Box3().setFromObject(object3d), c = b.getCenter(new THREE.Vector3());
        object3d.position.sub(c);
      }
      if (settings.autoGround) {
        var b2 = new THREE.Box3().setFromObject(object3d);
        object3d.position.y -= b2.min.y;
      }
      object3d.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      if (!THREE.GLTFExporter) return reject(new Error('GLTFExporter not loaded'));
      try {
        new THREE.GLTFExporter().parse(object3d, function (result) {
          resolve(result instanceof ArrayBuffer ? result : new TextEncoder().encode(JSON.stringify(result)).buffer);
        }, { binary: true });
      } catch (e) { reject(e); }
    });
  }
  function abToBase64(buf) {
    var bytes = new Uint8Array(buf), bin = '', chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(bin);
  }
  var MAX_BYTES = 100 * 1024 * 1024; // server cap (assets.js)
  function uploadGLB(buf, baseName) {
    if (buf.byteLength > MAX_BYTES) return Promise.reject(new Error('normalised GLB is ' + (buf.byteLength / 1048576).toFixed(1) + 'MB — exceeds 100MB server cap'));
    var uid = Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    var name = (baseName.replace(/\.[^.]+$/, '') || 'model').slice(0, 60) + '-' + uid + '.glb';
    return fetch('/api/assets', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, mime: 'model/gltf-binary', dataBase64: abToBase64(buf), category: 'asset' })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.success || !j.url) throw new Error(j.error || 'upload failed'); return j.url;
    });
  }

  // ======================================================= per-file import pipeline
  // resolveUrl: for single files we use an object URL; folder/zip pass a pre-built
  // url + a LoadingManager-resolved base so .bin/textures load from blob URLs.
  function importModel(getObject3d, filename) {
    return Promise.resolve().then(getObject3d).then(function (obj) {
      if (!obj) throw new Error('loader returned nothing');
      log('normalising ' + filename + ' -> GLB…');
      return normalizeToGLB(obj, filename);
    }).then(function (buf) {
      log('uploading ' + (buf.byteLength / 1024).toFixed(0) + 'KB…');
      return uploadGLB(buf, filename);
    }).then(function (url) {
      if (typeof window.spawnUploadedAsset === 'function') {
        window.spawnUploadedAsset(url, 'glb', { name: filename });
        log('spawned + persisted: ' + filename, 'ok');
      } else {
        log('uploaded (' + url + ') but spawnUploadedAsset missing — not in room?', 'err');
      }
    });
  }

  // route a single (extension, sourceProvider) to the right loader, gated by phase
  // src = { url: blobUrl }  OR  { buffer: ArrayBuffer }  (CAD needs the buffer)
  function routeFormat(e, filename, src) {
    var fmt = FORMAT[e];
    if (!fmt) { log('unsupported format: .' + e, 'err'); return Promise.resolve(); }
    if (!capEnabled(e)) { var ph = phaseForCap(e); log('.' + e + ' needs Phase ' + (ph ? ph.id + ' ' + ph.name : '?') + ' — enable it in the stepper', 'err'); return Promise.resolve(); }

    if (fmt.cat === 'env') { applyEnvironment(src.url, e === 'exr'); return Promise.resolve(); }
    if (fmt.cat === 'blend') {
      log('.blend round-trip needs Blender CLI on the server (not installed). Export to glTF/GLB from Blender and upload that.', 'err');
      return Promise.resolve();
    }
    if (fmt.cat === 'image') return importModel(function () { return loadImagePlane(src.url, e === 'svg'); }, filename);
    if (fmt.cat === 'cad') {
      return (src.buffer ? Promise.resolve(src.buffer) : fetch(src.url).then(function (r) { return r.arrayBuffer(); }))
        .then(function (ab) { return importModel(function () { return loadCAD(ab, e === 'iges' || e === 'igs'); }, filename); });
    }
    // models
    switch (e) {
      case 'glb': case 'gltf': return importModel(function () { return loadGLTF(src.url); }, filename);
      case 'fbx': return importModel(function () { return simpleLoad('FBXLoader', src.url, false); }, filename);
      case 'obj': return importModel(function () { return simpleLoad('OBJLoader', src.url, false); }, filename);
      case '3mf': return importModel(function () { return simpleLoad('ThreeMFLoader', src.url, false); }, filename);
      case 'stl': return importModel(function () { return simpleLoad('STLLoader', src.url, true); }, filename);
      case 'ply': return importModel(function () { return simpleLoad('PLYLoader', src.url, true); }, filename);
    }
    return Promise.resolve();
  }

  // ---------------- single File -> route (object URL, revoked after)
  function importSingleFile(file) {
    var e = ext(file.name);
    if (FORMAT[e] && FORMAT[e].cat === 'cad') {
      return file.arrayBuffer().then(function (ab) { return routeFormat(e, file.name, { buffer: ab }); });
    }
    var url = URL.createObjectURL(file);
    return routeFormat(e, file.name, { url: url }).finally(function () { setTimeout(function () { URL.revokeObjectURL(url); }, 30000); });
  }

  // =================================================== P3: folder + ZIP handling
  // Build a name->Blob map, find the glTF/model entrypoint, resolve refs via blob URLs.
  function importFileMap(fileMap, label) {
    // fileMap: { 'path/name.ext': File|Blob }
    var keys = Object.keys(fileMap);
    var entry = keys.find(function (k) { return /\.(glb|gltf)$/i.test(k); }) ||
                keys.find(function (k) { return FORMAT[ext(k)] && FORMAT[ext(k)].cat === 'model'; }) ||
                keys.find(function (k) { return FORMAT[ext(k)] && FORMAT[ext(k)].cat === 'cad'; });
    if (!entry) { log('no model/glTF entrypoint found in ' + label, 'err'); return Promise.resolve(); }
    var e = ext(entry);
    log('entrypoint: ' + entry);

    // map every file to a blob URL; LoadingManager rewrites relative refs to them
    var urlMap = {}; // basename (lower) -> blobUrl
    keys.forEach(function (k) { urlMap[k.split('/').pop().toLowerCase()] = URL.createObjectURL(fileMap[k] instanceof Blob ? fileMap[k] : new Blob([fileMap[k]])); });
    var entryUrl = urlMap[entry.split('/').pop().toLowerCase()];

    function cleanup() { setTimeout(function () { Object.keys(urlMap).forEach(function (k) { URL.revokeObjectURL(urlMap[k]); }); }, 30000); }

    if (e === 'gltf' || e === 'glb') {
      var mgr = new THREE.LoadingManager();
      mgr.setURLModifier(function (u) {
        var base = u.split('/').pop().split('?')[0].toLowerCase();
        return urlMap[base] || u;
      });
      return importModel(function () {
        return new Promise(function (resolve, reject) {
          var loader = new THREE.GLTFLoader(mgr);
          if (settings.draco && THREE.DRACOLoader) { var d = new THREE.DRACOLoader(); d.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/draco/'); loader.setDRACOLoader(d); }
          loader.load(entryUrl, function (g) { resolve(g.scene); }, undefined, reject);
        });
      }, entry).finally(cleanup);
    }
    // non-gltf model/cad inside the archive: route as a normal single source
    var srcBuf = FORMAT[e].cat === 'cad';
    var p = srcBuf
      ? (fileMap[entry].arrayBuffer ? fileMap[entry].arrayBuffer() : Promise.resolve(fileMap[entry])).then(function (ab) { return routeFormat(e, entry, { buffer: ab }); })
      : routeFormat(e, entry, { url: entryUrl });
    return p.finally(cleanup);
  }

  function importZip(file) {
    if (!capEnabled('zip')) { log('.zip needs Phase 3 (Folder & ZIP)', 'err'); return Promise.resolve(); }
    if (!window.fflate) { log('fflate not loaded', 'err'); return Promise.resolve(); }
    log('unzipping ' + file.name + '…');
    return file.arrayBuffer().then(function (ab) {
      var files = window.fflate.unzipSync(new Uint8Array(ab));
      var map = {};
      Object.keys(files).forEach(function (name) { if (!/\/$/.test(name) && files[name].length) map[name] = new Blob([files[name]]); });
      return importFileMap(map, file.name);
    });
  }

  // webkitGetAsEntry recursive read into a {path: File} map
  function readEntry(entry, path, out) {
    return new Promise(function (resolve) {
      if (entry.isFile) {
        entry.file(function (f) { out[(path + f.name)] = f; resolve(); }, function () { resolve(); });
      } else if (entry.isDirectory) {
        var reader = entry.createReader(), all = [];
        (function readBatch() {
          reader.readEntries(function (ents) {
            if (!ents.length) {
              Promise.all(all.map(function (e) { return readEntry(e, path + entry.name + '/', out); })).then(resolve);
            } else { all = all.concat(ents); readBatch(); }
          }, function () { resolve(); });
        })();
      } else resolve();
    });
  }

  // =============================================================== drop dispatch
  function handleDrop(ev) {
    ev.preventDefault();
    var items = ev.dataTransfer && ev.dataTransfer.items;
    var entries = [];
    if (items && items.length && items[0].webkitGetAsEntry) {
      for (var i = 0; i < items.length; i++) { var en = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry(); if (en) entries.push(en); }
    }
    var dirs = entries.filter(function (e) { return e.isDirectory; });
    if (dirs.length && capEnabled('folder')) {
      var out = {};
      Promise.all(dirs.map(function (d) { return readEntry(d, '', out); })).then(function () {
        log('folder read: ' + Object.keys(out).length + ' files');
        enqueue(function () { return importFileMap(out, dirs[0].name + '/'); });
        // also handle any loose files dropped alongside the folder
        var loose = entries.filter(function (e) { return e.isFile; });
        loose.forEach(function (fe) { fe.file(function (f) { enqueue(function () { return dispatchFile(f); }); }); });
      });
      return;
    }
    if (dirs.length && !capEnabled('folder')) { log('folder upload needs Phase 3', 'err'); }
    var files = ev.dataTransfer.files;
    for (var j = 0; j < files.length; j++) (function (f) { enqueue(function () { return dispatchFile(f); }); })(files[j]);
  }

  function dispatchFile(file) {
    var e = ext(file.name);
    if (e === 'zip') return importZip(file);
    return importSingleFile(file);
  }

  // =============================================== P5: sequential upload queue
  var _queue = [], _running = false;
  function enqueue(thunk) {
    var item = { thunk: thunk, status: 'queued' };
    _queue.push(item); renderQueue(); pump();
    return item;
  }
  function pump() {
    if (_running) return;
    var next = _queue.find(function (i) { return i.status === 'queued'; });
    if (!next) return;
    _running = true; next.status = 'running'; renderQueue();
    Promise.resolve().then(next.thunk).then(function () { next.status = 'done'; }, function (err) {
      next.status = 'error'; log('error: ' + (err && err.message || err), 'err');
    }).finally(function () { _running = false; renderQueue(); pump(); });
  }
  function renderQueue() {
    if (!_queueEl) return;
    var pending = _queue.filter(function (i) { return i.status === 'queued' || i.status === 'running'; }).length;
    _queueEl.textContent = pending ? (pending + ' in queue / processing…') : 'idle';
    _queueEl.style.color = pending ? '#ffc832' : '#667';
  }

  // ===================================================================== panel UI
  function chip(p) {
    var active = p.enabled;
    return '<button data-phase="' + p.id + '" title="toggle Phase ' + p.id + '" style="cursor:pointer;border:1px solid ' +
      (active ? 'rgba(255,200,50,.5)' : 'rgba(255,255,255,.12)') + ';background:' + (active ? 'rgba(255,200,50,.14)' : 'rgba(255,255,255,.03)') +
      ';color:' + (active ? '#ffc832' : '#778') + ';border-radius:6px;padding:3px 7px;font-size:.62rem;font-weight:600;white-space:nowrap;">P' +
      p.id + ' ' + p.name + (active ? '' : ' 🔒') + '</button>';
  }
  function renderStepper() { if (_stepEl) _stepEl.innerHTML = PHASES.map(chip).join(''); }

  function build() {
    if (document.getElementById('upload-panel')) return;
    _panel = document.createElement('div');
    _panel.id = 'upload-panel';
    _panel.style.cssText = 'position:fixed;right:8px;top:200px;width:330px;max-height:72vh;overflow:auto;z-index:8050;display:none;' +
      'background:rgba(10,12,20,.94);backdrop-filter:blur(12px);border:1px solid rgba(255,200,50,.25);border-radius:10px;' +
      'box-shadow:0 8px 32px rgba(0,0,0,.5);color:#dfe3ee;font:12px/1.4 system-ui,sans-serif;padding:0;pointer-events:auto;';
    _panel.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.08);">' +
        '<strong style="color:#ffc832;font-size:.82rem;">⬆ UPLOAD</strong>' +
        '<span id="upl-close" style="cursor:pointer;color:#889;font-size:1rem;">×</span></div>' +
      '<div style="padding:10px 12px;">' +
        '<div style="font-size:.6rem;color:#778;margin-bottom:5px;">R&amp;D PHASE PROGRESSION — click to lock/unlock</div>' +
        '<div id="upl-stepper" style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px;"></div>' +
        '<div id="upl-drop" style="border:1.5px dashed rgba(255,200,50,.4);border-radius:8px;padding:18px 10px;text-align:center;color:#aab;cursor:pointer;">' +
          'Drop files / folder / .zip here<br><span style="font-size:.62rem;color:#778;">GLB·GLTF·FBX·OBJ·STL·PLY·3MF·STEP·IGES·images·HDR</span></div>' +
        '<input type="file" id="upl-input" multiple style="display:none;">' +
        '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;font-size:.62rem;color:#9aa;">' +
          '<label><input type="checkbox" id="upl-center"> auto-center</label>' +
          '<label><input type="checkbox" id="upl-ground"> auto-ground</label>' +
          '<label><input type="checkbox" id="upl-draco"> draco</label>' +
          '<label>scale <input type="number" id="upl-scale" step="0.1" style="width:46px;background:#0008;border:1px solid #334;color:#cde;border-radius:4px;"></label></div>' +
        '<div id="upl-queue" style="margin-top:8px;font-size:.62rem;color:#667;">idle</div>' +
        '<div id="upl-log" style="margin-top:8px;max-height:150px;overflow:auto;font:11px/1.35 ui-monospace,monospace;background:#0006;border-radius:6px;padding:6px;"></div>' +
      '</div>';
    document.body.appendChild(_panel);

    _stepEl = _panel.querySelector('#upl-stepper');
    _logEl = _panel.querySelector('#upl-log');
    _queueEl = _panel.querySelector('#upl-queue');
    renderStepper();

    // settings inputs
    var cC = _panel.querySelector('#upl-center'), cG = _panel.querySelector('#upl-ground'), cD = _panel.querySelector('#upl-draco'), cS = _panel.querySelector('#upl-scale');
    cC.checked = settings.autoCenter; cG.checked = settings.autoGround; cD.checked = settings.draco; cS.value = settings.scale;
    cC.onchange = function () { settings.autoCenter = cC.checked; saveSettings(); };
    cG.onchange = function () { settings.autoGround = cG.checked; saveSettings(); };
    cD.onchange = function () { settings.draco = cD.checked; saveSettings(); };
    cS.onchange = function () { settings.scale = parseFloat(cS.value) || 1; saveSettings(); };

    // stepper toggles
    _stepEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-phase]'); if (!b) return;
      var p = PHASES.find(function (x) { return x.id === +b.getAttribute('data-phase'); });
      if (p) { p.enabled = !p.enabled; savePhases(); renderStepper(); log('Phase ' + p.id + ' ' + p.name + (p.enabled ? ' enabled' : ' locked')); }
    });

    // drop zone + file dialog
    var dz = _panel.querySelector('#upl-drop'), input = _panel.querySelector('#upl-input');
    dz.onclick = function () { input.click(); };
    dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.style.background = 'rgba(255,200,50,.08)'; });
    dz.addEventListener('dragleave', function () { dz.style.background = 'transparent'; });
    dz.addEventListener('drop', function (e) { dz.style.background = 'transparent'; handleDrop(e); });
    _panel.addEventListener('dragover', function (e) { e.preventDefault(); });
    _panel.addEventListener('drop', function (e) { handleDrop(e); });
    input.onchange = function () { for (var i = 0; i < input.files.length; i++) (function (f) { enqueue(function () { return dispatchFile(f); }); })(input.files[i]); input.value = ''; };
    _panel.querySelector('#upl-close').onclick = function () { hide(); };
  }

  function show() { if (!_panel) build(); _panel.style.display = 'block'; renderStepper(); }
  function hide() { if (_panel) _panel.style.display = 'none'; }
  function toggle() { if (!_panel || _panel.style.display === 'none') show(); else hide(); }

  window.UploadTool = {
    show: show, hide: hide, toggle: toggle,
    openFileDialog: function () { show(); var i = _panel.querySelector('#upl-input'); if (i) i.click(); },
    importFiles: function (fileList) { for (var i = 0; i < fileList.length; i++) (function (f) { enqueue(function () { return dispatchFile(f); }); })(fileList[i]); },
    importFromURL: function (url, filename) {
      show();
      enqueue(function () { return fetch(url).then(function (r) { return r.blob(); }).then(function (b) { return dispatchFile(new File([b], filename || url.split('/').pop())); }); });
    },
    getPhases: function () { return PHASES; }
  };
  // back-compat: old code/buttons may still reference ForgeImporter
  if (!window.ForgeImporter) window.ForgeImporter = window.UploadTool;
})();
