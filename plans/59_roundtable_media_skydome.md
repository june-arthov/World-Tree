# Plan 59 — Roundtable media + the Skydome Layer Compositor (VJ-grade, x10)

> Mark: voice-on-by-default; radio/jukebox love (easier link-drop / upload / save-playlist in a room); and a
> Sky Dome environment with **Photoshop/AfterEffects/Module8-style LAYERS** — blend images · 32-bit HDRI ·
> movie clips, with per-layer effects, tiling, rotation, bloom, transitions in/out, fade-to-black, + audio /
> screen-share / streaming video. Ralph it + x10 the ideas. Reuse-first: we already have `env.js` (single
> HDRI skydome + IBL), `radio.js`, `mediapanel.js`, `mediawall.js`, `lens.js` (post/bloom). This adds a
> LAYER STACK on top. R&D reconciled from Hydra / gl-transitions / cables.gl / Web MIDI (sources at end).

## Part A — quick wins (near-term, small)
- **Voice on by default** — already auto-starts (roundtable:304, 1.4s after the entry gesture, if mic+rtc).
  Harden: also start a **listen-only** path when no mic (hear others even without a mic), and a clear
  "🎙 live" indicator. Small edit to the start handler + voice.js.
- **Radio/jukebox love** — `radio.js` exists. Add: **drag-drop a link** (yt/audio/stream URL) onto the radio
  panel, **upload** an audio file (→ deploy-lane/incoming or assetUrl), and **save the playlist to the room**
  (persist via `Net.buildObjectSync('add',{kind:'playlist',...})` so it rejoins for everyone — the room
  remembers its jukebox). Playlist = ordered {title,url,type} list, shared + editable.

## Part B — THE SKYDOME LAYER COMPOSITOR (the centerpiece)
A **layer stack** for the environment, like After Effects / Module8 / Resolume — but in the dome, shared in MP.

**Layer sources** (each layer is one of):
- image (jpg/png/webp) · **32-bit HDRI** (.hdr RGBELoader / .exr EXRLoader → equirect) · **video clip**
  (mp4/webm as VideoTexture) · **live**: screen-share / getUserMedia / an HLS/MSE **stream** · **generative**
  (a Hydra-style GLSL source) · solid color / gradient.

**Per-layer properties** (the AfterEffects/Module8 feel):
- opacity · **blend mode** (normal/add/multiply/screen/diff/overlay… — the Hydra `blend/add/mult/diff` set as
  GLSL) · **tiling** (repeat u/v) · **rotation** (equirect yaw/offset) · **bloom/glow** (via `lens.js`/
  UnrealBloom) · brightness/contrast/hue · **transition in/out** (from **gl-transitions** GLSL: fade,
  wipe, dissolve, zoom) · **fade-to-black** master · mute/solo · per-layer audio gain.

**Compositing engine**: render layers to framebuffers (RenderTargets) and blend in a shader (Hydra's model),
then feed the composite as the equirect skydome map + PMREM env (so IBL still lights the scene). Layer stack
lives in `env-layers.js` (new lib) sitting ON TOP of `env.js` (keep env.js as the single-layer base/fallback).

**Shared in MP**: the layer stack + props broadcast via `Net.buildObjectSync('add',{kind:'skylayers',...})`
so everyone at the table sees the same dome mix — a **shared VJ session**. The `onSave` seam already exists.

## Part C — x10 amazing media ideas
1. **Audio-reactive layers** — Web Audio `AnalyserNode` drives layer opacity/bloom/rotation to the music
   (the radio/jukebox becomes the VJ clock). The dome pulses to the room's song.
2. **Timeline + keyframes** (After Effects) — a lightweight track: keyframe a layer's props over time / to
   beats; a "scene" = a saved layer-stack you can crossfade between (a VJ cue).
3. **Web MIDI (the Module8 driver)** — `navigator.requestMIDIAccess()` maps a MIDI controller's
   knobs/faders/pads to layer opacity/blend/transition-trigger. Plug a real MIDI deck in and VJ the dome.
4. **Shared VJ "decks"** — two layers as A/B decks with a crossfader (Resolume/Module8), MP-synced so the
   table VJs together.
5. **gl-transitions library** — drop-in the whole GLSL transition collection for in/out + deck crossfades.
6. **Generative Hydra layer** — a livecodable GLSL source layer (Hydra's `osc/noise/...`) for infinite visuals.
7. **Portal-to-video** — a layer can be a live scape feed or a shared YouTube/HLS watch-party on the dome.
8. **Beat-synced fade-to-black / strobe** — master FX bound to the audio beat.
9. **Save/share a "Vibe"** — the whole compositor state (layers+props+audio) saved as a named preset a
   dreamer can load or gift (ties the Dream-economy / [[weave-codex]] mythos-gets-a-button).
10. **Record the session** — capture the dome mix (canvas stream) to a clip (ties [[meetily-ingest]] minutes).

## Build order (reuse-first, each verified)
1. Radio: link-drop + upload + save-playlist-to-room (small, high daily value).
2. `env-layers.js` v0 — a 2-layer stack (base HDRI + one overlay) with opacity + blend mode + crossfade, on
   top of `env.js`; MP-shared. Proves the compositor.
3. Add source types (video / screen-share) + per-layer tiling/rotation/bloom.
4. gl-transitions in/out + fade-to-black master.
5. Audio-reactive (Analyser) + Web MIDI mapping.
6. Timeline/keyframes + saved Vibes + shared decks. (x10 tier.)

Bounds: reuse env.js/radio.js/lens.js/mediapanel.js — no 5th of anything; r128 WebGL; keep it MP-shared via
the existing object-sync; verify each layer step live. Perf: composite at a sane RT size, cap layers (~6),
watch the <20ms frame ([[web-vr-ui-rnd]] comfort rule).

## Sources (R&D)
- [Hydra](https://github.com/hydra-synth/hydra) — browser framebuffer compositing + blend modes (the model) ·
  [gl-transitions](https://gl-transitions.com) — GLSL transition collection ·
  [cables.gl](https://cables.gl) — node WebGL engine · [Ghost Arcade](https://ghostarcade.live/) — 23 blend
  modes VJ · [three.js env/HDRI](https://threejsdemos.com/demos/materials/envmap) · Web MIDI API (Module8 driver).
