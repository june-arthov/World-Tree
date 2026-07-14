# hyepersigil-render — INGEST (DrXR render/XR knowledge)

> Source repo: `git@github.com:aetherpunk108/hyepersigil-render.git` (cloned read-only reference at
> `/root/ref-hypersigil`, NOT vendored into this repo — it's a spec, not a dep). Ingested 2026-07-14
> for DrXR 🩺. Companion: `GPU-DRIVEN-ADAPTIVE-RENDER-{INGEST,PLAN}.md`, `WEBGPU-MIGRATION-si9.md`.

## What it is
A **scaffold/spec** (docs only — no `src/` implemented yet) for a browser-native **WebGPU + WebXR
hybrid visual runtime**. Its design principle is **representation-agnostic scene routing** — the
runtime decides per object AND per view:
- close hard-surface geometry → **Nanite-style meshlets**
- dense photoreal capture → **Gaussian splats**
- ultra-dense scan data → **point / voxel reservoir**
- far/small objects → **billboard impostors**

Planned modules: `core/` (bootstrap + render loop), `scene/`, **`camera/` (mono/stereo/XR)**,
`visibility/` (culling/LOD/representation select), `meshlets/`, `splats/`, `pointfield/`,
`impostors/`, `postfx/` (tone/exposure/gamma/bloom/grade), `xr/` (WebXR session + per-eye),
**`mcp/` (perception/memory/regression/auto-tune)**, `debug/` (stats/overlays). Phases 1-6:
foundation → hybrid core → XR/stereo → postfx → MCP/perception → validation/demos.

## How it maps to OUR program (near 1:1 — it confirms the roadmap)
| hyepersigil module | our equivalent | status |
|---|---|---|
| `mcp/` perception + benchmark + hw-profile memory + regression | **PerfScope** (`public/farmforge/lib/perfscope.js`) + Dr XR loop | ✅ shipped (P0/P1/P2/P4) |
| `visibility/` culling + LOD | adaptive-render **P2** (distance cull) + **P5** (GPU cull) | P2 ✅, P5 WebGPU-gated |
| `postfx/` tone/exposure/bloom/grade | forge composer + FORGE-RENDER-FIDELITY; WebGPU node PP = **W2** (bd 6wd) | WebGL ✅, WebGPU port pending |
| `xr/` WebXR session + per-eye + stereo cull | adaptive-render **P3** (foveation) | headset-pending |
| `camera/` mono/stereo/XR abstraction + device-adaptive | **THIS ingest's build** (`viewcam.js`) | ← actionable NOW on WebGL |
| `meshlets/` + `splats/` + `pointfield/` (Nanite/GS/voxel) | adaptive-render **P5** | gated on WebGPU migration (si9) |
| WebGPU-first core | **si9** foundation spike shipped (`public/forge-webgpu-spike/`) | ✅ foundation, W1a next |

**DrXR's read:** the meshlet/splat/GPU-driven core is WebGPU-only (our si9 → P5 chain). The
**camera abstraction + device-adaptive viewer UX is buildable on the WebGL runtime today** — so
that's the piece we act on first. Representation routing (meshlets vs splats vs points vs impostors
per object/view) is the north-star; it needs the WebGPU renderer + a splat pipeline before it's real.

## Built from this ingest (2026-07-14)
- `public/farmforge/lib/viewcam.js` — device-adaptive camera + a viewer indicator/properties HUD
  (iPhone / desktop / VR), the `camera/` module realized on WebGL. Mounted in the forge.

## Reachable-now vs gated (DrXR law — never claim WebGPU tricks on the WebGL runtime)
- **Now (WebGL):** device-class detection (iOS/Android/desktop + XR support + GL tier), per-device
  camera (FOV, control sensitivity, pixel-ratio cap, near/far), viewer quality/device indicators,
  impostor/LOD via `THREE.LOD`, `renderer.xr.setFoveation`.
- **Gated on WebGPU (si9 → P5):** meshlet virtualized geometry, Gaussian-splat pipeline, point/voxel
  reservoir, GPU compute culling/HZB, node-based postfx. Reference spec: `/root/ref-hypersigil`.
