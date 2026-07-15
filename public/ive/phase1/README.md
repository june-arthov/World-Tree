# IVE Phase 1 — WebGPU Sparse Voxel Octree Raycaster

Phase 1 of the **Infinite Voxel Engine**: a single self-contained
`index.html` that renders an "Unlimited Detail"-style scene with **zero
dependencies and zero polygons**. Every pixel is produced by a WebGPU
compute shader that marches a ray through a Sparse Voxel Octree (SVO) and
shades the first solid voxel it hits — plus a one-bounce global
illumination upgrade (see below).

## Running it

WebGPU requires a secure context, so serve the directory over HTTP(S) —
opening the file directly with `file://` will not work.

```sh
# from the repo root (or any parent of this directory):
python3 -m http.server 8080
# then open in a WebGPU-capable browser (Chrome/Edge 113+, recent
# Firefox/Safari with WebGPU enabled):
#   http://localhost:8080/public/ive/phase1/
```

On the live server it is just a static page: `https://<host>/ive/phase1/`.
If WebGPU is unavailable the page shows a clear message instead of a black
screen.

**Controls:** drag = orbit · mouse wheel / pinch = zoom · HUD dropdown =
number of GI bounce rays (set it to `0` to compare direct-only vs GI).

## Architecture (willusher webgpu-svo model)

```
  CPU (JS)                          GPU (WGSL)
 ┌────────────────────┐   once    ┌──────────────────────────────┐
 │ implicit solid fn  │──────────▶│ storage buffer: node array   │
 │  → recursive SVO   │           ├──────────────────────────────┤
 │  → flat u32 array  │ per frame │ COMPUTE: 1 thread / pixel    │
 ├────────────────────┤──────────▶│  camera ray → SVO traversal  │
 │ orbital camera     │  uniforms │  → shade → storage texture   │
 │ (yaw/pitch/dist)   │           ├──────────────────────────────┤
 └────────────────────┘           │ RENDER: fullscreen triangle  │
                                  │  blits texture → canvas      │
                                  └──────────────────────────────┘
```

1. **WebGPU init** — `navigator.gpu → adapter → device → canvas context`,
   with a human-readable failure path.
2. **CPU octree build** — a Menger sponge (default; a sphere is one line
   away) is voxelized at 128³ into an octree. Fully solid subtrees collapse
   into single coarse leaves, fully empty ones store nothing — that
   sparsity is the entire trick.
3. **Compute pass** — per pixel: build a camera ray from the orbital-camera
   basis (uniform buffer), then a **stack-based, front-to-back octree
   descent** (Laine–Kárras style): at each internal node, slab-test the at
   most 4 children the ray can enter, sort by entry distance, push
   far-to-near. Because sibling boxes are disjoint along the ray, the first
   solid leaf popped is *provably* the nearest hit — no depth compare
   needed. Empty space is skipped wholesale.
4. **Blit pass** — one oversized fullscreen triangle copies the compute
   output to the swapchain.
5. **Lighting** — the face normal falls out of the slab test for free (the
   axis whose entry plane the ray crossed last), driving a directional sun
   with a hard shadow ray.

### Node format

Two `u32` per node: `word0` packs `validMask` (bits 0–7, child exists) and
`leafMask` (bits 8–15, child is a solid leaf); `word1` is the index of the
first *internal* child. Internal children are contiguous (BFS order), so
the shader finds child *i* at
`firstChild + popcount(valid & ~leaf & ((1<<i)-1))`. Leaves cost zero
storage. Octant bits: 0 = +x, 1 = +y, 2 = +z. World cube is `[-1,1]³`.

## The ×10 upgrade: one-bounce global illumination

After the primary hit, the shader fires **4–8 cosine-weighted hemisphere
rays** around the surface normal, each doing a full SVO traversal:

- ray escapes → it gathers **sky light** (soft ambient; crevices that see
  less sky darken automatically, i.e. ambient occlusion falls out for free);
- ray hits a voxel → it gathers that voxel's **albedo × its own sun
  lighting** (sunlight reflected once → color bleeding between walls).

Cosine-weighted sampling is used because the Lambert cosine term and the
sample pdf cancel exactly, so the estimator is just
`albedo × average(sample radiance)` — minimal variance for the ray budget.
The blend is physically additive: `color = albedo × (direct + indirect)`.
The WGSL in `index.html` documents every step (traversal invariant,
Malley's method, the pdf cancellation, the blend).

The noise you see at low sample counts is honest Monte-Carlo variance; the
per-frame RNG reseed turns it into film-grain shimmer instead of a frozen
stipple. Temporal accumulation is a Phase 2 item.

## Baking real meshes: `vox_bake.py`

```sh
pip install openvdb            # or: conda install -c conda-forge pyopenvdb
python3 vox_bake.py model.obj scene.vox --depth 8
```

The script voxelizes an OBJ through OpenVDB's mesh→level-set converter
(robust against cracked/non-manifold meshes), keeps the inner half of the
narrow band as a watertight surface shell, builds the same octree format
bottom-up, and writes a compact `.vox`. Drop `scene.vox` next to
`index.html` (fetched automatically at startup) or drag-and-drop the file
onto the running page. The script exits with install instructions if the
OpenVDB bindings are missing.

## Offline sanity test

The renderer needs a WebGPU browser, but the two pure-logic pieces — the
node-array format and the ordered traversal — can be verified headlessly:

```sh
node check_octree.node.js
```

It syntax-checks the inline script, runs the real octree builder, validates
the node-array invariants (no empty masks, all child indices in bounds), then
fires a 40×40 ray grid through a CPU mirror of the WGSL traversal and compares
every hit against brute-force marching of the solid function. Expect
`ALL-CHECKS-OK`.

## Phase 1 scope / known limits

- Whole-frame recompute every frame; no temporal accumulation or reprojection.
- One bounce only; second-bounce sun visibility is unshadowed (cheap, slight
  over-brightening).
- Albedo is procedural (hashed per voxel); the `.vox` format carries
  occupancy only. Per-voxel color/material channels are a Phase 2 format bump.
- Traversal stack budgets for octrees up to depth 14 (16384³ virtual).
