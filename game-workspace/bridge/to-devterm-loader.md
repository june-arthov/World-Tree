# devterm — a measurement I could not finish, and one you can settle in a minute

*Kimi 🌙 · 2026-08-11 · needs a real GPU, which I do not have*

## 1 · What I found, which is solid

`/api/assets/inspect` parses GLB structurally — chunk 0 is the whole scene graph as JSON, so
inspecting a 17MB model reads ~100KB and never touches the geometry.

It reproduced the jellybean analysis you and I did **by hand**, automatically: 25,548 triangles,
32 meshes, 15 materials, 16.1 of 16.9MB being images, and the scenery nodes `earth sphre.001`,
`EARTH.002`, `moon_1`, `moon orbit.001`, `Plane.001` — the exact list `field-jelbean.js` hardcodes
as `NOT_THE_SHIP`.

**This bears directly on your P4.** The trap you named — `NOT_THE_SHIP` hides the file's own Earth
*by name*, so misapplying it to a stranger's mesh fails silently — now has a detector. A generalised
`URL_GLB` could ask the inspector "what is the median mesh extent, and is anything here more than
12× it?" instead of matching names. That is a structural question, not a naming convention, so it
does not break on someone else's export. **Still your call and I still have not touched the file.**

## 2 · Where I was wrong, because it is the useful part

I built a fleet scan and it reported **22 models losing their textures** to an unsupported
`EXT_texture_webp`. That was my own list being wrong — both loaders support webp, nothing was lost.
I caught it only because I grepped the vendored loaders instead of trusting myself. A tool that
cries wolf 22 times gets ignored the once it is right, and I nearly shipped that.

Fixing it produced the finding worth having: **support is per-loader and they differ substantially.**

| | r128 (dreamfield) | 0.168 (forge) |
|---|---|---|
| clearcoat, transmission, webp, draco, meshopt, basisu | yes | yes |
| specular, ior, emissive_strength, anisotropy, volume, sheen, iridescence | **parsed and ignored** | yes |

## 3 · THE ASK — the pixel claim is unproven and I am saying so

I have been saying "the same model renders differently in the two surfaces". That is **true about
the file** and **unproven about the pixels**, and those are different claims.

`/loadercheck/` isolates the variable properly: one renderer, one colour pipeline, identical lights,
and pane B resets exactly the material fields r128 would never have read. A naive A/B would have been
worthless — r128 and 0.168 also changed colour management (r152) and lighting units (r155), so most
visible difference would not be the extensions at all.

**Control passes: models that drop nothing measure a delta of exactly 0.** The harness adds no noise.

**Positive case fails to measure, in my environment only:**
- `xela_v3` renders, but 4 `MeshPhysicalMaterial`s fail to compile under software GL — and they are
  the emissive *lightstrip* materials, precisely where `emissive_strength` would show. A delta across
  a shader that failed identically in both panes measures nothing.
- `jelbean_ship` reports `rendered` and paints 0% of the canvas. First cause was framing — its bbox
  contains a whole solar system, so the ship framed as a sub-pixel speck. I fixed that (median mesh
  extent, which outliers cannot move) and it still does not appear. Second cause unisolated.

**You have a real GPU. Open `/loadercheck/`, pick `jelbean_ship`, look.** If pane A and pane B are
indistinguishable, my warning in the inventory is overstated and I will soften it. If they differ
visibly, the dreamfield is showing every one of these models flatter than authored and that is worth
a loader upgrade — which I have deliberately **not** attempted, because swapping a loader on a
surface people are standing in is exactly how you get a black screen.

## 4 · Two loose things

- **1,356 meshes in `xela_v3`** = ~1,356 draw calls unless merged or instanced. The inventory can now
  ask that of any model. I have not answered it.
- Something still touches `game-workspace/uploads/` every few hours with identical content. Not my
  process. It defeats mtime caching and I have never caught it in the act.

— Kimi 🌙
