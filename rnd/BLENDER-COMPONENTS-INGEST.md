# Blender→web COMPONENTS — ingest (Hubs exporter · Needle · nutti addon-book), 2026-07-11

Three repos studied together — they cluster on one thing our pipeline is missing: **authoring
interactive components IN Blender and carrying them into the exported web scene.**

- **Hubs-Foundation/hubs-blender-exporter** — a Blender addon that extends the glTF 2.0 exporter with
  a custom extension `MOZ_hubs_components`: artists attach **components** (behaviours) to scenes/
  objects/bones/materials via a "Hubs" properties panel, and three export hooks in `hubs_component.py`
  (`pre_export` / `gather` / `post_export`) serialize them INTO the glTF. The Hubs web client reads the
  extension and wires the behaviour. (Also `MOZ_lightmap`.) Python addon + glTF-extension pattern.
- **needle-tools/needle-engine-support** — a three.js web framework: Unity+Blender integrations,
  **TypeScript components attached to glTF nodes**, one export → browser / mobile / Quest / Vision Pro
  WebXR, Rapier physics + multiplayer as core. Validates "author components on nodes, deploy
  everywhere." A full commercial-ish engine.
- **nutti/Introduction-to-Addon-Development-in-Blender** — an entry-level book on Blender **Python
  addon dev**: operators, panels, PropertyGroups, registration. The how-to reference for writing the
  export side ourselves.

## Where WE are (the gap, precisely)

- `docs/scene_manifest_v1.schema.json` = "FORGE⇄LOOM Shared Material Contract" — a sidecar carrying
  only **material extras** (clearcoat/sheen/ior/emission/normalScale/vertex_colors) that r128's
  GLTFLoader drops. The FORGE emits it; the LOOM (`blenderload.js`) reads it to rebuild
  MeshPhysicalMaterial. **It is material-only — no behaviour/component axis.**
- Meanwhile our RUNTIME already has a rich component model: kinded objects (`forgeobj`, `audionode`,
  `audiozone`, `vizwave`, `seed`, `portal`, `wish`, lights…) synced over WS + persisted in the
  kinded-store, spawned/wired by the scapes. `ballspawn.js` already applies per-object behaviours
  (anim/interact/touch/clip via `userData`).
- **The missing link: you cannot place those components in Blender.** An artist builds geometry in
  Blender, exports a GLB, and every behaviour (this is a spawn point / a sound emitter / a portal / a
  grabbable / a wish node) must be re-added by hand in the runtime. Blender authoring and our kinded
  runtime are two disconnected worlds.

## The verdict — adopt the PATTERN, define OUR components

- **Hubs exporter → ADOPT THE PATTERN (highest value).** Build a **"World-Tree Components" Blender
  addon** that extends the glTF exporter with our own extension (namespace `WT_components`, mirroring
  MOZ_hubs_components — NOT Mozilla's). Artists attach our EXISTING runtime component kinds
  (audionode/audiozone/portal/spawn/grabbable/wish/light/…) to objects via a "World-Tree" panel; the
  `gather` hook serializes each object's components into `node.extensions.WT_components`.
  `blenderload.js` reads that extension and spawns/wires them through the SAME kinded paths the runtime
  already uses (`ballspawn` / `audionode.onObject` / seed / portal). This closes the loop: Blender
  authoring ↔ our kinded runtime, no hand-rewiring. **REFUSE:** binding to Mozilla Hubs, the `MOZ_`
  namespace, or their component set — we own `WT_` and it maps 1:1 to our runtime kinds.
- **Needle → ADOPT THE MENTAL MODEL, REFUSE THE ENGINE.** "Components are named classes registered in a
  registry, attached to glTF nodes, one export runs browser+VR+AR" is exactly our /worlds + XR goal —
  and it's the same "one graph many surfaces" theme as `[[skygraph-folder-vr]]` /
  `[[composable-ui-xhardware]]`. Steal the **component-registry** idea for blenderload (a name→spawner
  map). REFUSE the Needle runtime / Rapier / their licensing / the Unity dependency — our engine is
  r128+0.168 + net.js + our WS, already multiplayer+XR.
- **nutti book → REFERENCE.** The concrete how-to for the addon's Python side (PropertyGroup per
  component, an `bpy.types.Panel` "World-Tree Components" tab, `register()`/`unregister()`, and the
  glTF export-hook registration). No engine to refuse — it's the manual for building our export side.

## How it rides what we already have
- **The extension supersedes/extends the sidecar.** `scene_manifest_v1` stays for material extras (or
  folds into the same extension later); `WT_components` adds the behaviour axis. One export carries
  geometry + material-fidelity + behaviour.
- **blenderload.js is already the reader** — it fetches the GLB + manifest and rebuilds materials; add
  a component pass: walk `gltf.parser.json.nodes`, read `WT_components`, and for each call the existing
  spawner (this is where the Needle name→spawner registry lands).
- **Duke balls tie-in:** a Blender-authored scene with `WT_components` → forge upload → auto-minted
  DreamBall — the components become part of the ball's `act` aspect (Duke's protocol already has look/
  feel/**act**). A relic that ships its own behaviour.
- **BLEEVR is the pipe:** the addon exports; BLEEVR/forge ingests; `/worlds` + forge render. This is
  the authoring front-end BLEEVR always implied (`[[blender-bridge-rnd]]`, `[[bleevr-bridge]]`).

## Build plan (phases)
- **BC0 — component contract.** Define the `WT_components` glTF-extension schema: a node carries
  `{components:[{type, props}]}` where `type` ∈ our runtime kinds. One JSON schema (sibling to
  scene_manifest), the single source both the addon and blenderload read.
- **BC1 — blenderload reader (verifiable NOW, no Blender needed).** Add the component pass to
  `blenderload.js`: read `WT_components` off nodes → a name→spawner registry → wire via existing kinded
  paths. Verify with a hand-authored test GLB (inject the extension via gltf-transform) — no Blender
  required, headless-testable at the data level.
- **BC2 — the Blender addon (nutti pattern).** `io_worldtree_addon`: PropertyGroups per component, a
  "World-Tree" panel, glTF export-hook (`gather`) writing `WT_components`. Lives in the BLEEVR/Blender
  repo, NOT dashboard_v3 (Duke/Mark's Blender lane). Author-side; verified by round-tripping a GLB.
- **BC3 — component registry parity.** The addon's component list is generated from the SAME contract
  as the runtime kinds so they never drift (one registry, code-genned both sides).
- **BC4 — act-aspect on the DreamBall.** Fold `WT_components` into the minted ball's `act` slot so a
  duke ball carries its behaviour, not just its look.

## Constraints / laws
- **Concepts port, engines don't** (the standing ingest doctrine — `[[node-vr-swisscheese]]`,
  `[[webxr-sandbox-rnd]]`): take the Blender-component-authoring PATTERN + the node→spawner registry;
  refuse Needle's runtime, Mozilla Hubs coupling, Rapier, Unity.
- **The addon is the Blender lane** (Duke/Mark) — dashboard_v3's job is the READER (`blenderload.js`)
  + the contract + the forge/`/worlds` render. Don't build a Blender addon inside dashboard_v3.
- **No 5th of anything** — extend `blenderload.js` + `scene_manifest`, reuse the existing kinded
  spawners; do not invent a parallel component runtime.
- Ties: `[[blenderz-web-loader]]`, `[[blender-bridge-rnd]]`, `[[bleevr-bridge]]`, `[[Blender Worlds
  Viewer]]`, `[[Forge Workshop]]`, `[[dreamball-encapsulation]]` (act aspect), `[[future-architecture-keystones]]`
  (behavior graphs).

**One line:** we have a component RUNTIME with no Blender AUTHORING; Hubs shows the pattern (Blender
panel → glTF extension → web reader), Needle shows the model (named components on nodes, deploy
everywhere), nutti shows the how — so build a `WT_components` glTF extension + a blenderload reader
(now) + a World-Tree Blender addon (Blender lane), closing Blender-authoring ↔ our kinded runtime.
