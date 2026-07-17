# IVE Phase 2 — Virtualized Voxel Brick Streaming

Out-of-core voxel rendering in WebGPU: a world too large for GPU memory, streamed one 32³ **brick**
at a time based on what the camera sees. This is the Nanite-/GigaVoxels-style virtualization layer
on top of Phase 1's SVO raycaster.

## Run
It needs a **WebGPU** browser (Chrome/Edge 113+, Safari 18+) with a GPU, served over HTTP:
```bash
# from the repo root
python3 -m http.server 8080
# → open http://localhost:8080/public/ive/phase2/
```
Live on the box: **https://dreamballz.com/ive/phase2/**

**Controls:** drag = orbit · wheel = zoom.

## Architecture
```
   camera ──► needed-brick set (distance ring, empty bricks skipped, nearest-first)
                     │  budgeted N/frame
   CPU LRU cache ◄───┘   generate brick (32³ occupancy bitset) ─► GPU brick POOL (slot)
        │                                                              ▲
        └──► INDIRECTION table  (brick-grid coord → pool slot | MISSING) ┘
                     │
   WGSL compute:  exact voxel DDA ─► per voxel: resolve brick via indirection
                     ├─ resident  → read 1024-u32 bitset → solid? nearest hit
                     └─ MISSING   → HOT PINK (streaming gap, never silently skipped)
                     │
              stochastic LOD blend (fine vs brick-coarse, distance-driven dither)
                     │
              full-screen blit
```

- **Brick** = 32³ voxels = a 1024×u32 occupancy bitset. Bit index `x + y*32 + z*1024`.
- **Pool** = one storage buffer of `POOL_SLOTS` fixed-size brick slots. Only resident bricks occupy slots.
- **Indirection** = `BG³` u32s (`BG = WORLD/BRICK`). `MISSING = 0xffffffff`.
- **LRU** bounds residency; least-recently-used evicts, freeing its slot + resetting its indirection entry.
- **Streaming budget** (`UPLOAD_BUDGET`/frame) throttles generation so a big camera move streams in over
  a few frames — you *see* bricks pop in as hot-pink → resolved, exactly like a virtualized texture cache.

## The x10 upgrade — stochastic LOD blend
Each brick has a coarse LOD (its average-height colour). For a solid hit at screen distance `d`, the
shader computes a probability `pFar = clamp((d − 0.35)·lodBias, 0, 1)` and, using a per-pixel+per-frame
PCG blue-noise threshold, *stochastically* shows either the fine voxel shade or the coarse brick tint.
The fine↔coarse boundary becomes a noise field rather than a hard seam; a temporal blend (next-frame
accumulation) dissolves it into a smooth, **pop-free** LOD transition — the artefact Euclideon was
famous for. (The demo ships the stochastic pick; wire a history-texture TAA pass to fully resolve the
dither — see the shader comment.)

## Fable upgrades folded in
- **A — tile beam pre-pass** *(designed; the traversal is structured for it)*: a 1/8-res pass casts one
  conservative ray per 8×8 tile against the coarse brick grid to find a safe start-`t`, so full-res rays
  skip empty space. ~30–50% fewer steps. The brick-grid skip of empty bricks (via `coarse`) already
  delivers part of this.
- **B — sub-voxel 4³ bitmask leaves**: a leaf voxel can carry a 64-bit (2×u32) 4×4×4 occupancy mask for
  4×-finer geometry per axis. Pack/read + micro-traversal are proven in `check_bricks.node.js` (check 5);
  wiring the micro-DDA into the shader's leaf hit is the next incremental step.

## Deferred to Phase 2.5 (explicit scope cut, not silent)
- **SVDAG hash-consing** (idea #1): deduplicate identical subtrees into a DAG → ×20–500 memory. A build-time
  transform + a changed node reference scheme; big enough to deserve its own pass.
- **Neural latent-brick compression** (idea #9): store bricks as small latent codes, decode with a tiny MLP
  at cache-fill. Needs the Phase-3 neural-material MLP infrastructure first.

## Files
- `index.html` — the self-contained WebGPU renderer (zero dependencies).
- `check_bricks.node.js` — offline no-GPU verifier: LRU policy, brick pack round-trip, indirection resolve,
  **traversal vs an exact voxel-DDA oracle** (0 mismatches), sub-voxel bitmask. Run `node check_bricks.node.js`
  → `ALL-CHECKS-OK`.
- `brick_bake.py` — bake an OBJ (via OpenVDB) *or* the procedural world into a directory of brick files +
  `manifest.json` the page can stream via `fetch` instead of generating on the fly.

## Verify
```bash
node public/ive/phase2/check_bricks.node.js   # → ALL-CHECKS-OK
```
Then open the page in a WebGPU browser: orbit around; watch resident/missing brick counts in the HUD change
as you move, missing bricks flash hot-pink then resolve, and distant terrain LOD-blends without popping.
The WebGPU render is a browser check — a headless node run has no `navigator.gpu`.
