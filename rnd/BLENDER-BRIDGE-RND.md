# Blender Bridge as the Composing Engine — R&D (deep-search synthesis)

> Mark's vision: **Blender is our composing stage** (materials, animation, functions); the BLEEVR bridge
> carries that into our web VR engine, which **mirrors the Blender open-source community's R&D**. The loop:
> author in Blender → export → walk it on the web → **screenshot both, compare, fine-tune the export &
> reassembly** → and when we go multiplayer on the web, **share back to Blender** so everyone can upgrade
> the R&D together. This synthesizes a July-2026 web search of the space and reconciles it to our stack
> (Three r128, no build step, our BLEEVR relay + net.js MP + eyecheck). Ties [[bleevr-bridge]]
> [[blender-worlds-viewer]] [[blenderz-web-loader]] [[threejs-game-skills]] [[dreamball-rendering-spec]].

## 1. Our bridge is on-trend — the Blender-MCP landscape
A whole ecosystem now drives Blender from an LLM over MCP — **our BLEEVR bridge is a member of this family**:
- **ahujasid/blender-mcp** — the original open-source "Blender + any LLM". The reference shape (our relay is a variant with a web tunnel + publish pipeline).
- **glonorce/Blender_mcp** (69 tools, thread-safe bpy, 499 tests), **djeada/blender-mcp-server** (22 tools: create/material/render/export), **PatrykIti/blender-ai-mcp** (deterministic verification + **vision-assisted** workflows), **sandraschi/blender-mcp** (Gaussian splats, VRM avatars, VSE).
- **ADOPT (not port):** (a) PatrykIti's **deterministic verification + vision-assist** — after an op, render + look, don't assume. (b) glonorce's **thread-safe bpy** discipline. We already have the tunnel + publish; what we lack is the *verify-by-looking* loop → that's §4.

## 2. Blender → Three.js glTF parity — the export rulebook
`funwithtriangles/blender-to-threejs-export-guide` is the canonical checklist. Codify these into our BLEEVR
export presets + a pre-publish lint (bridge-side or a doc the addon follows):
- **One armature per glTF.** Multiple armatures don't survive.
- **Sample IK/constraint animations** on export (bake) — IK works only if sampled.
- **Shape keys → glTF morph targets**, BUT apply mirror/subsurf modifiers *before* making shape keys.
- **No bendy bones, no "Child Of" constraint** — neither exports to glTF.
- Known trap: **skinned meshes scale strangely** — watch node scaling.
- Always sanity-check an export in **donmccurdy's glTF-viewer** before publishing.

Our loader `blenderload.js` already honours a `scene_manifest.json` (materials/lights/animations verbatim) —
extend it to enforce/report these rules on import ([[blenderz-web-loader]]).

## 3. The render-fidelity gap — why Blender ≠ web, and the gold-standard tool
Real complaint on the three.js forum: "**big difference between the render in Blender and in the glTF
viewer**." Causes: WebGL realtime vs Cycles offline, **tone mapping** (ACES vs Filmic), **color space**
(sRGB/linear), and **IBL/lighting** (Blender world vs our `scapeenv.js` IBL). The gold standard for closing
it is **Khronos `glTF-Render-Fidelity`** (modelviewer.dev/fidelity): renders the *same* asset in three.js /
babylon / model-viewer / **Blender Cycles**, and offers **side-by-side + slider + DIFF** views, images
generated offline and committed so results are auditable + repeatable. `DualView` / Super-GLB-Viewer do
lightweight side-by-side GLB compares.
- **ADOPT the pattern, not the site:** a **fidelity/diff loop for OUR scenes** (§4) — the exact thing Mark
  described. Match our renderer knobs to Blender: `ACESFilmicToneMapping`, `outputEncoding=sRGB`, IBL from
  the same HDRI. That's the fine-tune target.

## 4. THE LOOP TO BUILD — screenshot Blender vs web, diff, fine-tune (Mark's core ask)
We already own both cameras — nobody has wired them into a compare:
- **Blender side:** the bridge already exposes `capture_viewport` / `percy_capture` (see the MCP skill) →
  a PNG of the Blender scene. (For unattended, `oqton/blenderless` / `blender-auto-render` do headless
  `bpy` renders — the same engine as the publish-time thumbnail the council just proposed.)
- **Web side:** `eyecheck.mjs` + `scapecheck` already screenshot a loaded scape headlessly (Puppeteer/
  chromium) with a triangles>0 / no-⚠blank scorecard ([[threejs-game-skills]]).
- **THE BRIDGE-FIDELITY LOOP:** publish a GLB → render it in Blender (`capture_viewport`) AND load it in a
  web scape (`eyecheck`) → put the two PNGs side-by-side + a pixel-diff → the diff *names* the export/
  reassembly drift (tone map, color, missing morph, material). Tune the export preset, re-export, re-diff
  until it converges. This turns "looks off in VR" from a vibe into a **measured, auditable number** —
  exactly the evidence-based QA we already adopted.

## 5. Share-back + collaborative — the multiplayer half
When our web scapes go multiplayer (they now do — [[blender-worlds-viewer]]), the vision is to **share back
to Blender** so the community upgrades the R&D:
- **Reference protocols:** Ubisoft **Mixer** (broadcast-server, *unmaintained since 2021*) and the
  **Multi-User addon** (client/server that replicates Blender *datablocks* over the wire). We won't port
  either (Blender-side Python), but Multi-User's **datablock-replication** shape is the model for a future
  "web-MP-edit ⇄ Blender-datablock" sync riding our existing WS + the BLEEVR relay.
- Near-term, realistic: **web → Blender** one-way first (a walked/edited scape's object transforms pushed
  back through the relay as bpy ops), then bidirectional. Full CRDT sync = [[dreamballs-master-keystones]] K3.

## 6. Generative on-ramp (HuggingFace) — future worlds from a prompt
`image-to-3d` / `text-to-3d` HF tasks output `.glb/.gltf/.ply/.splat`. Live models: **Hunyuan3D 2.0**,
**TripoSR** (fast mesh), **DiffSplat** / **VideoRFSplat** (text→3D Gaussian splat). Future on-ramp: prompt/
image → GLB → into the bridge → walkable scape. Splats tie directly to [[dreamball-rendering-spec]]. DEFER
(GPU + a model host), but the format targets (.glb/.splat) already match our loader + splat R&D.

## ROI-ordered plan (the Blender Wizard mission → plans/57)
1. **Export rulebook** (§2) — a checklist + `blenderload.js` import-report of glTF violations. Cheap, high value.
2. **Renderer parity knobs** (§3) — ensure our scapes use ACES + sRGB + shared-HDRI IBL to match Blender.
3. **Bridge-fidelity diff loop** (§4) — Blender `capture_viewport` vs `eyecheck` screenshot → side-by-side +
   pixel-diff. THE tool Mark wants. Reuses bits we already have.
4. **Publish-time thumbnail render** (§4, council-proposed) — headless Blender render on publish → `/gallery`.
5. **web → Blender share-back** (§5) — one-way transforms first, then bidirectional; opens the R&D to all.
6. **Generative on-ramp** (§6) — HF text/image→GLB→bridge. DEFERRED (GPU).

Refuse/keep-lane: don't port Blender-side Python addons into our repo; the relay internals stay in
`/root/blenderz`; no build step; verify by looking (screenshots), not by assertion.

## Sources
- [ahujasid/blender-mcp](https://github.com/ahujasid/blender-mcp) · [glonorce/Blender_mcp](https://github.com/glonorce/Blender_mcp) · [PatrykIti/blender-ai-mcp](https://github.com/PatrykIti/blender-ai-mcp)
- [blender-to-threejs export guide](https://github.com/funwithtriangles/blender-to-threejs-export-guide)
- [Khronos glTF-Render-Fidelity](https://github.com/KhronosGroup/glTF-Render-Fidelity) · [modelviewer.dev/fidelity](https://modelviewer.dev/fidelity/) · [three.js forum: Blender vs glTF render diff](https://discourse.threejs.org/t/a-big-difference-between-the-render-in-blender-and-in-gltf-loader-viwer/41653)
- [Ubisoft Mixer](https://github.com/ubisoft/mixer) · [Blender Multi-User addon](https://extensions.blender.org/add-ons/multi-user/)
- [oqton/blenderless](https://github.com/oqton/blenderless) · [blender-auto-render](https://github.com/miolini/blender-auto-render)
- [HF image-to-3D](https://huggingface.co/tasks/image-to-3d) · [HF text-to-3D](https://huggingface.co/tasks/text-to-3d) · [DiffSplat](https://github.com/chenguolin/DiffSplat)
