/* glloader-meshopt.js — monkey-patch r128 global THREE.GLTFLoader so every instance
 * automatically receives MeshoptDecoder when available. Safe no-op if MeshoptDecoder
 * or GLTFLoader are missing. Include after three.js, GLTFLoader.js, and meshopt_decoder.js.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof THREE === 'undefined' || !THREE.GLTFLoader || !window.MeshoptDecoder) return;
  try {
    var Orig = THREE.GLTFLoader;
    THREE.GLTFLoader = function (manager) {
      var loader = new Orig(manager);
      try { loader.setMeshoptDecoder(window.MeshoptDecoder); } catch (e) {}
      return loader;
    };
    THREE.GLTFLoader.prototype = Orig.prototype;
    // preserve static properties just in case
    for (var k in Orig) if (Orig.hasOwnProperty(k)) THREE.GLTFLoader[k] = Orig[k];
  } catch (e) {}
})();
