# 35 — PIRATE RADIO NETWORK — the radio as the dojo's voice (x10, + AI-voice DJ)

> Juna: radio is a MAJOR part of every scape and *how we communicate* — build our own **pirate radio
> streaming network**. x10 the jukebox: playlists + **Suno channels**, properties/options, spectral
> analysis, **audio-quality dials**, and weave in **AI voice** so NPC bots (Percy…) DJ and speak.
> Ralph → weave → /loop.

Builds on `lib/radio.js` v3 (autoplay · 32-bar spectrum · jukebox playlist · shuffle/loop — shipped
this session) + `lib/councilvoices.js` (6 persona voices + STT) + `room-object-sync`/SF3 (sync) +
`/api/public/upload` (uploads) + the CORS-honesty rule (Suno stream = decorative waveform; uploads/
blob = real FFT). Law: reconcile, reuse, one lib.

## The vision
Each scape has a radio *console* + a shared *channel*. A dreamer can **tune** (pick a station), **add
to playlists**, **broadcast** (become the DJ so everyone hears their channel), and an **AI-voice DJ**
(a Council bot) announces the track and takes voice requests. The radio is the tribe's PA system —
the pirate network that carries music, mood, and word between rooms.

## Phases (RX)
- **RX1 — Playlists + channels. ✅ SHIPPED (named channels, localStorage).** Multiple named playlists (localStorage), add/remove/reorder, and a
  **channel** = a saved playlist you can name + share. Import a track by URL/upload (have) into a
  chosen playlist. Persist per-user; a channel can be posted to a scape (SF3).
- **RX2 — Suno channels (curated presets).** A small set of preset "stations" = direct Suno CDN mp3s
  (the North-Star song is one), grouped as channels; a channel browser in the panel. (Honest: Suno
  stream = plain <audio> + decorative spectrum; uploads get true FFT.)
- **RX3 — Audio dials. ✅ SHIPPED (bass/mid/treble EQ).** WebAudio chain: volume (have) + **EQ** (BiquadFilter lo/mid/hi),
  **reverb** (ConvolverNode/impulse), **crossfade** between tracks, a **quality** hint. Dials in the
  sci-fi panel. All on the CORS-clean graph; decorative-only sources bypass gracefully.
- **RX4 — Spectral x10. ✅ SHIPPED (oscilloscope + VU).** Beyond the 32-bar spectrum: a scrolling **oscilloscope** (time
  domain) + **VU meters** + a peak indicator; the 3D console EQ bars driven by the same data.
- **RX5 — THE PIRATE NETWORK (shared broadcast). ✅ SHIPPED.** Sync the station across a scape: `room-object-sync
  kind:'radio' {station, playing, startedAt}` + SF3 so everyone hears the SAME thing; a **📡 Broadcast**
  toggle = you become the DJ (your channel plays for all); listeners auto-tune. This is the comms
  layer — the tribe's shared frequency.
- **RX6 — AI-VOICE DJ. ✅ SHIPPED (onTrack→Percy).** On track change, a Council bot (Percy/Alethia) **announces**
  it — `councilvoices.speak('percy', 'Now playing: <title>')`. **Voice requests**: talk (STT) → "play
  X" → tunes it. The bot is the station's living DJ. (build a first slice now — the onTrack hook.)
- **RX7 — NPC-bot voices everywhere. ✅ SHIPPED (councilvoices in guides, 6 scapes).** Generalize: give every NPC bot (Percy/Alethia/Dr XR…) a voice
  via councilvoices so they announce, react, and guide — radio DJ is the first of many.

## Weave to AI voice (the through-line)
`councilvoices` is the voice layer; radio is one place it speaks (the DJ). Same seam serves guides
(plan 33 VO3), the wishing tree (Alethia narrates), diagnostics (Percy reads the scorecard). One
voice engine, many mouths — the pirate network gives them a channel.

## Verify / order
RX6 onTrack DJ hook (now) → RX1 playlists → RX2 Suno channels → RX3 dials → RX4 scope → RX5 broadcast
(the big MP one) → RX7 npc voices. Each: self-test + eyecheck (render/console) + 2-socket for the
broadcast sync. Audio/voice feel = Juna's ears-pass (browser TTS + CORS caveats). `web/` untouched.
