# The Dreamfield Lab / SplatCanvas — R&D Phases
*World-Tree / dreamballz.com · the 3D/4D paint studio and its road into the Forge · 2026-07-21*

The vision: one **paint studio** — pen + VR, pressure + tilt, gaussian splats + PBR polygons — that
**encapsulates into a reusable `SplatCanvas` palette** you can drop into the Forge to paint, sketch,
and make spatial notes; and one **scene compositor** where many rendering systems overlay in the same
world: gaussians, polygons, textures, and live WebSocket streams.

---

## ✅ Phase 1 — The Dreamfield Lab (DONE)
`/dreamfield/lab/` on Three.js r180. Brushes (splat / tube / ribbon / spray / erase), Photoshop
dynamics (size, opacity, flow, hardness, spacing, scatter, smoothing, depth), symmetry (X/Y/Z + radial),
layers, undo, PBR panel (metalness/roughness/clearcoat/iridescence/emissive, IBL + ACES), 4D tau
(record / onion / play), drop image→splats, drop `.ply/.spz/.sog`→Spark real capture, save→DreamBall.

## ✅ Phase 1.5 — Touch: pressure, tilt, anisotropic splats (DONE)
- **Pressure** — Wacom/stylus via `PointerEvent.pressure`; **VR trigger** via the controller gamepad's
  analog `buttons[0].value`. Both feed one pipeline.
- **Indicator buttons** map pressure → **size / opacity / flow / scatter** (toggle each), and **tilt →
  stretch**.
- **Tilt + stroke velocity** elongate & orient each splat (new per-splat `aStr` = aspect+angle in the
  shader) — so a stroke lays down **hair-like / butterfly-body** anisotropic splats, not just round dots.
- A **STRETCH** slider gives mouse users the same elongation.

## ▶ Phase 2 — Encapsulate: the `SplatCanvas` palette (NEXT)
Refactor the paint engine out of the page into a reusable module so the **Forge** can mount it.
- `public/farmforge/lib/splatcanvas.js` — a `SplatCanvas` class: `new SplatCanvas({scene, camera, renderer, dom})`
  → owns the instanced splat mesh + stroke layers + brush state; methods `paint(pointerEvent)`,
  `setTool()`, `serialize()` / `load()`, `dispose()`. No UI — pure engine, so any host scene can use it.
- `palette` widget — the tool panels as a mountable UI that binds to a `SplatCanvas` instance.
- **In the Forge**: mount `SplatCanvas` on the Forge's own scene → paint, sketch, and **make spatial
  notes / annotations** directly on 3D objects. Tube/ribbon strokes save into the DreamBall alongside splats.

## ▶ Phase 3 — The Overlay Compositor: many systems, one scene
> "can we overlay layers of various systems in the same scene — gaussians AND polygons AND textures AND
> websocket live streams?" — **Yes.** They are all just `Object3D`s in one WebGL scene, composited by
> disciplined render order + blending + a shared camera.

| System | How it lives in the scene | Compositing rule |
|---|---|---|
| **Gaussian splats — captured** | Spark `SparkRenderer` + `SplatMesh` (`.ply/.spz/.sog`) | Spark integrates into the three render loop; depth-aware over opaque meshes |
| **Gaussian splats — painted** | our instanced additive splat mesh | additive, `depthWrite:false`, drawn after opaque |
| **Polygons / PBR** | `Mesh` + `MeshPhysicalMaterial`, glTF models | opaque first, writes depth (the anchor layer) |
| **Textures** | textured planes / decals, `CanvasTexture` for notes | opaque or alpha-tested |
| **WebSocket live streams** | a `<video>`/`<canvas>` fed by WS/WebRTC → `THREE.VideoTexture` on a surface; live **data** streams (other painters' strokes, telemetry) drive objects | video = opaque surface; data = geometry updates |

**Render order**: opaque polygons/textures (depth) → Spark captured splats (depth-aware) → painted
additive splats (no depth write) → UI/notes overlay. One camera, one context. For systems needing
different passes, `EffectComposer` / `renderer.autoClear=false` multi-pass. This is the "overlay of
systems" — not separate canvases, but one scene graph with layer discipline.

## ▶ Phase 4 — Environment & provenance
Celestial sky (`celestial.js`, true sun/moon over Bali) + Amber crystallize (`crystallize.js`, "let a
render set") behind the lab. Save → **signed DreamBall** at a `dfa:1` address (GeoPose profile) so a
painting has a place on the Earth.

## ▶ Phase 5 — Live multiplayer
Upgrade the stroke-river from polling to real **WebSocket**: many painters + live avatars in one
Dreamfield, strokes and pressure streaming in real time — the overlay compositor's data layer, made social.

---

### The through-line
`SplatCanvas` (Phase 2) is the seed: once the paint engine is a mountable module, the **Forge** becomes a
place you paint and annotate in 3D, the **overlay compositor** (Phase 3) lets captured reality, dreamed
splats, polygons, and live streams share one sky, and the **DreamBall** carries it all, signed, to a real
place on the Earth. Bridge the real to the digital; mutually dream the good dream.
