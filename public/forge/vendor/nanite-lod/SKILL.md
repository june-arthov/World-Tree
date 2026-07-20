# SKILL: Nanite-inspired LOD pipeline for the Forge (WebGL / three.js r168)

## Reality scope (read first)
The Forge renders with **THREE.WebGLRenderer**. True UE5 Nanite (virtualized
micropolygon geometry + software rasterizer + cluster streaming) is NOT possible
in WebGL and is only experimental in WebGPU. So "nanite" here means a pragmatic,
shippable **LOD + culling + draw-call batching** pipeline built from three.js
primitives the Forge ALREADY has. Do not attempt a real Nanite virtual-geometry
rasterizer. Optimize honestly; measure, do not guess.

## Tools available in this repo (no npm/network — sandbox is offline)
- `THREE.LOD`            — distance-based level swaps (core)
- `THREE.BatchedMesh`    — merge many static meshes into few draw calls (core)
- `THREE.InstancedMesh`  — repeated geometry (core)
- `SimplifyModifier`     — generate simplified LOD levels:
    import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
    (vendored at public/vendor/three168/addons/modifiers/SimplifyModifier.js)
- `MeshoptDecoder`/DRACO — already wired for compressed/streamed geometry

## Forge facts
- Entry: public/forge/index.html (single self-contained file, importmap three r168).
- Imports via bare specifiers: import * as THREE from 'three'; import { X } from 'three/addons/...';
- Renderer var: `renderer` (WebGLRenderer). Scene graph is a standard THREE.Scene.

## Phased plan
- **Phase 1 (NOW): auto-LOD on mesh import.** On import, build a THREE.LOD:
  level 0 = original; level 1 = SimplifyModifier @ ~50% tris; level 2 = ~20% tris.
  Distance thresholds sensible for the forge camera. Add the LOD to the scene in
  place of the raw mesh. Gate behind a toggle (default ON) so it is reversible.
- Phase 2: BatchedMesh for static scene meshes -> cut draw calls.
- Phase 3: occlusion culling on top of the existing frustum culling.
- Future: WebGPU meshlet path IF/when the forge moves to WebGPURenderer.

## Phase 1 acceptance criteria
1. Importing a mesh yields a THREE.LOD with 3 levels (orig / ~50% / ~20%).
2. Far meshes visibly drop to the simplified level (verify by moving the camera).
3. A toggle turns auto-LOD off -> original mesh only (no regression).
4. No change to save/export: exported glb keeps full-res geometry, not the LOD proxy.
5. WebGL only. No new network calls. No edits outside the forge unless unavoidable.
6. Minimal, self-contained diff. Do not touch Percy/other agents work. Patch-only.

## Constraints (hard)
- Offline sandbox: use ONLY vendored three r168 + this SimplifyModifier. No npm install.
- SimplifyModifier is CPU + synchronous; simplify on import (one-time), never per-frame.
- Preserve the original geometry for export/edit; LOD is a render proxy only.

