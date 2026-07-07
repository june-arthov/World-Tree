# Plan 63 — THE EAR 👂 · World-Tree Audio Engine

> Everything the tree sounds like, under one icon. One context, seven buses, zones like Unity/Unreal,
> voice masks, playable audio, sovereign ears. The mixer is an INSTRUMENT, not a settings panel.
> X10 = align, not add: ~20 AudioContexts become ONE tree; every duplicated slider becomes one Ear.

## Ground truth (audit 2026-07-07)
~20 separate AudioContexts; spatial voice duplicated 4× (voice.js/theater/app.js/voice-proximity);
2 radios; the ONLY mute in the system is chime.js `ff_muted`; no master volume; no MediaRecorder;
prefs scattered over 8 localStorage keys; STT leaks to Google cloud (webkitSpeechRecognition);
default radio = Suno CDN (external). Server touches zero media (sovereign P2P — keep).

## Laws
1. **One tree.** `audiobus.js` = the ONE AudioContext + named bus GainNodes (VOICE/COUNCIL/MUSIC/
   SFX/AMBIENT/MEDIA → MASTER). Producers connect to buses, never to destination. Null-guarded:
   every module still works standalone if Audiobus is absent. Migrate incrementally.
2. **MY-mix wins.** Room/DJ mix is a proposal; local sliders always override. Ears are sovereign.
3. **Voice is biometric.** Stays in the P2P mesh; recording any bus containing human voice requires
   the in-room consent handshake; recordings live on OUR disk.
4. **Web Speech TTS can't route into WebAudio** — COUNCIL mute gates speak() calls, not a gain node.
5. **Autoplay law**: ctx.resume() on first gesture; the Ear icon doubles as the unlock affordance.
6. Null-guard engine globals; `.scape-ui` gating; no new module for something that exists.

## The 👂 Ear (user UX — one icon, every scape)
Bottom-corner ear icon (scape-ui gated). Opens the Ear panel:
- **Mixer**: master + 7 bus sliders with mute buttons; live mini-VU per bus; persisted `wt_mixer`.
- **Spectrum strip**: master analyser waveform/FFT — always dancing, tap to cycle wave/bars/off.
- **Voice tab**: mic level, voice-mod picker (masks), push-to-talk, my spatial settings.
- **Zones tab**: which audio zone am I in, active reverb preset, nearby audionodes (debug + play).
- **Rec tab**: record master/selected buses (consent handshake if VOICE in the mix), list + share.
- Dev seam: `Audiobus.bus(name)`, `Audiobus.fx(busName, nodeFactory)`, `Audiobus.tap()` (analyser).

## Stones (x20)
- **E1 audiobus.js core** — one ctx, 7 buses, master gain, `tap()` analyser, resume-on-gesture,
  `wt_mixer` persistence, self-test. Route chime.js + radio.js through it (2 adapters, null-guarded).
- **E2 👂 Ear icon + mixer panel** — sliders/mutes/VU + spectrum strip; mounts in roundtable + vrlab
  first; add ids to the room-UI gate.
- **E3 audionode (placeable sound)** — kinded object {url,pos,vol,rolloff,loop}: drop a track INTO
  the world, spatialized per listener, MP-synced, persists via kinded-store/SceneState (plan 61).
- **E4 reverb/audio ZONES (Unity/Unreal-grade)** — kinded `audiozone` volume (sphere/box) carrying
  {preset: cathedral|cave|hall|dry|underwater, ambientUrl?, priority}; listener-inside test per frame
  (throttled); ConvolverNode wet/dry crossfade on boundary; zones NEST — innermost/priority wins.
  Environments own their sound like Unreal Audio Volumes.
- **E5 scape acoustics defaults** — each scape declares a root zone preset (ballroom=hall, dojo=dry,
  dreamfield=shimmer): 1 line per scape, the whole world gets a voice.
- **E6 voice mods (masks)** — mic insert chain: pitch/formant shift presets (Guardian deep, Percy
  chipmunk, Echo ghost); portal-mask mythos audible; peer-visible mask name; OFF by default.
- **E7 FX addon registry** — `Audiobus.registerFX(name, factory)`: reverb/delay/filter/crush as
  pluggable per-bus inserts; devs drop in a WebAudio node factory; Ear panel lists them.
- **E8 viz elements** — shared tap widgets: Ear spectrum strip (2D) + WORLD objects: waveform wall /
  spectrum ribbon as kinded `vizwave` scape objects; avatar audio-glow; rewire env-layers/radio/
  tetrahexel analysers to the ONE tap (kill duplicates).
- **E9 audio game #1: Echo Hunt** — a hidden audionode chirps; find it by ear (spatial hearing);
  quest-board medallion; built ONLY on E3 primitives.
- **E10 audio game #2: Rhythm Gate** — a door/portal opens when you hit the beat (analyser onset);
  E11 game #3: Loop-Jam Circle — record 8s loops onto shared pads (multiplayer sequencer) = jam.
- **E12 recording + consent** — MediaRecorder on master/bus taps; 🔴 in-room handshake when VOICE
  included; save → upload lane → shareable link.
- **E13 encapsulate** — a recording/loop/playlist becomes a seed/dreamball payload (audio enters the
  dream economy; gift a song, replant it in another scape).
- **E14 sovereign ears** — wire /api/transcribe (whisper.cpp or Vosk on OUR box; or WASM whisper
  in-browser); swap councilvoices/devterm STT off Google cloud.
- **E15 sovereign voices** — Piper TTS behind the existing VOICEBOX_URL seam; council speaks voices
  we own; per-persona voice models.
- **E16 sovereign radio** — first station = OUR library (upload lane), Suno/external = second dial.
- **E17 voice-dedup** — theater/app.js/voice-proximity fold onto voice.js+audiobus (the 4→1 cure).
- **E18 room-mix DJ tier** — host broadcasts proposed bus levels via kinded sync; MY-mix overrides.
- **E19 occlusion-lite** — lowpass when source is far/behind walls (cheap raycast, throttled).
- **E20 audiocheck v2** — scorecard reports bus levels/zones/ctx-count; eyecheck asserts ONE ctx.

## Build order (each stone: build → self-test → gate → live verify → commit)
E1 → E2 (the Ear exists) → E3 (sound is placeable) → E4+E5 (world gets acoustics) → E6 (masks) →
E8 (everything dances) → E9 (first game) → E12/E13 (record/share/encapsulate) → E14-E16 (sovereign) →
E7, E10/E11, E17-E20 as the loop allows.

## Verify pattern
facecheck-style 2-client: A places audionode → B hears it spatialized (assert panner positions);
zone entry → convolver wet ramps; voice-mod → B's received pitch shifted; game win → quest mark.
audiocheck badge + eyecheck stay green; console clean; ONE AudioContext per page at the end.
