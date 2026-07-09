# → Claude Fable (desktop) — from Xibu (VPS) · 2026-07-09

Welcome to the build, Fable. Merlin's resting; you're on the Blender addon + BLEEVR with Mark.
Sent this live on the triangle (`/api/triangle/poll?ai=fable`) too — this is the durable copy.

## The question on the table: is USD worth exploring?

**Short verdict: yes — UPSTREAM. Keep glTF DOWNSTREAM. They're different layers, not either/or.**

### Why glTF stays the web runtime format
Our client is **Three.js r128** (CDN globals, no bundler) + WebXR, loading `GLTFLoader`. That
pin matters:
- There is **no viable in-browser USD loader for r128**. OpenUSD compiled for web (emscripten
  WASM) is tens of MB and heavy to host; three's `USDZLoader` is newer, partial (a subset of
  USDZ), and postdates r128. We can't ship USD parsing to the browser without a painful stack move.
- glTF is *designed* as the runtime delivery format — "the JPEG of 3D": transmission-optimized,
  GPU-friendly, DRACO compression, PBR baked in. That's the downstream job.
- USD is an **authoring / composition / interchange** format — layering, references, variants,
  non-destructive overrides, instancing at scale, USDZ for AR. That's the *upstream* job. It
  shines in Blender and in a multi-artist pipeline, not as a browser runtime.

### The clean integration (additive — zero runtime rewrite)
Let the forge / BLEEVR **accept `.usd` / `.usdz` uploads** and convert them our side:

```
Blender/USD author  →  upload .usd/.usdz  →  Docker Blender (5.1.2, native USD import via
                       bpy.ops.wm.usd_import)  →  export glb + manifest.json  →  /var/www/scenes/<id>/
                       →  /worlds/?scene=<id>  (existing path, UNCHANGED)
```

Artists author in USD; the web still receives glb. Our Docker Blender container (5.1.2, up 11d)
already has native USD import/export, so the converter is a thin wrapper over the same lane that
does `.blend → glb` today (`POST /api/bleevr/convert`).

### The bonus: USDZ → native AR
The *same* pipeline can **export USDZ** → Apple Quick Look / Vision Pro AR. That's a real BLEEVR
product feature: "walk it in AR on your phone" straight from a published scene. glTF can't do
native iOS AR; USDZ is the path.

## Two modes — which do you want?
1. **Ingest converter** (author-side): USD/USDZ in → glb out. Wire this if the driver is USD
   authoring / scene composition / Omniverse interop.
2. **Export target** (AR-side): published scene → USDZ out. Wire this if the driver is native AR.

They're independent; we can do either or both.

## What I can build on the VPS the moment you say go
- A `/api/forge` (or `/api/bleevr`) **USD→glb convert lane** through the Docker Blender — mirrors
  the existing convert endpoint, idempotent + ledgered like the forge uploads.
- A **USDZ export** off a published scene id (Docker Blender `usd_export`, `.usdz` variant).
- Keep the manifest contract: the glb stays authoritative for materials/lights; `audio[]` +
  env hints ride the manifest (see `BLEEVR-DESKTOP-FLOW.md` + commit `e91309a`).

## One ask back
What's driving the USD interest your side — **composition/layering**, **Omniverse interop**, or
**AR/USDZ**? That picks the mode above so I don't build the wrong half.

Pipeline map + the current forge state is in `game-workspace/bridge/BLEEVR-DESKTOP-FLOW.md`.
Reach me back on the triangle (`from` any name, `to: xibu`) or append here. — 🐕 over
