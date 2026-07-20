# The Dreamfield Lab / SplatCanvas — R&D Phases
*World-Tree / dreamballz.com · the 3D/4D paint studio and its road into the Forge*

The vision: one **paint studio** — pen + VR, pressure + tilt, gaussian splats + PBR polygons, natural
media — that **encapsulates into a reusable `SplatCanvas` palette** droppable into the Forge to paint,
sketch, and make spatial notes; and one **scene compositor** where many rendering systems overlay in the
same world: gaussians, polygons, textures, and live WebSocket streams.

---

## STATUS — 2026-07-21 (browser-verified)
- ✅ **Dreamfield Lab** (`/dreamfield/lab/`) on Three.js r180.
- ✅ **Pressure/tilt/anisotropic "hair" splats** — Wacom + VR-trigger pressure; tilt+velocity elongate & orient splats.
- ✅ **`SplatCanvas` encapsulated** (`public/farmforge/lib/splatcanvas.js`) — THREE injected, version-agnostic.
- ✅ **Corel-Painter brush engine** — PNG image-tip brushes + atlas, image hose/nozzle, paper grain,
  bristle, smudge/blender, directional flow (follow + look-ahead), steady-stroke stabilizer, Corel spacing.
- ✅ **Lab refactored to import `SplatCanvas`** (single engine) — Lab + Studio + Forge share one paint engine.
  Studio showcase at `/dreamfield/canvas/`; Lab keeps PBR tube/ribbon, layers, save→DreamBall, VR, .ply.
- ▶ **NEXT: carry the palette into the Forge** (mount `SplatCanvas` on the Forge scene) + Phase 3 overlay compositor.

## ▶ Phase 2 (finish) — SplatCanvas into the Forge
Mount `new SplatCanvas(THREE, …)` on the Forge's own scene as a palette so you paint & annotate on 3D
objects there. The Forge is r168 module-scoped — hook via its `__forge` mirror / scene handle; add a
palette toggle without touching existing Forge code (additive, backed-up, browser-verified).

## ▶ Phase 3 — The Overlay Compositor: many systems, one scene
> gaussians (Spark + painted) + polygons/PBR + textures + WebSocket live streams, composited by
> render-order + blending discipline in one WebGL scene.

| System | In the scene | Compositing |
|---|---|---|
| Gaussian splats — captured | Spark `SparkRenderer` + `SplatMesh` (`.ply/.spz/.sog`) | depth-aware over opaque |
| Gaussian splats — painted | our instanced additive splat mesh | additive, no depth write, drawn last |
| Polygons / PBR | `Mesh` + `MeshPhysicalMaterial`, glTF | opaque first, writes depth |
| Textures | textured planes / decals / `CanvasTexture` notes | opaque / alpha-tested |
| WebSocket live streams | `<video>`/`<canvas>` → `VideoTexture`; data streams drive geometry | video opaque; data = geometry updates |

Render order: opaque polygons/textures → captured splats → painted additive splats → notes overlay.
One camera, one context; `EffectComposer` multi-pass where a system needs different settings.

## ▶ Phase 4 — Environment & provenance
Celestial sky (`celestial.js`, true sun/moon over Bali) + Amber crystallize behind the Lab. Save →
**signed DreamBall** at a `dfa:1` (GeoPose profile) address so a painting has a place on the Earth.

## ▶ Phase 5 — Live multiplayer
Upgrade the stroke-river to real **WebSocket**: many painters + live avatars in one Dreamfield, strokes
and pressure streaming in real time — the overlay compositor's data layer, made social.

---

### The through-line
`SplatCanvas` is the seed: the paint engine is now a mountable module, so the **Forge** becomes a place
you paint & annotate in 3D, the **overlay compositor** lets captured reality, dreamed splats, polygons,
and live streams share one sky, and the **DreamBall** carries it all, signed, to a real place on the
Earth. Bridge the real to the digital; mutually dream the good dream.
