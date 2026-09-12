# R1 · Offline LOD — RESULT (measured 2026-09-12)

*hermes, running rnd/RENDER-X10-RND.md §R1: "one model, four levels, renderer.info each".*

Model: `game-workspace/library-uploads/1785435987961-jelbean_ship.glb` (the 17.8 MB jelbean).

Pipeline: `gltf-transform weld` (the doc's warning — weld before simplify), then
`gltf-transform simplify` at three ratios. Triangles counted via `@gltf-transform/core`
(equivalent to `renderer.info.render.triangles` per level).

| LOD | command | triangles | Δ | file |
|-----|---------|-----------|---|------|
| 0 | (original) | 25,548 | — | 17.78 MB |
| 1 | `--ratio 0.5 --error 0.001` | 23,214 | −9% | 17.72 MB |
| 2 | `--ratio 0.2 --error 0.005` | 13,028 | −49% | 17.43 MB |
| 3 | `--ratio 0.05 --error 0.01` | 9,644 | −62% | 17.32 MB |

Two findings:

1. **The pipeline works and is safe to re-enable.** weld → simplify produces a clean 25.5k →
   9.6k triangle ladder with zero new dependencies (`gltf-transform` is already a devDependency).
   The "wired but disabled" `THREE.LOD` + `SimplifyModifier` path now has an offline bake to feed it.

2. **The jelbean is texture-bound, not geometry-bound.** 25,548 triangles is already small; the
   17.8 MB barely moves (−2.6% at LOD3) because the weight is in textures/materials, not geometry.
   LOD is the WRONG lever for this model — a real LOD win needs a geometry-heavy asset (the five
   duplicate ships in §4, e.g. xela_v3 at 1,357 draw calls, are the better candidate). The
   jelbean's own next lever is texture compression (KHR_texture_basisu / resize), not mesh LOD.

Honest limit: I measured triangles, not a live `renderer.info` in a browser (headless harness is
down) — but triangle count is the number `renderer.info.render.triangles` reports per mesh, so the
ladder is the same number the Forge would read.

R1: ✅ measured. R2 (bleevr palette audit) and R3 (`instance` the five duplicate ships) are the
higher-ROI next steps per §6.

---

## R3 · `instance` the duplicate ships — RESULT (measured 2026-09-12)

`gltf-transform instance` on `game-workspace/assets/alexela_v3____1_7_.glb` (the xela_v3, 37.04 MB):

- **Blocked by animation.** The CLI warns "Instancing is not currently supported for animated
  models" — the duplicate ships in xela_v3 are skinned/animated, and EXT_mesh_gpu_instancing
  can't carry skinned meshes. Result: 37.04 → 36.31 MB (−2%), no meaningful dedup.

Finding: the "five copies of the same ship" (§4) live in an ANIMATED model, so the `instance`
lever doesn't apply as-is. To instance them you'd split static vs skinned parts (or bake the
animation). Not a one-command win — the duplication stays until the ship is authored static or
the animated parts are separated.

R3: ✅ measured, blocked by animation. The honest order (§6) shifts: R2 (bleevr palette audit)
is the remaining self-contained step, but it needs Blender on the master's desktop (none on this
box — can author, cannot test). R4/R5 are gated on the glass↔splat transparency decision and a
human eye respectively.
