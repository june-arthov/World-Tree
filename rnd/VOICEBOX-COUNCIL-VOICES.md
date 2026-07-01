# R&D — voicebox (jamiepine) → Council Voices, reconciled

> Ingested 2026-07-01. Source: `github.com/jamiepine/voicebox`. Plan: `plans/33_council_voices.md`.

## Study
Voicebox = a **local-first native AI voice studio**: Tauri (Rust) + React/TS + Python FastAPI, **7
GPU TTS engines** (Qwen3-TTS, Kokoro, Chatterbox…), **Whisper STT**, local Qwen LLMs, zero-shot
**voice cloning**, MCP server, REST at `localhost:17493` (`/generate /speak /transcribe /profiles`).
Privacy-first, on-device GPU. **Not browser-based.**

## Verdict — concepts port, engines don't
Voicebox needs Tauri + Python + a GPU + local models → **cannot run on our r128-CDN / no-build /
no-GPU VPS.** So we reconcile to the browser:
| voicebox | ours |
|---|---|
| GPU TTS engines | **Web Speech `speechSynthesis`** (per-persona pitch/rate/voice) |
| Whisper dictation | **`webkitSpeechRecognition`** |
| talk-to-agents | 6 persona voices + chat; **Merlin = real `/api/merlin/ask`**, others canned lore |
| voice cloning / GPU | ⛔ refuse |
| REST `:17493` | ◐ optional **swap-seam**: set `window.VOICEBOX_URL` → TTS routes to voicebox `/speak` for cloned voices |

## ✅ SHIPPED (VO1 + VO2)
- **`lib/councilvoices.js`** — the engine. 6 soul-avatars with tuned voices (Percy bright↑ · Sifu
  low/slow · Alethia warm · Merlin grand · Archimedes dry · Dr XR technical). `speak(key,text)`
  (speechSynthesis, or voicebox-REST if `VOICEBOX_URL`), `listen(cb)` (STT), pure
  `personaProfile`/`pickVoice` (self-test 9/9).
- **`/voices` page** — 6 avatar cards: creed + chat + 🎙 talk (STT) + speak toggle + "🎓 Induct the
  cadets" (each greets in turn). Merlin answers for real; the rest guide cadets in the sacred ways —
  routed by topic to lore on the **wishing trees** (plant/answer/bloom/seed), **wishballz** (Dream
  Seeds, one-owner transfer), and **shared-object stability** (persist/replay/single-owner). Entry
  fade+haiku. eyecheck PASS (taught eyecheck about DOM-only pages).

## Next (plan 33)
- **VO3** — wire `councilvoices.speak` into `guides.js` so the in-world Council actually SPEAKS
  (Alethia narrating the wishing tree, Archimedes on verify…).
- **VO4** — transcription helpers: select-text→read-aloud; talk→plant-a-wish (STT → /api/wishlist).
- If a cadet runs voicebox locally, set `window.VOICEBOX_URL` for cloned voices (swap-seam ready).
TTS/STT are ears/mic-gated (browser voices + permission) — the pure engine + page render are cold-
verified; the speaking itself is Juna's ears-pass.
