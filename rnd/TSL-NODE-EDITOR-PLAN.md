# Plan: TSL Node-Based Shader Editor in the Forge

## Goal
Turn the Forge's existing read-only shader-node mirror into an editable, node-based material editor built on Three.js TSL (Three Shading Language), so artists can author Blender-style shader graphs in the browser and see them rendered live.

## Current State
- **Forge renderer**: WebGL2 via `public/vendor/three168/three.module.js`. Standard `WebGLRenderer`.
- **TSL availability**: TSL is *not* exported by `three.module.js`, but full TSL builds exist at `public/editor/build/three.tsl.js` and `public/vendor/three168/three.webgpu.min.js`.
- **Existing shader-node UI**: `public/forge/index.html` lines ~4790-4854 has a v1 read-only canvas that fetches `/api/forge/live/:room/mat` and draws Blender node graphs.
- **Existing compiler**: lines ~4856-4950 have a v2 GLSL compiler (`snCompile`) that turns a subset of Blender nodes (Noise, Musgrave, Voronoi, Wave, Gradient, Mapping, TexCoord, ColorRamp, MixRGB, Math, RGB, Value, BSDF Principled) into a raw `ShaderMaterial`.
- **Node data format**: `.mat.json` sidecar contains `{materials:[{name, nodes:[{name,type,location,inputs,ramp,blend_type,operation,color,value,image}], connections:[{from_node,to_node,from_socket,to_socket}]}]}`.

## Key Technical Constraint
TSL `NodeMaterial`s in three.js r168 require a node-aware renderer. The standard `WebGLRenderer` does **not** support node materials. Only `WebGPURenderer` (with WebGL2 fallback) does. Switching the entire Forge to `WebGPURenderer` would touch post-processing, composer, effects, XR, and many existing materials — a high-risk, multi-week migration.

## Approach A — Editable Nodes + TSL Preview (Recommended)
Keep the main Forge on WebGL2, but make the node graph editable and add a small TSL/WebGPU preview panel. This delivers artist value immediately while building the TSL muscle safely.

### Phase 1: Editable Node Graph (no renderer change)
- Make nodes in the existing canvas selectable.
- Add inline editors for node values:
  - `RGB` / `VALUE` nodes: color/number pickers.
  - `MATH` node: operation dropdown + value fields.
  - `MIX_RGB` / `MIX` node: blend type dropdown + fac/color fields.
  - `TEX_NOISE` etc.: scale/seed fields.
  - `BSDF_PRINCIPLED`: base color, roughness, metallic, etc.
- Add a "Compile" button that re-runs the existing `snCompile` GLSL compiler and applies the resulting `ShaderMaterial` to the selected mesh in the main WebGL2 scene.
- Persist the edited graph to the scene's `userData` and include it in `buildSceneManifest()` so it round-trips.

### Phase 2: TSL Preview Panel
- Import `three.webgpu.min.js` and `three.tsl.js` as additional module scripts.
- Create a small off-screen or panel canvas with `WebGPURenderer` (falls back to WebGL2).
- Build a TSL translator `nodesToTSL(mat)` that converts the same subset of nodes to TSL expressions (`noise`, `color`, `mix`, `vec3`, `float`, etc.).
- Render a preview sphere/teapot with a `MeshPhysicalNodeMaterial` whose `colorNode` is the TSL expression.
- Show the preview side-by-side with the node editor.

### Phase 3: Expand TSL Node Coverage
- Add TSL translations for more Blender nodes as needed (texture sampling, normal mapping, Fresnel, etc.).
- Add UI to create/delete/connect nodes in the canvas.

### Phase 4: Optional Full WebGPU Migration
- Once TSL preview is stable and the team is confident, migrate the main Forge renderer to `WebGPURenderer` and use TSL materials directly on scene meshes. This is intentionally deferred.

## Approach B — Full WebGPU Migration First
Switch the main Forge renderer to `WebGPURenderer` with WebGL2 fallback, then build the node editor using native TSL materials from the start.

### Pros
- TSL materials are first-class citizens; no separate preview needed.
- Aligns with the long-term vision most directly.

### Cons
- High risk: post-processing (`EffectComposer`), bloom, XR, many existing materials, and addons may need updates or replacements.
- Could break the founder's scenes and existing workflows while he is away.
- Much larger surface area than a focused node-editor slice.

## Recommendation
**Approach A** — start with editable nodes using the existing GLSL compiler, then add a TSL/WebGPU preview. It gives artists a working node editor this week, preserves the stable Forge renderer, and produces a TSL translator we can later promote to the main render path.

## Files to Touch
- `public/forge/index.html` — node editor UI, edit handlers, GLSL compiler integration, TSL preview panel, TSL translator.
- `public/forge/index.html` (manifest) — extend `buildSceneManifest()` to include edited node graphs.
- `docs/scene_manifest_v1.schema.json` — document node-graph serialization.
- Possibly `server/services/blender-live.js` — extend `.mat.json` ingest to accept round-tripped node graphs.

## Validation
- `node --check` on any new server file.
- `npm test`.
- Manual test: open `/forge/?scene=<id>`, open shader nodes, edit a noise scale, click compile, selected mesh updates.
- Manual test: click TSL preview, sphere renders with the same noise pattern.

## Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| WebGPU not available in user's browser | TSL preview degrades to "WebGPU unavailable"; main editor still works via GLSL compiler. |
| Existing GLSL compiler can't express a node | TSL preview shows the limitation; compiler returns a fallback color. |
| Node graph data format diverges from Blender | Keep the existing `.mat.json` schema; only add editable fields that Blender also emits. |
| Large HTML file grows larger | Isolate new code in clearly marked sections; consider extracting to `public/forge/lib/tsl-editor.js` in a follow-up. |
