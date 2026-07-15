/* lodforge.worker.js — the SIMPLIFIER, off the main thread.
 *
 * The old Nanite-LOD ran THREE.SimplifyModifier synchronously, twice per mesh, on the
 * main thread → the tab froze while a model loaded. This worker moves that work off-thread
 * and swaps in the meshoptimizer WASM simplifier, which reduces the INDEX buffer only:
 * every vertex attribute (UV, normal, skinWeight, morph) stays byte-for-byte valid — no
 * texture cracks, no broken rigs. It returns one reduced index buffer per requested level,
 * plus the mesh's error→world scale so the main thread can place LOD distances by
 * screen-space pixel error.
 *
 * Module worker: `new Worker(url, { type:'module' })`. Same-origin (/forge/lib/).
 * Protocol:  in  { id, positions:Float32Array, index:Uint32Array, targets:[{ratio,error}] }
 *            out { id, scale:Number, levels:[{ratio, index:Uint32Array, error:Number}] }  (index buffers transferred back)
 *            err { id, error:String }
 */
import { MeshoptSimplifier } from '/vendor/three168/addons/libs/meshopt_simplifier.module.js';

var ready = MeshoptSimplifier.ready;

self.onmessage = function (e) {
  var d = e.data || {};
  var id = d.id;
  ready.then(function () {
    var positions = d.positions, index = d.index, targets = d.targets || [];
    if (!positions || !index || !index.length) { self.postMessage({ id: id, error: 'no geometry' }); return; }

    // error→world scale: multiply meshopt's normalized error by this to get world units.
    var scale = 1;
    try { scale = MeshoptSimplifier.getScale(positions, 3) || 1; } catch (_) { scale = d.radius || 1; }

    var srcTris = (index.length / 3) | 0;
    var levels = [];
    var xfer = [];
    for (var i = 0; i < targets.length; i++) {
      var t = targets[i];
      // target index count (multiple of 3), floored at 3 tris
      var targetCount = Math.max(3, Math.floor(srcTris * (+t.ratio || 0.5)) * 3);
      if (targetCount >= index.length) continue;   // no reduction possible → skip this level
      var out, err;
      try {
        // simplify from the ORIGINAL index each time (independent levels, monotonic error).
        var r = MeshoptSimplifier.simplify(index, positions, 3, targetCount, (+t.error || 0.05), []);
        out = r[0]; err = r[1];
      } catch (ex) { continue; }
      if (!out || !out.length) continue;
      levels.push({ ratio: t.ratio, index: out, error: err });
      xfer.push(out.buffer);
    }
    self.postMessage({ id: id, scale: scale, levels: levels }, xfer);
  }).catch(function (ex) {
    self.postMessage({ id: id, error: String((ex && ex.message) || ex) });
  });
};
