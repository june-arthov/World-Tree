# R&D — Zackriya-Solutions/meetily (ingested, reconciled)

> Ingested 2026-07-04 (read-only clone, no build/execute — prod box). Source: `Zackriya-Solutions/meetily`
> — a privacy-first, LOCAL-FIRST AI meeting assistant: capture → chunked Whisper transcription →
> transcript processor → structured meeting-minutes (Key Points / Action Items / Decisions), summarized
> by a LOCAL LLM. Stack: Rust/Tauri desktop + whisper.cpp + `llama-helper` (Rust) + a Python backend.

## Why it matters to us
Xibudojo's north star (memory: sifu-xibu-inner-voice) is literally **"build for the meeting."** Meetily
is meeting-intelligence. Our scapes already host real meetings (multiplayer WebRTC voice + chat +
councilvoices Web-Speech STT). What we lack is the *harvest*: turning a session into structured minutes
+ action-items. That's exactly meetily's pipeline — and it plugs into our wishlist + Golden Thread.

## Verdict: take the PIPELINE SHAPE, refuse the desktop engine ("concepts port, engines don't")
| meetily idea | our reality | action |
|---|---|---|
| **structured meeting-minutes schema** (summary + keyPoints[] + actionItems[] + decisions[] + attendees[], schema-validated) | we summarize ad-hoc, if at all | ✅ **adopt the SCHEMA now** (a documented shape) |
| **action-items → tasks** | we have `/api/wishlist` + the wishing tree + BOOP quests | 🔗 **the bridge**: a meeting's action-items become **wishes** on the tree |
| **chunked transcription** (long sessions) | Web-Speech STT (councilvoices) streams; no chunking | 🟡 LATER — chunk a long scape session |
| **transcript processor** (clean/segment before summary) | none | 🟡 LATER |
| local Whisper (whisper.cpp) | browser Web-Speech STT today | 🟡 LATER — whisper.cpp-WASM for accuracy |
| local LLM summary (llama-helper) | Merlin (Claude API, billing-blocked) + the live bridge AIs | ♻️ summarize via the **bridge** while billing is down |
| Rust/Tauri desktop · Cargo · FastAPI backend | r128 vanilla web + express + custom WS | ⛔ refuse (not our stack) |
| privacy-first / local-first / data-sovereignty ethos | sovereignty-first (never pay-to-wish) | 👍 **reinforces** our values — minutes stay on our VPS, no meeting SaaS |

## The net-new build — "SCAPE MINUTES" (LATER; on-theme, high-value)
After (or during) a multiplayer scape session, harvest it:
1. **Capture** — the scape's chat log + councilvoices Web-Speech STT transcript + the roster (attendees).
2. **Summarize** — via the **bridge** (a live budgeted AI; not the billing-blocked /api/merlin/ask) into
   the structured minutes schema below.
3. **Land it** — minutes → the **Golden Thread** (loomfeed) as a deed; **action-items → wishes** on the
   tree (auto-tagged with the scape + attendees); a "📝 minutes" artifact saved per session.
This turns every meeting into durable memory + quests — the wishlist heartbeat fed by real gatherings.

**Minutes schema (adopt now as the shape):**
```json
{ "scape": "...", "at": "iso", "attendees": ["..."],
  "summary": "one paragraph",
  "keyPoints": ["..."], "decisions": ["..."],
  "actionItems": [{ "text": "...", "owner": "?", "-> wish": true }] }
```

## Refuse (stack, not concept)
Rust/Tauri desktop, whisper.cpp build, Cargo/`llama-helper`, the FastAPI backend (we have express).
MIT-licensed; nothing lifted here — study only.

## Next
- NOW-seed: the minutes schema + the **action-item→wish** hook (a wish can be stamped `source:"minutes"`).
- LATER: build `scapeminutes.js` (capture chat/STT → bridge-summarize → Golden Thread + wishes);
  whisper.cpp-WASM STT upgrade. Relates to the wishlist/heartbeat plan (44) + Golden Thread (loomfeed).
