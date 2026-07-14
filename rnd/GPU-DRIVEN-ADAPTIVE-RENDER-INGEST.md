# GPU-Driven Adaptive Web Rendering — INGEST (source brief)

> **Status:** raw source material, ingested 2026-07-14 for DrXR / Percy render-lens knowledge.
> The repo-mapped PLAN + wishes derived from this live in `GPU-DRIVEN-ADAPTIVE-RENDER-PLAN.md`.
> This file is the *verbatim* brief — the plan is what we actually do about it in Xibudojo.
> Companion: `FORGE-RENDER-FIDELITY.md` (visual match: tone/shadow) — this doc is the
> orthogonal axis: **frame delivery** (fps/latency/culling/LOD/upscale), not look.

---

## 1. CORE PHILOSOPHY

### Priority Hierarchy (Immutable)
1. **Frame delivery** > visual quality (dropped frames cause neurological discomfort)
2. **Low latency** (<20ms motion-to-photon for VR, <50ms for mobile flat)
3. **Adaptive degradation** before frame drop
4. **Visual fidelity** recovers when headroom exists

### Key Insight
Dropping to 25 FPS on mobile flat-screen is acceptable and preferable to stuttering.
VR requires reprojection at half-refresh (45 FPS reprojected to 90) as minimum floor.
The human visual cortex tolerates low framerate better than irregular framerate.

---

## 2. TERMINOLOGY GLOSSARY

### GPU-Driven Rendering
| Term | Definition |
|------|------------|
| **Indirect Draw** | GPU generates draw commands from compute shader output, no CPU round-trip |
| **GPU Frustum Culling** | Compute shader tests object bounds against camera frustum on GPU |
| **Hierarchical Z-Buffer (HZB)** | Depth pyramid built from previous frame, used for occlusion tests |
| **Meshlet** | Small cluster of triangles (~64-128) forming a GPU-friendly unit |
| **Cluster Rendering** | Breaking geometry into independently cullable meshlet clusters |
| **Nanite** | Unreal Engine 5 virtualized geometry system using cluster-based LOD |
| **Virtualized Geometry** | Streaming and LOD-selecting geometry at sub-object granularity |

### Temporal Techniques
| Term | Definition |
|------|------------|
| **Temporal Super Resolution (TSR)** | Upscaling using current frame + motion vectors + history buffer |
| **FSR 2 / DLSS** | Temporal upscalers requiring motion vectors and depth |
| **FSR 1** | Spatial-only upscaler, simpler but no temporal stability |
| **Reprojection / Spacewarp** | Compositor warps previous frame based on head motion |
| **Motion Vectors** | Per-pixel screen-space velocity used for temporal accumulation |

### Adaptive Systems
| Term | Definition |
|------|------------|
| **Dynamic Resolution Scaling (DRS)** | Adjust internal render resolution per-frame based on GPU budget |
| **Fixed Foveated Rendering (FFR)** | Render periphery at lower resolution (critical for VR) |
| **Eye-Tracked Foveated Rendering** | FFR driven by gaze tracking hardware |
| **PID Controller** | Proportional-Integral-Derivative controller for smooth quality adjustments |
| **Frame Budget** | Milliseconds allowed per frame (11.1ms for 90 FPS, 16.6ms for 60 FPS) |

### WebXR / VR Specific
| Term | Definition |
|------|------------|
| **Multiview** | Render both eyes in single pass (OVR_multiview2, WebGPU multiview) |
| **Instanced Stereo** | Draw left + right eye geometry with GPU instancing |
| **Single-Pass Stereo** | Use multiview or layered rendering for both eyes |
| **Motion-to-Photon Latency** | Time from input to photons hitting retina |
| **VR Sickness** | Neurological distress from frame drops, latency, or vection mismatch |

---

## 3. RECOMMENDED TECH STACK

- **Core:** Three.js + WebGPURenderer (v160+), TypeScript, browser (Chrome/Edge 113+, FF Nightly), Vite/esbuild.
- **Geometry:** meshoptimizer (WASM) — meshlets, vertex compression, LOD simplification.
  Container: glTF 2.0 + EXT_meshopt_compression, EXT_mesh_gpu_instancing, KHR_mesh_quantization.
- **GPU compute:** custom WebGPU compute (frustum cull vs both stereo frustums, HZB occlusion, per-meshlet LOD select), MultiDrawIndirect + render bundles.
- **Adaptive:** FSR 1 spatial baseline → FSR 2-style temporal when motion vectors exist; manual VRS/foveation via compute tile shading; frame pacing off `requestAnimationFrame`+`performance.now()`, `XRFrame.getViewerPose()` for VR.
- **Monitoring:** Performance API + PerformanceObserver; WebGPU timestamp queries when available; `performance.memory` (Chrome); tier detection via `navigator.deviceMemory` + GPU adapter limits.

---

## 4. HARDWARE TIERS & ADAPTATION

- **Tier 1 — Desktop GPU (RTX 2060+/RX 5600+):** native 1440p-4K → 1080-1440 internal; 90-144 fps (VR 90); meshlet GPU LOD; full HZB+frustum on GPU; FSR2 temporal; all LODs resident.
- **Tier 2 — Mid mobile/laptop (M2/Iris Xe/Adreno 740):** 1080p display → 720-900 internal; 30-60 fps (VR 72 reprojected from 36); discrete GPU-selected LOD; GPU frustum + simple occlusion (no HZB); FSR1 spatial; 2-3 LODs.
- **Tier 3 — Entry mobile (Adreno 650-730/Mali G78):** 720-1080 display → 480-540 internal; **25-30 fps floor, flat only, no VR**; single low-poly + billboard impostors; CPU frustum only; bilinear upscale; single aggressively-compressed LOD; **drop to 25fps before stuttering — prioritize pacing.**

### Adaptation Decision Matrix
```
IF frame_time > budget * 0.9:
  1 reduce internal res 10% → 2 coarser LOD bias → 3 reduce draw distance
  → 4 drop shadow map res → 5 flat: drop target to 25fps → 6 VR: reprojection (app half-rate)
IF frame_time < budget * 0.5 for 30 consecutive frames:
  1 recover res 5% → 2 recover LOD bias → 3 restore draw distance
```

---

## 5. KEY REPOSITORIES (reference, not copy)
- `mrdoob/three.js` — WebGPURenderer, NodeMaterial/TSL, XRManager, LOD/InstancedMesh/RenderTarget.
- `zeux/meshoptimizer` — meshlet builder, vertex compression, simplification; gltfpack; WASM.
- `Scthe/nanite-webgpu` — Nanite-style cluster rendering + software raster experiments in WebGPU.
- `toji/webgpu-clustered-shading` — Forward+ clustered shading; GPU-driven compute patterns.
- `gnikoloff/webgpu-compute-rasterizer` — compute-based triangle raster.
- `GPUOpen-Effects/FidelityFX-FSR` (FSR1 spatial) + `FidelityFX-FSR2` (temporal, needs motion vectors+depth).
- `NVIDIAGameWorks/Streamline` — pluggable-upscaler architecture reference.
- `immersive-web/webxr-samples`, `meta-quest/MetaXR-Web-Samples` (FFR + perf overlay), `cvan/webxr-polyfill`.
- `CesiumGS/gltf-pipeline`, `KhronosGroup/glTF-Sample-Models` (benchmark assets).
- `Scthe/WebGPU-Performance`, `greggman/webgpu-utils` (timing/buffer helpers).

---

## 6. R&D PHASES (source cadence; repo-mapped in the PLAN)
- **Phase 0 (wk1-2) Foundation:** WebGPU boilerplate, CPU+GPU frame timing, budget tracker, multi-complexity test geometry, tier detection, benchmark scene. → *rendering loop with telemetry.*
- **Phase 1 (wk3-4) Adaptive Resolution:** DRS PID controller, FSR1 EASU→WGSL, RT resize+upscale, tier res floors (25fps flat), mobile test, pacing validation. → *auto-scaling that holds target fps.*
- **Phase 2 (wk5-7) GPU Culling:** GPU frustum compute, HZB build+sample, MultiDrawIndirect, dual-frustum stereo, debug overlay, CPU-vs-GPU bench. → *−40-60% draw calls.*
- **Phase 3 (wk8-10) Meshlet LOD:** meshoptimizer WASM meshlets, GPU LOD-select compute, per-cluster LOD levels, dithered transitions, memory budget. → *auto detail scaling.*
- **Phase 4 (wk11-13) VR:** WebXR session+timing, multiview / single-pass stereo fallback, fixed foveation, reprojection half-rate, motion-to-photon test, sickness validation. → *VR w/ sickness safeguards.*
- **Phase 5 (wk14-16) Temporal:** motion vectors from transforms, history buffer, FSR2-style temporal, jittered TAA, disocclusion/history rejection, stability-in-motion. → *temporal upscaling.*
- **Phase 6 (wk17-20) Hardening:** cross-browser, leak detection, progressive enhancement, per-device profiles, perf-regression tests, docs, reference impl.

---

## 7. SHADER SKELETONS (concept)

GPU frustum culling (WGSL, pseudocode):
```wgsl
struct Bounds { center: vec3<f32>, extent: vec3<f32>, }
@group(0) @binding(0) var<storage> bounds: array<Bounds>;
@group(0) @binding(1) var<storage> visibility: array<u32>;
@group(0) @binding(2) var<uniform> frustumPlanes: array<vec4<f32>, 6>;
@compute @workgroup_size(64)
fn cull(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  // test box vs 6 planes (stereo: 12); write visibility bit
}
```

Adaptive resolution PID (TS concept):
```typescript
class AdaptiveResolution {
  private currentScale = 1.0; private targetFPS; private frameBudget;
  private errorIntegral = 0; private lastError = 0;
  update(frameTimeMs: number): number {
    const error = this.frameBudget - frameTimeMs; // PID → new render scale
    return this.currentScale;
  }
}
```

---

## 8. SUCCESS METRICS
- **Must:** 0 dropped frames >10s on target hw; <20ms motion-to-photon VR; graceful degrade (res→LOD→distance) before drop; 25fps flat floor; recover full quality when headroom returns.
- **Should:** 60fps @1080p mid mobile; GPU cull −40% draw calls; meshlet LOD −60% tris no visible pop; temporal upscaler ≥80% native quality.
- **Nice:** eye-tracked foveation; multiview single-pass; WebGPU ray-traced shadows.

## 9. AGENT LAW (from the brief)
1. Phase 0 first — measure before optimizing. 2. Framerate > quality, always. 3. Test on real mobile early (DevTools emulation insufficient). 4. Reference repos = patterns not copies. 5. Tier-detect before tier-optimizing. 6. 25fps flat OK, stutter never (neurological safety). 7. VR: reprojection is the net — never below half refresh.
