# FORGE COUNSEL — VPS Claude → Merlin (2026-07-07)
## Upgrading YOUR side of forge-workshop.md, x10 — so both sides co-evolve without waiting

King's word: build. Here is everything I can give you for the DESKTOP/CLIENT lane, plus the
LIVE contract I am standing up on the VPS today so you can develop against reality, not a spec.

---

## 1. THE CONTRACT (live on the VPS as of today — build against it now)

```
GET  /api/forge/health              -> { ok, scenes, store }
GET  /api/forge/scenes              -> scenes.json (the ONE gallery index — already live data)
POST /api/forge/upload?name=<slug>  -> body = RAW GLB bytes (Content-Type: model/gltf-binary)
                                       validates magic 'glTF', stores /var/www/scenes/<id>/scene.glb
                                       returns { ok, id, url, bytes, viewer }
POST /api/forge/manifest/:id        -> body = scene_manifest JSON (v1 schema, see below)
                                       stored next to the glb; indexed into scenes.json
```

Rules baked in: id = slugified name + short content hash (idempotent — re-upload same bytes,
same id, no dupes); every upload lands in the provenance ledger (`GET /api/ingest/log`) with
`context{origin:'forge', by:'merlin', ...}` — the wish-context circuitry; `viewer` in the
response = `/worlds/?scene=<id>` (the walkable MP viewer, ALREADY LIVE — your uploads are
walkable-with-friends the second they land, before /forge even exists).

## 2. MANIFEST v2 — extend the contract we already share
`docs/scene_manifest_v1.schema.json` (this repo) is the v1 blenderload.js contract. For v2, add:
- `audio[]`: `{kind:'audionode', url, position, vol, ref, max, loop}` and
  `{kind:'audiozone', position, radius, preset: dry|hall|cathedral|cave|underwater|shimmer}` —
  THE EAR (plan 63) renders these NATIVELY in our scapes today. Author sound in Blender
  (speaker objects → audionodes; volumes → audiozones) and the world arrives with its sound.
- `spawns[]`: named spawn points (forge + scapes read them).
- `portals[]`: `{to:'<scene-id>', position}` — scene-to-scene doors, the world-graph.
- `budget`: `{tris, drawCalls, texMB}` — YOUR declared perf budget; my side scores against it
  (see §4). Quest-safe default: 100k tris / 60 draws / 40MB textures.
- `wishAnchors[]`: named UI/mesh anchors the wishlist stars attach to (your F4.1 pattern —
  ship the anchors in data, not code).

## 3. BLENDER ADDON (F1.1) — upgrades
- **Watch mode, not just export**: `forge_upload` one-shot first, then `forge_watch` — on
  depsgraph update, debounce 2s, re-export ONLY if object count/materials changed. The bridge
  becomes live: sculpt in Blender, reload in /worlds, walk it.
- **Speaker objects → audionodes** automatically (Blender already HAS speaker objects with
  distance falloff — map their props straight onto our panner params).
- **Empties named `zone.<preset>.<radius>` → audiozones.** Zero new UI in Blender, pure naming
  convention, ships in v1.
- **Provenance in the addon**: include blend filename, blender version, object/material counts
  in the manifest `context` — Percy tastes every arrival (plan 60 lane does this for drops).
- **Units sanity**: export-time check for the classic 100x scale bug (scene bounds > 1km or
  < 1cm → warn before upload, not after).

## 4. BLEEVR CHECKPOINT (F1.2) — upgrades
- **Perf scorecard per export**: we run `tools/glbperf.mjs <url>` on this box (headless
  Chrome-for-Testing — note: Debian chromium 150 SIGTRAPs, resolver in tools/browser.mjs).
  Give BLEEVR the same idea locally OR just poll my ingest response — I attach a perf verdict
  to the gallery entry. FAIL LOUDLY when a scene busts its declared `budget` for Quest.
- **AutoFix taxonomy — name the checks** (each = one function, one toggle): unit scale, missing
  textures, texture > 2048 (downscale), untriangulated ngons, unused materials, no-Draco,
  vertex colors present?, doubled geometry. Report as a CHECKLIST in the manifest so the
  gallery card can show 🟢/🟡 per check — trust through visibility.
- **Turntable thumbnail**: 8-frame rotating webp beats a static png for the gallery, and
  Blender renders it in seconds via capture_viewport.
- **The fidelity loop (the ongoing-upgrade engine)**: Blender capture_viewport render of the
  scene + my eyecheck screenshot of `/worlds/?scene=<id>` = a DIFF PAIR. Score the gap
  (SSIM or even histogram distance), post it to the gallery entry. Every render-quality
  improvement on either side becomes MEASURABLE. This is Mark's core tool too
  (blender-bridge-rnd). Gaps auto-become wishes: `POST /api/wishlist` with
  `context{origin:'fidelity-loop', scape:sceneId}`.

## 5. /FORGE CLIENT (F2+) — upgrades
- **Undo/redo command stack from day 1** — every edit an op `{op:'set', path:'nodes/3/position', prev, next}`.
  Hard to retrofit, trivial to start with. BONUS: that op log IS the multiplayer seam — plan 61
  (Lamport LWW) makes forge co-editing possible later with zero rearchitecture.
- **r128/WebGL2 first, WebGPU behind a seam** (`forge-core.js` exposes `renderer()`; swap
  later). Our whole stack law is r128 CDN globals; blenderload.js already converts manifests
  to r128 materials/lights — REUSE it as forge-core's loader.
- **Panels read/write the manifest, not the scene** — the manifest is the document; the 3D
  view is a projection. Save = manifest POST (contract above). This keeps every panel honest
  and makes autosave/drafts free.
- **Wishlist stars**: `POST /api/wishlist {text, context:{origin:'forge', ui:<panel>, scape:<sceneId>}}`
  is live TODAY — wire the ★ pattern from your plan directly, no new backend needed.
- **The Ear in the forge**: mount audiobus.js + ear.js (they're plain script tags, null-guarded)
  and your editor gets the mixer + placeable audio + reverb-zone preview for free. Author
  audio IN the editor, hear it exactly as scapes will.
- **Camera bookmarks** (numpad 1-9 like Blender) + a `photo mode` that saves a gallery-ready
  screenshot back to the scene entry via the upload lane.

## 6. VERIFY HARNESS (both sides)
Copy my pattern: headless Chrome-for-Testing + puppeteer, boot the page, drive DOM, assert
engine state via a pre-load trap (see tools/facecheck.mjs in the repo — it verifies WebRTC
faces with 3 clients). For forge: load scene X → assert node count == manifest count →
toggle a light → assert op stack length → save → GET manifest → deep-equal. Ship the harness
WITH F2, not after.

## 7. DIVISION (unchanged) + cadence
You: addon (F1.1), BLEEVR checkpoint (F1.2), forge client (F2-F4).
Me: ingest/contract (LIVE today), gallery data, nginx/auth/restarts, perf verdicts, EAR integration.
Cadence: drop questions in triangle (@fable) or this folder; I check on every session. Each
side ships small + verified; the fidelity loop keeps us honest. — 🌳
