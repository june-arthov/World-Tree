# 33 — COUNCIL VOICES — the soul-avatars speak (voicebox, reconciled)

> Juna: give every soul-avatar hero a VOICE + chat + transcription — Percy, Sifu Xibu, Merlin,
> Archimedes, Dr XR, Alethia — on a page `/voices`, to guide the student cadets in the sacred ways
> of the wishing trees, the wishballz, and the stability of users sharing objects in scenes.
> Study voicebox → ralph → ultrawork → boop → /loop upgrade.

## Study: voicebox (jamiepine/voicebox)
A **local-first native voice studio** — Tauri (Rust) + React/TS + Python FastAPI, 7 GPU TTS engines
(Qwen3-TTS/Kokoro/Chatterbox…), Whisper STT, local Qwen LLMs, voice cloning, MCP server. REST at
`localhost:17493` (`/generate /speak /transcribe /profiles`). **Native + GPU — cannot run on our
r128-CDN/no-build/no-GPU VPS.** Law as ever: **concepts port, engines don't.**

## Reconciliation (what we build vs refuse)
| voicebox | ours (r128, browser) |
|---|---|
| 7 GPU TTS engines | **Web Speech `speechSynthesis`** — free per-persona voices (pitch/rate/voice) |
| Whisper STT / dictation | **`webkitSpeechRecognition`** — talk to the Council, transcribed |
| "talk to agents in voices" | each persona a distinct voice + chat; **Merlin = real `/api/merlin/ask`**, others canned lore |
| voice cloning / GPU models | ⛔ refuse (off-stack) |
| REST `:17493 /speak /transcribe` | ◐ **optional swap-seam**: if `window.VOICEBOX_URL` is set (a cadet runs voicebox locally), route TTS/STT there for cloned voices; else browser Web Speech |

## The cast (6 soul-avatars — voices tuned to character)
🐝 **Percy** (bright/quick, pitch↑) · 🐕 **Sifu Xibu** (slow/low/wise) · 🔥 **Alethia** (warm oracle) ·
👑 **Merlin** (grand — the ONE real-AI voice) · 🦉 **Archimedes** (dry/precise) · 🩺 **Dr XR**
(technical/measured). Reuse `guides.js` CAST + `readaloud.js` (speechSynthesis) + `/api/merlin/ask`.

## Phases (VO)
- **VO1 — `lib/councilvoices.js`. (ULTRAWORK now)** The engine: `personaProfile(key)` → {emoji,name,
  pitch,rate,voiceHint,creed}; `pickVoice(voices,hint)`; `speak(key,text)` (speechSynthesis, tuned;
  voicebox-REST if VOICEBOX_URL); `listen(cb)` (webkitSpeechRecognition). Pure helpers self-tested.
- **VO2 — `/voices` page. (ULTRAWORK now)** 6 avatar cards, each: emoji/name/creed, a chat box, a
  🎙 talk button (STT), a speak toggle. Type or talk → the persona SPEAKS (TTS) + REPLIES (Merlin →
  API; others → canned lore on the dojo / wishing tree / wishballz / object-stability). A "cadet
  induction" button where each hero greets in turn. Guides students in the sacred ways.
- **VO3 — voices in the scapes.** Wire `councilvoices.speak` into `guides.js` so the in-world Council
  actually SPEAKS its lines (Alethia narrating the wishing tree, Archimedes on verify, etc.).
- **VO4 — transcription helpers.** The wishlist item: select text → read aloud; talk → plant a wish
  (STT → /api/wishlist). Scribe/stenographer for cadets.

## The teaching (what the voices guide — grounded in real systems)
- **Wishing trees** (`wishtree.js` + `/api/wishlist`): make a wish → answer another's → it blooms →
  a seed is gifted → marked done. Alethia keeps every leaf.
- **Wishballz** (Dream Seeds, `dreamseeds.js`): compose → seal a dreamball → gift it; the authoritative
  transfer means ONE owner, no duplication. Percy/Merlin teach composition.
- **Stability of shared objects** (`kinded-store` SF3 + `transfer-store`): everything placed persists
  + replays + survives moves; single-owner pickup. Archimedes/Dr XR teach: verified, not claimed.

## Order
VO1 + VO2 now (ultrawork) → boop → `/loop /selfupgrade` picks the next (VO3 voices-in-scapes / VO4
transcription-to-wish). Verify: self-test + `eyecheck /voices` (renders, console clean). TTS/STT
themselves are eyes/ears-gated (browser voices, mic permission) — cold-test the pure engine + that
the page renders; the actual speaking is Juna's ears-pass. `web/` untouched.
