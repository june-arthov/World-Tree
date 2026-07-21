/* glb.js — portable scene packages: export a group to .glb, import a dropped .glb.
 * Roadmap #2 (SCENE-PACKAGE F2). Wraps the VENDORED r128 GLTFExporter/GLTFLoader
 * (public/farmforge/lib/vendor/, served from our origin — no external dep, no CSP risk).
 * Requires THREE (r128) + the two vendor scripts loaded first.
 *   GLB.exportGroup(THREE, object3D, filename) -> downloads a binary .glb
 *   GLB.importFile(THREE, File, onScene, onErr) -> parses .glb/.gltf -> onScene(group)
 */
(function (root) {
  'use strict';

  function download(buf, name){
    var blob = (buf instanceof ArrayBuffer) ? new Blob([buf], { type: 'model/gltf-binary' })
             : new Blob([JSON.stringify(buf)], { type: 'model/gltf+json' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name || ('scene-' + Date.now() + (buf instanceof ArrayBuffer ? '.glb' : '.gltf'));
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 1500);
  }

  function exportGroup(THREE, obj, filename, cb){
    if (!THREE || !THREE.GLTFExporter){ if (cb) cb(new Error('GLTFExporter missing')); return; }
    if (!obj){ if (cb) cb(new Error('nothing to export')); return; }
    try {
      var ex = new THREE.GLTFExporter();
      ex.parse(obj, function(result){
        download(result, filename);
        if (cb) cb(null, result);
      }, { binary: true });
    } catch (e){ if (cb) cb(e); }
  }

  // export to a binary .glb ArrayBuffer WITHOUT downloading (for uploading it as an asset — plan 30 A)
  function exportBuffer(THREE, obj, cb){
    if (!THREE || !THREE.GLTFExporter){ if (cb) cb(new Error('GLTFExporter missing')); return; }
    if (!obj){ if (cb) cb(new Error('nothing to export')); return; }
    try {
      var ex = new THREE.GLTFExporter();
      ex.parse(obj, function(result){
        if (result instanceof ArrayBuffer) { if (cb) cb(null, result); }
        else { try { if (cb) cb(null, new TextEncoder().encode(JSON.stringify(result)).buffer); } catch(e){ if (cb) cb(e); } }
      }, { binary: true });
    } catch (e){ if (cb) cb(e); }
  }

  function _configureLoader(loader){
    try { if (window.MeshoptDecoder) loader.setMeshoptDecoder(window.MeshoptDecoder); } catch(e){}
    return loader;
  }

  // load a .glb/.gltf from a URL into a THREE.Object3D (Dream Seeds render their carried creation)
  function loadURL(THREE, url, onScene, onErr){
    if (!THREE || !THREE.GLTFLoader){ if (onErr) onErr(new Error('GLTFLoader missing')); return; }
    if (!url){ if (onErr) onErr(new Error('no url')); return; }
    try {
      _configureLoader(new THREE.GLTFLoader()).load(url, function(gltf){ if (onScene) onScene(gltf.scene || (gltf.scenes && gltf.scenes[0])); },
        undefined, function(err){ if (onErr) onErr(err); });
    } catch (e){ if (onErr) onErr(e); }
  }

  function importFile(THREE, file, onScene, onErr){
    if (!THREE || !THREE.GLTFLoader){ if (onErr) onErr(new Error('GLTFLoader missing')); return; }
    if (!file){ if (onErr) onErr(new Error('no file')); return; }
    var rd = new FileReader();
    rd.onload = function(){
      try {
        var loader = _configureLoader(new THREE.GLTFLoader());
        // .glb (binary) -> ArrayBuffer; .gltf (json/text) -> string. parse handles both.
        loader.parse(rd.result, '', function(gltf){ if (onScene) onScene(gltf.scene || gltf.scenes && gltf.scenes[0]); },
          function(err){ if (onErr) onErr(err); });
      } catch (e){ if (onErr) onErr(e); }
    };
    rd.onerror = function(){ if (onErr) onErr(new Error('read failed')); };
    if (/\.gltf$/i.test(file.name)) rd.readAsText(file); else rd.readAsArrayBuffer(file);
  }

  var API = { exportGroup: exportGroup, exportBuffer: exportBuffer, loadURL: loadURL, importFile: importFile };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GLB = API;
})(typeof window !== 'undefined' ? window : globalThis);
