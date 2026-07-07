# Plan 62 — Live Face: webcam faces on avatars (Ozone ingest, x20)

> Mark: study [ozonemetaverse.io](https://ozonemetaverse.io) — a long-running **three.js** web metaverse with
> a **Zoom-like face/voice streaming tool on their avatars** — ingest the ideas, upgrade x20, implement.
> Deep-dive findings: Ozone is "the world's first fully integrated virtual world powered by THREE.JS"; when a
> user enables mic+camera, it **captures webcam video+audio and RELAYS it to other users onto their avatars**
> via **Twilio** (an SFU relay), with an opt-in **recording** of avatar+voice. A separate
> [meet.ozonemetaverse.io](https://meet.ozonemetaverse.io) is the Zoom-like app; [studio](https://studio.ozonemetaverse.io)
> is their world-builder. Same engine lineage as us → directly ingestable.

## Take / Refuse (sovereign reconciliation)
- **TAKE:** the core magic — a **live webcam FACE on the avatar** (real presence, not just a light-orb),
  streamed peer-to-peer; plus **screen-share on a surface**, a **"meet mode"** face-grid, and **session
  recording**. This is the biggest presence upgrade available to us.
- **REUSE (we already have it):** WebRTC — `voice.js` already runs P2P audio + TURN. Adding a **video track**
  to those same peer connections gives faces with *no new backend*. `avatar.js` already renders peers +
  spatial audio. three.js r128 is our engine.
- **REFUSE:** **Twilio** (SaaS, not sovereign, stores your stream) — use our **raw P2P WebRTC** for small
  rooms, and a **self-hosted SFU** (mediasoup/LiveKit on our own box) only later for large rooms. No third
  party holds faces. Their Studio/cloud = not our lane.
- **CONSENT:** camera is explicit opt-in (a toggle), off by default, with a self-preview + a privacy blur.

## Architecture (reuse-first)
- **`facecam.js`** — `getUserMedia({video})` → a `THREE.VideoTexture` + a local self-preview + start/stop.
  Pure helpers (aspect, plane size) node-testable.
- **`voice.js` +video** — add a video track to the existing RTCPeerConnections (the audio path already
  negotiates); renegotiate on cam-on. Peers receive the remote video stream keyed by peer id.
- **`avatar.js` face-plane** — each peer gets a small **face plane/billboard** above their body showing their
  remote VideoTexture (Ozone's avatar-face); falls back to the light-orb/GLB when cam is off. Faces the
  camera, scales/brightens with proximity (spatial presence).

## x20 amazing ideas
1. **Face on avatar** (the core) · 2. **self-preview** PiP · 3. **spatial face** (bigger/brighter when near) ·
4. **screen-share plane** (present a screen in-world) · 5. **"Meet mode"** — a Zoom-style face grid overlay
(HUD) alongside the 3D · 6. **session recording** (MediaRecorder of the canvas + mixed audio → a clip; ties
[[meetily-ingest]] Scape Minutes) · 7. **face→expression drive** (cheap: brightness/motion → jaw/eye of the
GLB rig, [[agent-drxr-avatar-rig]]) · 8. **privacy blur / avatar-only** toggle · 9. **mobile front-cam** ·
10. **VR: face-plane on the headset avatar** (others see your webcam even in VR) · 11. **watch-party** (shared
video layer, plan 59 convergence) · 12. **push-to-show** (hold to reveal face) · 13. **bandwidth ladder**
(drop resolution when many peers) · 14. **SFU upgrade path** (self-host mediasoup for big rooms) ·
15. **lip-sync fallback** (drive mouth from voice amplitude when cam off — [[councilvoices]]) · 16. **face
snapshots** for the roster · 17. **"in a huddle" cluster** (nearby faces auto-arrange) · 18. **AI-agent faces**
(Percy/DrXR get a generated face-plane) · 19. **AR passthrough faces** (plan 31) · 20. **consent + who's-
watching indicator** (see who has cam on, the audio-roster's video sibling — plan 61 audiocheck).

## Build order (each WebRTC step 2-client verified)
1. **`facecam.js`** — local webcam → VideoTexture + self-preview + toggle (safe, no MP). Ships alone.
2. **avatar.js face-plane** — render a VideoTexture on a peer plane (drive it locally first).
3. **voice.js video-track** — add/renegotiate video on the existing peer connections → real remote faces.
   **2-CLIENT VERIFY** (WebRTC = the risk class; avatar.js rule).
4. Spatial face + who-has-cam indicator (ties audiocheck).
5. Screen-share plane + "Meet mode" grid.
6. Recording + SFU path (scale) + face→expression.

Bounds: sovereign (P2P now, self-host SFU later — never Twilio); camera opt-in + consent indicator; reuse
voice.js/avatar.js (no new backend, no protocol fork); r128; WebRTC media changes 2-client verified before
prod. Ties [[web-vr-ui-rnd]] (presence), [[dojo-experience]] (spatial voice), plan 61 (audiocheck sibling).


## Face-effects layer (deep-research: bg-removal + alpha frame)
Mark: alpha frame the face (soft gaussian round-window transparency) + auto-remove background/body.
Findings:
- **Alpha frame** — a canvas/shader **radial soft-alpha** (opaque center -> feathered transparent edge) on
  the face texture = the round window. Cheap, local, no ML. (three.js VignetteShader is the reference.)
- **Background/body removal** — **MediaPipe Selfie Segmentation** (@mediapipe/selfie_segmentation, jsdelivr
  CDN, MobileNetV3, powers Google Meet): client-side, real-time, per-frame mask -> alpha out the bg. Apache-2.
  Reference pipeline: **Volcomix/virtual-background** (WebGL2 + GLSL + WASM TFLite). Sovereign: runs IN the
  browser, no data leaves; REFUSE cloud bg-removal APIs.
SHIPPED in facecam v2: effect pipeline 'raw' / 'frame' (radial soft-alpha window) / 'cutout' (MediaPipe
selfie-seg, on-demand load, falls back to 'frame' if blocked); processing canvas -> CanvasTexture; self-
preview PiP with ✨ effect-cycle + ✕ off = the user access/enable UX. Pure softAlpha/EFFECTS tested.
UX next: expose the toggle+effects in /roundtable + the avatar face-plane (stone 2) so peers see the framed
face. Sources: MediaPipe selfie_segmentation, Volcomix/virtual-background, three.js VignetteShader/VideoTexture.
