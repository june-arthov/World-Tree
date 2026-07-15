# LODForge wiring in forge/index.html (rides your uncommitted WIP) — bd dashboard_v3-ejy

I reinvented the Nanite/LOD path. Your `buildNaniteLOD` (SimplifyModifier, sync 2x/mesh) had
three defects: main-thread stall, it DROPPED UVs + skin weights (broke textured meshes + rigged
avatars), no cache, hardcoded distances. Replacement is a standalone, committed pipeline:
  public/forge/lib/lodforge.js  +  lodforge.worker.js  +  vendored meshopt_simplifier.module.js
  = meshopt WASM simplifier (index-only → attributes preserved), in a Web Worker (no stall),
    IndexedDB-cached, screen-space-error level selection. All node + LIVE headless verified.

## 3 edits I made to forge/index.html (UNCOMMITTED, riding your WIP):
1. include after perfscope:  <script src="/forge/lib/lodforge.js?v=1"></script>
2. buildNaniteLOD() now DELEGATES: if window.LODForge?.enabled → LODForge.init(THREE);
   return LODForge.build(obj). Your legacy SimplifyModifier code stays as the fallback ONLY when
   LODForge is absent/disabled. So nothing is deleted — it's a safe front-door swap.
3. setAnimationLoop: added  if(window.LODForge) LODForge.update(camera,renderer);  (SSE level pick)

To DISABLE and get your original path back: window.LODForge.enabled = false (runtime), or drop
the include. Toggle NANITE_LOD_ENABLED still governs the legacy fallback.

LIVE-verified in your forge: boots clean, a 44-mesh scene built LODs off-thread (1314 tiny skipped,
529,945 tris saved), UV kept, update() loop 0 errors. When you next commit forge/index.html these 3
edits go with it. Follow-ups (bd children of ejy): skinned-mesh LOD, simplifyWithAttributes, BatchedMesh.
