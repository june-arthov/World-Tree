# DEVTERM-RND.md — devterm HUD toolset roadmap

R&D backlog for the **devterm console HUD** (the sci-fi frame + control pod injected
into the ttyd page by `public/devterm-mobile.js`, nginx `sub_filter`). Juna drives
this from a phone, so every tool must be touch-first and survive connection drops.

**Shipped (3b065d2):** curved sci-fi frame, draggable control pod, font scale
(A−/A+), auto-arrange (⌖), rotate-corner (↻), collapse, yellow wish-star → POST
`/api/wishlist`. Everything below extends that pod.

**Ground rules** (carry from CLAUDE.md): extend `devterm-mobile.js`, don't spawn a
new injected script; guard `window.term` access; bump the nginx `?v=` cache-bust on
every JS change; verify on the phone after each. This layer only runs on the ttyd
page, so SPA gating rules don't apply here.

---

## 1. Load-media button — format & model aware  ⟶ Phase 1
A `📎` pod button → native file picker (`<input type=file multiple>`). On pick,
**auto-detect by MIME + extension + magic-bytes** and route, no user choice needed:

| Detected | Action |
|---|---|
| image (png/jpg/webp/svg) | thumbnail preview chip; offer "send path to terminal" / "upload to assets" |
| audio (mp3/wav/m4a/ogg) | preview player; hand to the transcription tool (§2) |
| 3D model (glb/gltf/obj/fbx) | register via the existing **assets/upload** service → returns `assetUrl` GLB record (reuse, don't reinvent — see Upload Tool memory) |
| model weights / config (gguf/safetensors/onnx/.json manifest) | classify as an *inference model*; record to a model registry (§4), surface params (quant, arch) |
| text/code/json/md | drop contents into the helper-bar textarea or `cat >` into cwd |

"Self/relative aware" = detection is layered: MIME → ext → sniff first bytes
(e.g. `glTF`, `GGUF`, PNG sig) so a mislabelled file still routes right. Big files
go through the **file mailbox / upload** path (never base64 hand-paste — see bridge
PROTOCOL.md), small ones inline.
**Reuse:** `server/services/{assets,files,s3}.js`, the existing UploadTool.
**Risk:** uploads on a root box — cap size, sanitise filenames, keep behind devterm
basic-auth (NOT the `/api/wishlist` auth-excluded path).

## 2. Transcription button — voice → text  ⟶ Phase 1 (quick win)
A `🎤` pod button. Two backends, auto-fallback:
- **Browser Web Speech API** (`webkitSpeechRecognition`) — free, no key, on-device,
  works in mobile Chrome. Default. Streams interim text into the helper-bar textarea;
  tap ⏎ to send to the terminal (or ★ to file as a wish).
- **Server STT** (Whisper / Deepgram / etc.) — used when a key exists (§4) or the
  browser lacks Web Speech (mobile Firefox). Records audio → POST to a new
  `/api/transcribe` (auth-gated) → text back.
Ties into the existing voice stack (WebRTC P2P voice lives in app.js) only for mic
capture patterns; transcription itself is new.
**Risk:** mic permission prompt; HTTPS required (we have it).

## 3. Edit-mode + Settings buttons  ⟶ Phase 1 (quick win)
- `✎` **edit mode** — toggles a state where pod tools target *editing* (e.g. open the
  current file in a lightweight editor pane, or enable inline config of HUD widgets).
  v1: open a settings/scratch editor textarea that can `cat >` to a path.
- `⚙` **settings** — a panel for HUD prefs (theme accent, font default, which pod
  buttons show, frame on/off, STT backend choice). Persist in localStorage; mirror
  server-side prefs later.

## 4. API-key management for models / voice / inference  ⟶ Phase 2 (needs server + security review)
A `🔑` settings section to add keys for: voice STT/TTS, inference providers, etc.
**SECURITY — non-negotiable (this is a production root box):**
- **Never store real secrets in client localStorage or in envelopes.** Keys live
  **server-side only**, written to `.env` / a key vault by an **authenticated**
  endpoint (`POST /api/keys`, behind devterm basic-auth + an admin check), then the
  client only ever sees a redacted/masked status ("openai: set ••••1234").
- Inference calls are **proxied server-side** (like Merlin already proxies the
  Anthropic key) so the key never reaches the browser.
- Run `/security-review` before this ships. Don't propagate the existing plaintext-
  password tech debt.
**Reuse:** mirror `server/services/merlin.js` (already loads `ANTHROPIC_API_KEY` from
`.env` and proxies). Generalise into a provider registry: `{provider, keyEnvVar,
baseURL, models[]}`.

---

## Suggested order
1. **§2 transcription** + **§3 edit/settings buttons** — pure client, no server, quick wins.
2. **§1 load-media** — reuses assets/upload/s3; moderate.
3. **§4 API keys + server STT/inference proxy** — server work + mandatory security review; do last.

Each phase: extend `devterm-mobile.js`, bump nginx `?v=`, verify on phone, commit,
`poem log`.
