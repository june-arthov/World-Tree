# GPU-Driven Adaptive Render — PLAN (mapped to Xibudojo reality)

> Source brief: `GPU-DRIVEN-ADAPTIVE-RENDER-INGEST.md`. Companion (visual match, not speed):
> `FORGE-RENDER-FIDELITY.md`. Owner-agent: **Dr XR 🩺** (render/perf diagnostician — the only
> Opus council agent). This plan grounds the 20-week ideal brief in what THIS repo actually is,
> and sequences it so every step ships + verifies without breaking production.

## 0. Reality check — the brief vs the box (READ FIRST)

The brief assumes **Three.js WebGPURenderer + TypeScript + compute shaders**. This repo is **not there**:

| Runtime | Three | Renderer | Loop |
|---|---|---|---|
| Main client (`public/js/app.js`) | **r128** (CDN global) | `WebGLRenderer` | `animateBuilder()` app.js:2340 (`setAnimationLoop` in XR) |
| Forge editor (`public/forge/index.html`) | **r0.168** (vendored ESM) | `WebGLRenderer` | `renderer.setAnimationLoop` forge:3593; `_diag()` FPS+draws HUD forge:3592 |
| DreamballForge (`public/dreamballforge/index.html`) | **r128** (CDN) | `WebGLRenderer` (xr.enabled) | `setAnimationLoop(loop)` :147 |
| DreamBall runtime (`public/farmforge/lib/ballspawn.js`) | host's THREE (r128) | rides host scene | own rAF ticker :227 |
| Vendored three.js editor (`public/editor/`) | r176 | **WebGPURenderer** | separate app, NOT the runtime |

**Consequences that reshape the brief:**
1. **We are WebGL, not WebGPU.** GPU compute culling / MultiDrawIndirect / HZB / meshlet compute
   (brief Phases 2-3, 5) are **not reachable** until a WebGPU migration (already tracked: bd
   `dashboard_v3-si9` "Forge WebGPU renderer migration"). They stay as *aspirational R&D*, gated
   behind WebGPU. We do NOT rewrite the runtime to chase them now.
2. **What IS reachable on WebGL r128/r168, today:** measurement + attribution, CPU-side frustum
   culling (`frustumCulled` is on by default; the win is *manual* distance/portal culling +
   `InstancedMesh`), discrete `THREE.LOD`, `renderer.setPixelRatio` dynamic res (already in
   `k1-k5.js PerfMode`), shadow-map/quality degrade, texture budget. These are game-engine
   practices that work in WebGL.
3. **Do NOT add a 4th FPS meter.** Three already exist — `heven-optimizer.js` (2s sampler +
   `#heven-report`), `f1-f3.js` (`#fps-counter`, true rAF), forge `_diag` (`#info-fps`/`#info-draws`).
   Quality auto-degrade already exists in `k1-k5.js PerfMode` (pixelRatio 0.5 + shadow off after 3
   sub-30fps checks). The **gap** is: (a) *per-object / per-shader cost attribution* — WHICH thing
   is slow, and (b) feeding perf telemetry to **Dr XR / Percy** so they recommend a fix.

## 1. The one true seam — `renderer.info` + the alert bus

Every runtime uses `WebGLRenderer`, so **`renderer.info`** is the universal, zero-cost telemetry
surface: `.render.calls / .triangles / .points / .lines`, `.memory.geometries / .textures`,
`.programs.length` (shader count). Per-object cost = one `scene.traverse` computing per-mesh triangle
counts + grouping by `material.type/name`.

The perceive pipeline is **already built** (Percy/DrXR): producer → `:9878` alert bus
(`percy-bridge.js`, caps: 5 alerts, 1/source/15s) → `/api/percy/alerts` proxy (`index.js:509`) →
client HUD consumer (`devterm-bridge.js` pollPercy, 3s). `scene-watcher.js` is already a *structural*
producer (glbperf on new GLBs) and names our exact gap: **"fps is the viewer's job to measure."**
Recommendations come from `/api/brain {persona:'drxr'|'percy'}` (grounded in the council CONTRACTs
via `recall.js`).

**Missing component (this program builds it): a client-side PerfScope** — per-frame sampler +
per-object/shader attributor + dev HUD + throttled bus producer + a "🩺 ask Dr XR" fix button.

## 2. Phased plan (repo-mapped; each phase = a bd wish, ships + verifies)

- **P0 — PerfScope: measure + attribute + perceive (FOUNDATION, do first).** ← the brief's "measure
  before optimize" law. Standalone `public/farmforge/lib/perfscope.js`: reads `renderer.info` +
  frame-time; traverses scene for per-object triangle/drawcall/material attribution; ranks the top
  offenders; dev HUD with tier-budget warnings (green/amber/red vs scene-watcher's gate:
  calls>300 / tris>750k / tex>60); throttled rolling summary → `POST /api/percy/perf` → `:9878` bus
  → devterm HUD; "ask Dr XR" → `/api/brain persona:drxr`. Mounts in forge + dreamballforge + main
  client. **No render-loop rewrite — self-throttled sampling.** *Deliverable: the dev team + Dr XR
  can see FPS/draws/tris/mem and WHICH object/shader is the problem, and get one concrete fix.*
- **P1 — Adaptive on WebGL (unify, don't add).** Fold the scattered degrade logic into one
  policy that PerfScope drives: dynamic `setPixelRatio` (extend `k1-k5.js PerfMode`), shadow-map
  res step-down, draw-distance/portal cull, a 25fps flat floor + never-stutter pacing. PID-style
  smoothing on the resolution knob. Tier detection (`navigator.deviceMemory` + GL renderer string).
- **P2 — CPU/game-engine culling + instancing.** Manual distance + portal/room culling for the
  scapes; `InstancedMesh` for repeated props (dreamballs, tiles); `THREE.LOD` discrete levels on
  heavy imports; meshopt-compressed GLB ingest (already have `EXT_meshopt_compression` in the glTF
  path — verify + lean on it). DreamBall `ballspawn.js` gets instanced batching.
- **P3 — VR safety floor (WebXR, present today).** Both runtimes already `setAnimationLoop` +
  `xr.enabled`. Add: foveation hint (`renderer.xr.setFoveation` — exists in r168), reprojection
  awareness, motion-to-photon budget surfaced in PerfScope's VR mode, fixed-foveation for mobile VR.
- **P4 — Dr XR active loop (governed).** Wire PerfScope's telemetry into the *existing*
  `council-engineer.js` (DrXR-as-engineer, gated `COUNCIL_ENGINEER=on`): a repeated red offender
  becomes a DrXR proposal → sandbox patch → Percy QA → owner-promote. This is the
  `sovrians-box-room.md` "NPCs upgrade their own code" vision, realized on measured data.
- **P5 (aspirational, gated on WebGPU) — the brief's GPU-driven core.** GPU frustum/HZB occlusion
  compute, meshlet LOD (meshoptimizer WASM), MultiDrawIndirect, FSR upscale, temporal AA. Blocked by
  bd `si9` (WebGPU migration). Keep as R&D; reference repos in the INGEST doc. Do NOT start until a
  WebGPU renderer is the runtime.

## 3. Guardrails (this is production — 3 people edit it)
- No 4th FPS meter; PerfScope reuses `renderer.info` and complements the existing HUDs.
- Self-throttled sampling (≤1 traverse/sec, HUD update ≤1/sec) — never per-frame work in the hot
  loop (CLAUDE.md rule 5: don't spam the main loop).
- UI gated to room/forge (`.scape-ui` / `body.room-open`), sane z-index, dark-theme tokens.
- Null-guard every engine global (`if(!renderer)return;` — never `typeof`).
- Bus producer respects the 5-alert / 1-per-source-15s caps; one rolling summary, not a firehose.
- `forge/index.html` currently holds Merlin's uncommitted Percy-avatar WIP — touch it minimally
  (one include + one attach line), never restage his work.

## 4. Success metrics (adapted to WebGL reality)
- **P0 must:** PerfScope shows correct FPS/draws/tris/mem matching `renderer.info`; names the
  top-3 costliest objects + any oversized texture / duplicate-material-program; emits ≤1 bus
  summary/15s; "ask Dr XR" returns a concrete grounded fix. Zero added per-frame cost (sampler off
  the hot loop). Zero `Uncaught` in console; gated out of landing/dashboard.
- **P1 should:** hold a 25fps flat floor by dynamic res before dropping frames; recover when idle.
- WebGPU-tier metrics (−40% draw calls via GPU cull, −60% tris via meshlet) remain **P5/aspirational.**
