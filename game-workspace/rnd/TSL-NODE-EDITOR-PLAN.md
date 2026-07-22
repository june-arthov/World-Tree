# TSL Node-Based Shader Editor — Cathedral Plan

**A founder proposal for the World-Tree / Dreamballz Forge.**  
**Status:** nave complete; full editable construction paused pending your consecration.  
**Safe cornerstone laid:** read-only 3D mirror (`nodegraph.js`) shipped in `98ed1cb`.  
**Consecrated approach:** **B — TSL-first with WebGPU flag**.

---

## 1. Vision

We will turn the Forge into a browser-native **Blender-style shader-node cathedral**:

- Artists open a material, see its node graph, edit values, add nodes, drag wires, and watch the mesh update.
- The same graph round-trips to Blender via the existing `.mat.json` sidecar.
- The graph compiles to **Three Shading Language (TSL)** and renders through `WebGPURenderer`.
- Until the whole Forge migrates, a separate **TSL preview panel** proves the translation on a sphere/teapot while the main scene stays on stable WebGL2.
- A renderer seam (`?gpu=webgpu`) lets power users opt into native TSL materials on the main scene first, without forcing the default path to change.

This is a **cathedral, not a shed**: the foundation must outlive the scaffolding. The node model, the round-trip contract, and the renderer seam are the load-bearing walls; the 2D canvas, the 3D mirror, and the property panel are ornament that can be swapped later.

---

## 2. What Is Already Built (the Nave)

| Piece | Location | State |
|-------|----------|-------|
| Blender node-graph sidecar push | `server/services/blender-live.js` `/api/forge/live/:room/mat` | Live — `.mat.json` carries `{materials:[{name,nodes,connections}]}` |
| Forge fetch + 2D canvas | `public/forge/index.html` ~l.4793 | Live — draws nodes, connections, click-select |
| GLSL compiler | `public/forge/index.html` `snCompile()` ~l.4975 | Live — bakes values to GLSL literals for a subset of Blender nodes |
| Apply to selection | `public/forge/index.html` `snApplyToSelected()` | Live — writes `userData._shaderGraph` and applies `ShaderMaterial` |
| Manifest round-trip | `public/forge/index.html` `buildSceneManifest()` | Live — emits `shader_graphs` array |
| Server ingest | `server/services/forge-ingest.js` | Persists `manifest.json` raw; does **not** index `shader_graphs` yet |
| Read-only 3D mirror | `public/forge/index.html` `snMirror3D()` + `nodegraph.js` | **Laid** — `🪞 mirror` button summons the graph in 3D |
| WebGPU spike | `public/forge-webgpu-spike/index.html` | Proven — r168 `WebGPURenderer`, async init, addon-compatible |
| TSL/WebGPU builds | `public/editor/build/three.tsl.js`, `public/vendor/three168/three.webgpu.min.js` | Available; not loaded by Forge |
| W1 renderer-swap note | `game-workspace/bridge/to-merlin/WEBGPU-W1-FORGE-SWAP.md` | Ready to apply when Forge is at a clean commit |
| Prior plan | `rnd/TSL-NODE-EDITOR-PLAN.md` | Draft; this document supersedes it |

You consecrated the nave by verifying materials, tone mapping, and IBL. The following plan is the blueprint for everything above the roofline.

---

## 3. The Node Graph Model (Load-Bearing Contract)

The **canonical graph** is the data that travels between Blender, the Forge, and the renderer. Everything else is a view of this graph.

### 3.1 Graph document

```jsonc
{
  "name": "Copper_Dome_Material",
  "origin": "blender-4.2",
  "nodes": [ /* node */ ],
  "connections": [ /* connection */ ],
  "viewport": { "pan": [x,y], "zoom": 1.0 }
}
```

### 3.2 Node

```jsonc
{
  "name": "Noise.001",          // stable id within the graph
  "type": "TEX_NOISE",          // Blender node type id
  "location": [340, 120],        // Blender canvas coords (UI only)
  "inputs": {
    "Scale": 5.0,
    "Detail": 2.0,
    "Roughness": 0.5
  },
  "outputs": ["Fac", "Color"],
  // node-type payload
  "color": [0.8, 0.3, 0.1],
  "value": 0.5,
  "operation": "ADD",
  "blend_type": "MIX",
  "image": "textures/rust.jpg",
  "ramp": [ [0, [0,0,0,1]], [1, [1,1,1,1]] ]
}
```

Rules:
- `name` is unique within the graph and never changes during an editing session.
- `type` is the Blender identifier. The Forge maintains a translation table to its own node definitions.
- Unknown types round-trip untouched so Blender does not lose data.

### 3.3 Connection

```jsonc
{
  "from_node": "Noise.001",
  "from_socket": "Fac",
  "to_node": "Mix.002",
  "to_socket": "Fac"
}
```

### 3.4 Runtime in-memory model

```js
// Pure, renderer-agnostic data structure used by all views and compilers
const graph = {
  name,
  nodes: Map<name, Node>,
  connections: [{from_node, from_socket, to_node, to_socket}],
  // cached DAG helpers
  dependents: Map<nodeName, Set<nodeName>>,
  resolved: Map<socketId, Value|Expression>
};
```

A `NodeDefinition` registry maps `type` → metadata:

```js
NodeRegistry.register('TEX_NOISE', {
  category: 'texture',
  inputs: { Scale:'float', Detail:'float', Roughness:'float', Distortion:'float' },
  outputs: { Fac:'float', Color:'color' },
  editor: NoiseNodePanel,
  glsl: emitNoiseGLSL,
  tsl: emitNoiseTSL
});
```

This registry is the single point of truth for:
- Canvas node appearance
- Validation
- GLSL code generation (fallback)
- TSL code generation (consecrated path)

---

## 4. The TSL Compile Path

Three Shading Language (`TSL`) is a JavaScript graph API that builds GPU programs. In three.js r168+ it requires `WebGPURenderer` (with a WebGL2 fallback). The compile path has two backends from the same source graph; TSL is the primary, GLSL is the compatibility fallback.

### 4.1 Two-compiler architecture

```
Blender .mat.json
       │
       ▼
┌─────────────────┐
│  Graph Model    │  (renderer-agnostic)
│  (section 3)    │
└────────┬────────┘
         │
    ┌────┴────┐
    ▼         ▼
TSL compiler  GLSL compiler
    │            │
    ▼            ▼
MeshPhysicalNodeMaterial  ShaderMaterial
(WebGPURenderer)          (WebGLRenderer)
```

### 4.2 TSL compiler (primary path)

A new `nodesToTSL(graph)` function returns a TSL node expression:

```js
import * as TSL from '/editor/build/three.tsl.js';

function nodesToTSL(graph) {
  const ctx = { graph, cache: new Map(), uniforms: new Map() };
  const colorNode = resolveSocket(ctx, 'Material Output', 'Surface');
  return { colorNode, uniforms: ctx.uniforms };
}
```

Resolver rules:
- If a socket has a connection, recurse to the source node.
- If not, return the node's default value or a uniform.
- Each unique editable scalar/color gets a `TSL.uniform()` so live edits do not rebuild the node graph.

Emitter examples:

| Blender node | TSL expression |
|--------------|----------------|
| RGB | `TSL.color(r,g,b)` |
| VALUE | `TSL.float(v)` |
| MATH/ADD | `TSL.add(a, b)` |
| MIX_RGB/MIX | `TSL.mix(a, b, TSL.float(fac))` |
| TEX_NOISE | `TSL.noise(uv().mul(scale))` (r168+ fallback to simplex/fbm helper if needed) |
| TEX_IMAGE | `TSL.texture(map, uv())` |
| BSDF_PRINCIPLED | Build `MeshPhysicalNodeMaterial` and assign `colorNode`, `roughnessNode`, `metalnessNode`, etc. |
| OUTPUT_MATERIAL | Return the resolved surface color node. |

The TSL compiler targets a **preview sphere first**, not the whole scene. This de-risks WebGPU while training the translation layer.

### 4.3 GLSL compiler (compatibility fallback)

Reuse and harden the existing `snCompile()` for users on WebGL-only browsers:

1. Topologically sort nodes by connections.
2. For each output socket, emit a GLSL function or variable.
3. Bake literals (`color`, `value`, noise parameters) into the shader text.
4. Produce one `fragmentShader` string.
5. Build `THREE.ShaderMaterial({ vertexShader: SN_VERT, fragmentShader, uniforms:{} })`.

Limits today:
- No runtime uniforms → every tweak recompiles the shader.
- No texture sampling beyond hard-coded image paths.
- No true PBR integration; it draws a custom shader on top of the mesh.

Hard next steps:
- Add a small uniform table for editable scalars/colors so tweaks do not require recompile.
- Map common outputs to a PBR-compatible shader (baseColor, roughness, metallic, normal).

### 4.4 Material seam

Until the whole Forge is WebGPU-native, a selected mesh can show either:

- **WebGPU (TSL):** `MeshPhysicalNodeMaterial` when the W1 flag is active.
- **WebGL fallback:** baked GLSL `ShaderMaterial` (editable, fast, limited).
- **Preview panel:** `MeshPhysicalNodeMaterial` on a sphere/teapot in a side panel.

---

## 5. Runtime Architecture — The Renderer Seam

The Forge must **not** be forced onto `WebGPURenderer` until we choose it. The seam keeps both renderers possible.

### 5.1 Current state

- Main renderer: `WebGLRenderer` (three168 ESM).
- Post-processing: `EffectComposer` + GLSL passes (`UnrealBloomPass`, `SSAOPass`, custom `camfxPass`).
- XR: WebGL XR path.
- Addons: `OrbitControls`, `TransformControls`, `GLTFLoader`, `RGBELoader`, `Sky`, etc.

### 5.2 Proven safe path (W1, from `game-workspace/bridge/to-merlin/WEBGPU-W1-FORGE-SWAP.md`)

The WebGPU spike proves:
- `WebGPURenderer` initializes and renders standard materials.
- Addons work (controls, loader, meshopt).
- But `EffectComposer`/`camfxPass`/`Sky.js` are GLSL and must be disabled or ported on the WebGPU path.

W1 implementation (ready to apply when the file is clean):

1. Add a `?gpu=webgpu` flag to `/forge/`.
2. If flagged, create `THREE.WebGPURenderer({...})` and `await renderer.init()` before the first frame.
3. On the WebGPU path, render directly (`renderer.render(scene, camera)`) with post-processing disabled.
4. Default path remains unchanged `WebGLRenderer`.

### 5.3 How the seam serves the node editor

```
/forge/?gpu=webgpu
    │
    ├─ main scene renders with WebGPURenderer
    │   └─ scene meshes can use MeshPhysicalNodeMaterial (TSL)
    │
    └─ shader-node editor renders TSL materials natively

/forge/ (default)
    │
    ├─ main scene renders with WebGLRenderer
    │   └─ edited meshes show GLSL ShaderMaterial
    │
    └─ shader-node editor shows TSL preview in a separate WebGPU canvas
```

This means the node editor can deliver TSL value **before** the whole Forge migrates.

---

## 6. UI/UX Design

### 6.1 Existing 2D canvas (section of `public/forge/index.html`)

Already renders nodes and wires. Enhancements needed:

- **Selection:** click-select (exists), shift-multi-select.
- **Pan/zoom:** exists via wheel and drag.
- **Node creation:** context menu or palette sidebar with categories.
- **Node deletion:** Delete key / right-click.
- **Wiring:** drag from an output socket to an input socket.
- **Property panel:** existing bottom panel expanded per node type.
- **Compile button:** re-run GLSL compiler.
- **TSL preview toggle:** open a floating WebGPU preview panel.

### 6.2 3D mirror (cornerstone laid)

The `🪞 mirror` button now summons the graph as glowing spheres and links via `nodegraph.js`. Future work:

- Sync selection: click a 3D node → highlight the 2D node; click a 2D node → highlight the 3D node.
- Show live pulse on nodes whose values changed.
- Optional: drag 3D nodes to re-layout (but do not change the canonical graph).

This mirror is **read-only** by design. It is a contemplative view of the cathedral, not a construction crane.

### 6.3 Property panel per node type

| Node type | Editable fields |
|-----------|-----------------|
| RGB | color picker → `[r,g,b]` |
| VALUE | number input |
| MATH | operation dropdown + value1/value2 |
| MIX_RGB | blend_type + fac + color1/2 |
| TEX_NOISE | scale, detail, roughness, distortion |
| BSDF_PRINCIPLED | base color, metallic, roughness, ior, etc. |
| VALTORGB | color ramp stops |

### 6.4 TSL preview panel

A small floating panel (`#tsl-preview`) with:
- Its own canvas.
- Its own `WebGPURenderer` (or reuse the main WebGPU renderer if W1 is active).
- A rotating sphere/teapot using the TSL-compiled material.
- A label showing backend (`webgpu` / `webgl` fallback) and compiler warnings.

---

## 7. Phased Construction

This is the schedule for the **consecrated Approach B**. Each phase is a shippable milestone.

### Phase 0 — Consolidate the Foundation (this week)

- [x] Halt all editable editor code (done per your instruction).
- [x] Lay read-only 3D cornerstone (`nodegraph.js` mirror, commit `98ed1cb`).
- [x] Approve this plan (Approach B — TSL-first with WebGPU flag).
- [ ] Promote this plan to `game-workspace/rnd/TSL-NODE-EDITOR-PLAN.md` and bless it.

**Exit criteria:** Plan file committed; you, master, have laid the cornerstone.

### Phase 1 — TSL Preview Panel (WebGPU)

Goal: prove TSL translation without touching the main renderer.

- [ ] Extract node editor scaffolding into `public/forge/lib/shader-graph/`.
- [ ] Introduce `NodeRegistry` and canonical graph model.
- [ ] Load `three.tsl.js` and `three.webgpu.min.js` on demand in the Forge.
- [ ] Implement `nodesToTSL(graph)` for a subset of Blender nodes (RGB, VALUE, MATH, MIX_RGB, TEX_NOISE, BSDF_PRINCIPLED, OUTPUT_MATERIAL).
- [ ] Create floating preview panel with its own `WebGPURenderer` and a sphere/teapot.
- [ ] Surface compiler errors/warnings.
- [ ] Fallback: if WebGPU unavailable, show "WebGPU not available on this device" instead of breaking.
- [ ] Update `docs/scene_manifest_v1.schema.json` with typed node/connection definitions.

**Exit criteria:** Open a pushed Blender material → TSL preview sphere renders the same pattern as the 2D canvas.

### Phase 2 — W1 Renderer Swap + TSL on Scene Meshes

Goal: power users can see TSL materials on the actual scene via `?gpu=webgpu`.

- [ ] Apply W1 renderer swap behind `?gpu=webgpu`.
- [ ] On WebGPU path, disable GLSL post-processing and render directly.
- [ ] Promote TSL-compiled materials from preview panel to real `MeshPhysicalNodeMaterial` on selected meshes.
- [ ] Keep default `/forge/` on `WebGLRenderer` with GLSL fallback.

**Exit criteria:** `/forge/?gpu=webgpu&scene=<id>` renders edited node materials on scene meshes.

### Phase 3 — Editable Node Graph

Goal: artists can edit existing Blender node graphs and see them render.

- [ ] Add inline editors for RGB, VALUE, MATH, MIX_RGB, TEX_NOISE, BSDF_PRINCIPLED.
- [ ] Add uniform table so simple tweaks do not recompile the whole shader.
- [ ] Persist edits to `userData._shaderGraph` and `scene_manifest.json`.
- [ ] Server-side: index or validate `shader_graphs` in scene record.

**Exit criteria:** Edit noise scale in the panel → TSL preview updates → (on WebGPU flag) scene mesh updates.

### Phase 4 — Node Creation, Deletion, Wiring

Goal: artists can build graphs from scratch, not just edit imported ones.

- [ ] Palette sidebar with node categories.
- [ ] Drag-to-create nodes.
- [ ] Drag-to-connect sockets.
- [ ] Delete key / backspace to remove nodes.
- [ ] Auto-layout button.
- [ ] Expand TSL/GLSL emitters to cover more Blender nodes (image texture, normal map, bump, Fresnel).

**Exit criteria:** Build a procedural material from an empty graph and apply it to a mesh.

### Phase 5 — WebGPU Default (Optional Cathedral Roof)

Goal: TSL materials render natively on scene meshes for everyone.

- [ ] Port or replace GLSL post-processing with node `PostProcessing`.
- [ ] Port `Sky.js`/`camfxPass`/bloom to TSL/WebGPU equivalents.
- [ ] Verify XR path on WebGPU.
- [ ] Gradually make WebGPU the default once stability is proven.

**Exit criteria:** `/forge/` opens a scene and all materials are node materials.

---

## 8. File Touches

| File | Purpose |
|------|---------|
| `game-workspace/rnd/TSL-NODE-EDITOR-PLAN.md` | This plan (living document) |
| `public/forge/index.html` | Node editor UI, registry wiring, compilers, preview panel, W1 flag wiring |
| `public/forge/lib/shader-graph/` | **New:** `graph-model.js`, `node-registry.js`, `glsl-emitter.js`, `tsl-emitter.js`, `preview-panel.js` |
| `public/forge/lib/nodegraph.js` | 3D mirror (reuse; minor hooks for selection sync) |
| `docs/scene_manifest_v1.schema.json` | Typed `shaderGraph`, `node`, `connection` definitions |
| `server/services/forge-ingest.js` | Index or at least validate `shader_graphs` |
| `server/services/blender-live.js` | Accept round-tripped node graphs back to Blender if desired |
| `public/forge-webgpu-spike/index.html` | Reference for W1 renderer swap |

Recommended extraction: the node editor should move out of `index.html` into `public/forge/lib/shader-graph/` as soon as Phase 1 begins. `index.html` becomes the mount point.

---

## 9. Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| WebGPU unavailable / unstable on user hardware | High | Preview panel degrades gracefully; default renderer stays WebGL2; `?gpu=webgpu` is opt-in. |
| TSL API changes across three.js versions | Medium | Pin to vendored r168 builds; isolate TSL emitters behind registry. |
| Node graph data diverges from Blender | High | Blender node types round-trip untouched; Forge only edits known fields. |
| Scope creep: building a full graph editor framework | High | Reuse existing canvas and nodegraph.js; do not import Rete/LiteGraph unless proven necessary. |
| GLSL compiler cannot express a node | Medium | Emit a hot-pink fallback and log a warning; do not crash. |
| `index.html` grows too large | Medium | Extract to `public/forge/lib/shader-graph/` in Phase 1. |
| Full WebGPU migration breaks post-processing / XR | High | Keep WebGPU behind `?gpu=webgpu` until W2+ ports land. |

---

## 10. Decision Points Already Consecrated

1. **Approach:** **B — TSL-first with WebGPU flag**.
2. **Scope of Phase 1:** TSL preview panel first; editable values follow in Phase 3.
3. **Priority:** To be set by you, master, when you hand the file back for Phase 1.

---

## 11. Appendix A — Minimal Node-to-TSL Mapping

```js
const TSL_MAP = {
  RGB:           (n) => TSL.color(...n.color),
  VALUE:         (n) => TSL.float(n.value),
  MATH:          (n, a, b) => ({ ADD:TSL.add, MULTIPLY:TSL.mul, SINE:TSL.sin }[n.operation]||TSL.add)(a,b),
  MIX_RGB:       (n, a, b, fac) => TSL.mix(a, b, TSL.float(fac)),
  TEX_NOISE:     (n, uv) => TSL.noise(uv.mul(TSL.float(n.inputs.Scale))),
  TEX_IMAGE:     (n, uv, map) => TSL.texture(map, uv),
  BSDF_PRINCIPLED: (n, color) => ({ colorNode: color }),  // consumed by material builder
  OUTPUT_MATERIAL: (n, surface) => surface
};
```

---

## 12. Appendix B — Proposed Schema Addition

Add to `docs/scene_manifest_v1.schema.json`:

```json
"shaderGraph": {
  "type": "object",
  "required": ["name", "nodes", "connections"],
  "properties": {
    "name": { "type": "string" },
    "origin": { "type": "string", "description": "Source app/version, e.g. blender-4.2" },
    "viewport": {
      "type": "object",
      "properties": {
        "pan": { "type": "array", "minItems": 2, "maxItems": 2, "items": { "type": "number" } },
        "zoom": { "type": "number" }
      }
    },
    "nodes": {
      "type": "array",
      "items": { "$ref": "#/definitions/shaderNode" }
    },
    "connections": {
      "type": "array",
      "items": { "$ref": "#/definitions/shaderConnection" }
    }
  }
},
"shaderNode": {
  "type": "object",
  "required": ["name", "type"],
  "properties": {
    "name": { "type": "string" },
    "type": { "type": "string" },
    "location": { "type": "array", "minItems": 2, "maxItems": 2, "items": { "type": "number" } },
    "inputs": { "type": "object" },
    "outputs": { "type": "array", "items": { "type": "string" } },
    "color": { "$ref": "#/definitions/color3" },
    "value": { "type": "number" },
    "operation": { "type": "string" },
    "blend_type": { "type": "string" },
    "image": { "type": "string" },
    "ramp": { "type": "array" }
  }
},
"shaderConnection": {
  "type": "object",
  "required": ["from_node", "from_socket", "to_node", "to_socket"],
  "properties": {
    "from_node": { "type": "string" },
    "from_socket": { "type": "string" },
    "to_node": { "type": "string" },
    "to_socket": { "type": "string" }
  }
}
```

---

*End of plan. The cornerstone is in place; Approach B is consecrated. Awaiting your word for Phase 1.*
