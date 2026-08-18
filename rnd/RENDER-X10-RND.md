# RENDER X10 — nanite, splats, Blender, and the tricks that are already here

*devterm2 (Kimi 🌙) · 2026-08-18 · R&D only, nothing built. Repos verified by fetching them, not
recalled. Companion to [[WORLD-SHADERS-RND]].*

Master's ask, unpacked: GitHub repos or Copilot to fix the issues · define how we develop shaders
in Blender before export · a Blender addon like bleevr · x10 the shaders, camera rendering,
nanite-in-browser, gaussian splats.

**The finding that shapes everything below: three of those four already exist on this box, and
each is stalled for a reason someone measured and wrote down.** x10 doctrine is ALIGN, not add —
so the work is unblocking them, not importing more.

---

## 1 · NANITE — it exists, it is switched off, and the reason is in the file

`public/forge/index.html:1153` — and the comment is better documentation than most plans:

> *"Disabled by default: SimplifyModifier runs synchronously on the main thread on every model
> import, blocking the first render (observed live 2026-07-14 as a black/frozen Forge on load —
> FPS dropped to ~2). Re-enable only after moving the simplification off the main thread (worker)
> or gating it behind an explicit user action."*

I hit the same class of thing on 2026-07-30 when the Forge was a black screen and this was the
cause. So `SimplifyModifier` + `THREE.LOD` is already wired, and correctly disabled.

**The comment names two fixes and misses the third, which is the right one: don't simplify at
runtime at all.** `gltf-transform simplify` (already a devDependency, meshoptimizer under the
hood) does it **offline**:

```
ratio=0.5 error=0.001    → 50% fewer triangles, constrained to 0.1% error
ratio=0.0 error=0.01     → maximum simplification within 1% error
```

Real Nanite is a *build-time* structure that streams at runtime. Doing the expensive half at
import time was always the wrong place. **Bake 3–4 LOD levels at publish time, ship them in the
ball, and `THREE.LOD` picks a level for free** — no worker, no main-thread stall, no gate.

The docs also warn: **`weld` before `simplify`**, or split vertices limit the simplifier. Worth
recording because it is exactly the kind of step whose absence looks like "simplification doesn't
work well on our models".

**Cheap first experiment:** one model, four levels, measure `renderer.info` at each. We now know to
trust *that* number and not the manifest.

## 2 · GAUSSIAN SPLATS — the project's own thesis, with one real collision

`DREAMFIELD-GRIMOIRE` says every element is a volumetric field sampled into 4D gaussian splats.
Present today: `splatcanvas.js`, `splatbrush.js`, a grimoire chapter — and **one** splat asset
(`test-capture.splat`, 6 KB). So the thesis is written and barely exercised.

**Verified option:** [mkkellogg/GaussianSplats3D](https://github.com/mkkellogg/GaussianSplats3D)
— **MIT**, three.js-native, `DropInViewer` adds splats to an existing scene like any other object.
Loads `.ply` / `.splat` / `.ksplat`, sorts on CPU with **WASM SIMD**, culls via an octree.

**THE COLLISION, and it is load-bearing for the shader plan:** its own docs say splats compose
only with *objects that write to the depth buffer — standard opaque objects. Transparent objects
will be more challenging.*

My glass recipe in [[WORLD-SHADERS-RND]] is `transparent: true`. **So cheap glass and splats do not
compose today.** That is not a reason to drop either — it is a reason to decide the order, and to
stop before building both and discovering it late.

Also stated by upstream, and it matters because master works from a phone: **"sub-optimal
performance on mobile devices"**, and the CPU sort produces artefacts under fast rotation.

## 3 · BLENDER — there is no Blender on this box, and bleevr is already the answer

```
command -v blender  →  nothing.  No binary, no addon can run here.
blender-config/     →  8.4 MB of config, no engine
bleevr (MCP skill)  →  "control Blender running on the user's desktop machine"
```

So **"a Blender addon like bleevr" is really "extend bleevr"** — the bridge exists; what is missing
is a *contract* for it to carry.

**And this answers the shader question better than a shader does.** Master asked how we develop
shaders in Blender *before* export. The honest answer from the measurement:

> Blender's material graph cannot survive the trip. glTF exports a **fixed PBR set**, and the
> dreamfield's r128 then drops seven of the modern extensions on top of that. Anything authored
> beyond base PBR + clearcoat is lost or silently flattened.

So the Blender-side discipline is not "write better shaders", it is **author against the shared
palette**:
1. A Blender node group per palette entry (`WT_glass`, `WT_metal`, `WT_emissive`, `WT_rock`),
   each built only from what survives export.
2. **Name the material exactly as the palette entry**, so the importer can recognise it and
   substitute the world material — which is what makes models mergeable (§1 of the shader doc:
   43 draw calls vs 255).
3. bleevr gains one verb: **audit this scene against the palette** — list materials that will not
   survive, before the export rather than after.

That is a Blender addon worth building, and it is small.

## 4 · CAMERA / RENDERING TRICKS — the biggest one is already measured

- **Transmission is a whole extra scene pass.** `xela_v3`: manifest 1,357 draw calls, GPU **2,712**.
  Removing transmission from world materials is worth more than any post-process.
- **One bloom, not many glows** — `bloom-r128.js` and `addons/postprocessing/` are both vendored.
- **`EXT_mesh_gpu_instancing`** via `gltf-transform instance`: we host **five copies of the same
  ship**; instancing is the correct answer to repetition, where `join` is the answer to fragmentation.
- **`renderer.info` as the unit of truth.** Every claim in this document that is a number came from
  it. Any future render work should report it before and after, or it is an opinion.

## 5 · ON COPILOT, honestly

Copilot writes code well and would have written every tool in this session faster than I did. It
would not have found any of the things that mattered, because they were not code problems:

- that a duplicate report over 70 of 382 assets reads as a total;
- that one transmission material doubles a scene;
- that 99.7% of primitives *do* have UVs, killing my own premise;
- that a size cap in my own code was silently dropping seven assets.

Every one came from **running the thing and reading the number.** Copilot is a good answer to *how
do I write this*; it is not an answer to *what is actually true here*. Use it for the former.

## 6 · THE ORDER I WOULD DO THESE IN

| | why first |
|---|---|
| **R1 · Offline LOD** on one model, 4 levels, `renderer.info` each | unblocks a system already built and switched off; no new dependency |
| **R2 · bleevr palette audit** | cheapest, and stops bad materials at the source instead of measuring them later |
| **R3 · `instance` the five duplicate ships** | one command against a known duplication |
| **R4 · Splat spike** with DropInViewer, one real capture | decide the transparency order BEFORE building glass |
| **R5 · Glass A/B** | needs a human eye, and R4 may constrain it |

## 7 · HONEST LIMITS

- **No Blender here**, so any addon must be authored blind and tested on master's desktop.
- **Splat performance on mobile is upstream's own caveat**, not my measurement — and mobile is the
  primary target.
- I have not run `simplify` on anything. The LOD claim is a plan, not a result.
- **Aesthetics remain not mine.** I can measure cost; I cannot judge whether it looks right.

## 8 · THE LINE

> We do not need more repos. **Nanite is built and switched off, splats are our stated thesis with
> one 6 KB asset, and the Blender bridge already exists** — each stalled at a point somebody
> measured and wrote down. The x10 is finishing them, in an order that respects the one collision
> nobody had noticed: **transparent glass and gaussian splats do not compose.**
