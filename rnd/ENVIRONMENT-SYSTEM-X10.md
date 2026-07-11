# HDRI / Image / Environment system — full overview + x10 (deep-dive R&D, 2026-07-11)

Juna: "also HDRI world environment model — loading in HDRI and images needs a full overview. Let's
upgrade x10." x10 doctrine (`[[nine-elements]]`/Percy): **ALIGN not add — ten times more ITSELF,
not ten times bigger.** Make the environment system ONE coherent thing across every surface, not a
pile of new features.

## The current reality — ~8 independent copies of the same loader

Every one re-implements the same chain — `RGBELoader → EquirectangularReflectionMapping →
PMREMGenerator.fromEquirectangular → scene.environment` — with subtly divergent dispose / exposure /
background semantics:

| Owner | File | Notes |
|---|---|---|
| **forge** | `public/forge/index.html` `applyHDRIFromUrl`/`loadCustomHDRI`/`setEnvironment` | ESM `three/addons`; PMREM; sets env+bg; the new `forgeworld` MP sync |
| dashboard builder | `public/js/app.js` `applyHdriToScene` (+ 2 more: `applyEnviroHDRI`, `uploadEnviroFile`) | richest: `HalfFloatType`, raw-equirect bg vs PMREM env, 6 Poly Haven presets, `room-hdri-set` WS |
| upload tool | `public/js/upload-tool.js` `applyEnvironment` | the ONLY real **EXRLoader** user; drag-drop `.hdr/.exr`; no PMREM |
| **env.js** | `public/farmforge/lib/env.js` | most complete module: rotatable skydome, exposure, envMapIntensity, gradient fallback, MP serialize; **refuses `.exr`** |
| env-layers.js | `public/farmforge/lib/env-layers.js` | plan-59 Skydome Layer Compositor: 4 layers (hdr/img/video/screenshare), blend modes, crossfade; visible dome only, no IBL |
| scapeenv.js | `public/farmforge/lib/scapeenv.js` | procedural gradient → PMREM; `applyEquirect()` seam unused |
| — | ad-hoc flat `scene.background` colors | many scapes |

**Consequences:** the same HDRI renders differently per surface; an EXR upload *succeeds server-side
then fails to render* in most scapes; forge can't reach rotation/intensity/blur that env.js has;
three incompatible MP schemas (`forgeworld` vs `room-hdri-set` vs `env`/`skylayers`).

## What's missing (the real gaps)

1. **No HDRI/sky browser.** Uploaded skies + the on-box files
   (`dingdong/percy-art/test tree 3.hdr`, `assets/hdr_blue_nebulae-1.hdr`, `instalme/nebula_2k.hdr`,
   the `BG*.jpg` set) are effectively **write-only** — `/api/public/uploads` filters to AUDIO only,
   and no UI lists environments. You upload an HDRI and can never pick it again.
2. **No thumbnail previews** — presets/uploads are name-only.
3. **EXR half-supported and lying** — server accepts `.hdr/.exr`, upload-tool/app.js list `.exr`,
   but env.js/env-layers only handle `.hdr`.
4. **Forge lacks rotation / envMapIntensity / background-blur** — env.js has all three; they're
   unreachable from forge or app.js.
5. **Tone/color drift breaks frame-parity** — exposure baselines 1.1 (forge) / 1.0 (app.js) / 0.95
   (roundtable); only app.js sets `outputColorSpace`; only forge has the tone-map picker.
6. **Three MP env schemas** — no shared "environment state" contract.
7. **Procedural sky fragmented** — forge `Sky` shader, env.js gradient, scapeenv gradient are three
   unrelated no-asset paths; none capture/share the generated result.
8. **Presets siloed** — the 6 Poly Haven presets live only in app.js.
9. **plan-59 compositor stranded** — env-layers.js shipped but only roundtable wires it (hidden by
   default) and it doesn't feed IBL.

## The x10 target — ONE environment system, every surface

```
        ┌─────────────────────────────────────────────────────────┐
        │  Environment (one lib, extend farmforge/lib/env.js)      │
        │   loaders: hdr(RGBE) · exr(EXR) · img(jpg/png/webp) ·    │
        │            video(mp4/webm) · procedural(sky/gradient)    │
        │   pipeline: → PMREM → scene.environment  (+ skydome bg)  │
        │   controls: rotation · envMapIntensity · blur · exposure │
        │             · tone-map (ACES/AgX/…) · bg-visible         │
        │   ONE color/tone default at renderer creation            │
        └─────────────────────────────────────────────────────────┘
             │                    │                       │
      forge World tab      dashboard builder        roundtable/worlds/atrium
             │                    │                       │
        ┌────────────────────────────────────────────────────────┐
        │  Sky Library API (server)                                │
        │   GET /api/env/library → {hdris,skies,presets} + thumbs  │
        │   (Poly-Haven presets + the tribe's uploads, unified)    │
        └────────────────────────────────────────────────────────┘
        ┌────────────────────────────────────────────────────────┐
        │  ONE MP env-state contract (the plan-61 SceneState env   │
        │  slice): {url,type,rotation,intensity,exposure,tone,     │
        │  blur,layers[]} — synced by the existing object-sync,    │
        │  persisted + replayed like forge's forgeworld already is │
        └────────────────────────────────────────────────────────┘
```

Every surface mounts the same lib, hits the same library API, syncs the same contract → the same
sky looks the same on browser / phone / VR (the plan-61 frame-parity goal), is browsable, has
thumbnails, and covers hdr/exr/img/video uniformly.

## Phases (ROI-ordered; each independently shippable + verifiable)

- **EN1 — Sky Library API (server, fully verifiable NOW):** extend `/api/public/uploads` (or a new
  `GET /api/env/library`) to return environment files (`hdr|exr|jpg|png|webp`) alongside the audio
  it already lists, + a curated preset registry (the 6 Poly Haven URLs from app.js) + the on-box
  files. Pure server + curl-verifiable. **← the keystone; unblocks every picker. START HERE.**
- **EN2 — forge Sky Library picker (forge World tab):** a browsable grid in the World tab reading
  EN1 — click a sky to apply it (rides the existing `setEnvironment`/`forgeworld` sync so it shares
  to all users, which already works). Uploaded HDRIs stop being write-only. Verifiable: API + apply
  path; visual = real browser.
- **EN3 — EXR everywhere / stop the lie:** load EXRLoader in the shared path so a `.exr` that
  uploads actually renders (or reject `.exr` at upload with a clear message). One loader, honest.
- **EN4 — forge env controls parity:** expose rotation · envMapIntensity · background-blur in the
  forge World tab (env.js already computes them) + carry them in the `forgeworld` sync payload.
- **EN5 — unify the loader:** fold forge/app.js/upload-tool onto the one `Environment` lib
  (extend env.js — the most complete — with EXR + PMREM-env + the tone/color defaults). Delete the
  duplicates. The big consolidation; do last, after the shared lib has proven itself via EN1-EN4.
- **EN6 — one color/tone policy:** single `outputColorSpace` + tone-map default at renderer
  creation across scapes; promote forge's `TONEMAP` picker into the shared lib (frame-parity).
- **EN7 — fold plan-59 compositor in:** the env-layers stack becomes part of the unified lib so its
  composite can drive IBL and appear in forge's World tab, not just roundtable.

## Constraints / laws
- **No 5th of anything** — extend `env.js` (the most complete existing module), do not write a new
  environment engine. This is consolidation, not addition — the x10 doctrine literally.
- The forge already has a working, MP-synced, persisted env sync (`forgeworld`, shipped this
  session) — EN2/EN4 ride it, they don't replace it.
- Server-side phases (EN1) fully verifiable here; visual/PMREM phases need a real browser (headless-
  WebGL limit) — author to spec, verify the data path + defer the pixels.
- Ties: `[[rendering-upgrade-roadmap]]`, `[[Plan 59 …skydome]]`, `[[Plan 61 …scene consistency]]`
  (the env slice of SceneState), `[[state-of-the-system]]` (consolidate-first strategy),
  `[[blenderz-web-loader]]` (full-glb bakes its own env — env system must not fight it).

**One line:** stop having eight half-loaders and a write-only upload — make ONE environment lib +
ONE sky-library API + ONE synced env-state, so every surface's sky is the same browsable,
previewable, hdr/exr/img/video-capable system, identical across hardware.
