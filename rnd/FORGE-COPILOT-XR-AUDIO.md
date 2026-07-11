# Forge upgrade — AI Copilot + XR + Audio (phases FC1–FC5)

Direction (Juna, 2026-07-10): make /forge a relevant web **multiplayer XR + collaborative
modeling** tool with an **AI dialogue** (Mixar "Mixie" analog) that helps build the scene AND the
app, wired to the MCP so the AI + team can drive it. Source study: Mixar-AI/mixar-app (see
rnd/MIXAR-INGEST.md — GPL Blender-fork, concepts only): its agent chat drives the app via
pushed tool-calls over a job queue; the "agent bubble" + viewport-lock is the UX we mirror, on our
Three.js stack.

## FC1 — Forge Copilot (AI dialogue that builds the scene) ★ this phase
- `POST /api/forge/ai {prompt, scene}` → Claude (Anthropic SDK, reuse Merlin's client + key) with a
  system prompt defining the forge ACTION schema; returns `{reply, actions[]}`.
- Actions: `add{prim,p,color,rough,metal}` · `material{target,color/rough/metal/emissive/emisI}` ·
  `delete{target}` · `clear`. The client APPLIES them through the existing MP-broadcasting op paths,
  so the AI's build syncs to co-builders + persists + is undoable — same discipline as a human edit.
- Client: a 🧞 Copilot chat panel. Rate-limited (AI costs). Model = claude-sonnet-4-6 (fast/cheap for
  a high-frequency interactive tool; matches Merlin) — not opus, on purpose.

## FC2 — MCP mutation tools (AI + team drive the forge over MCP) — done for the MCP-safe op set
- `forge_build {prompt}` (via /api/forge/ai) shipped from the start; only handled `add` actions —
  every op added since (material/transform/duplicate/select/look/wish/compose) was silently dropped.
  Fixed: now also expands `compose` (wall/stairs/arch, same math as the client) into adds and posts
  `wish` ops to the wishlist; reports which ops it had to skip and why.
- `forge_action {op, action, scape}` — the direct single-op tool the roadmap called for, no LLM in the
  loop, 30/hour guard. Only `add`/`compose`/`wish` are supported: this builder is headless and never
  fetches current scene state, so anything targeting an EXISTING object by index (material/transform/
  delete/duplicate/select) can't be resolved from here — it rejects with a clear reason instead of
  silently no-op'ing. That gap is real work for a later phase (the tool would need to read the live
  scene first, e.g. via a GET on the room's kinded-objects), not a guardrail.
- Verified live via the real JSON-RPC stdio protocol: `tools/list` shows `forge_action`; add + compose
  (stairs ×4) both built into the room and were confirmed+cleaned from kinded-objects.json; an
  unsupported op (`transform`) returns the exact rejection message instead of erroring.
- Later: HTTP/SSE MCP transport so remote desktop AIs connect (stdio is local-only today).

## FC3 — XR (VR button + passthrough) in the forge
- three@0.168 native WebXR: self-host the VRButton addon (jsdelivr blocked — vendor it like the rest),
  `renderer.xr.enabled`, `setAnimationLoop`. VR + 🫧 Passthrough bottom-right (scape-wiring checklist).
- Edit-in-VR later (controller ray → select/grab the gizmo); v1 = enter/orbit the scene in VR.

## FC4 — Audio tools (the EAR suite) in the forge — mounted; the per-frame tick was the missing glue
- The audio libs (earsuite/audiobus/ear/audionode/voice) are r128 farmforge globals; the forge is
  0.168 ESM. Web-Audio parts are engine-agnostic; the THREE.AudioListener/PositionalAudio API is the
  same in 0.168. EarSuite.mount() runs at boot, the 👂 button toggles the mixer, and placement rides
  the existing kinded object-sync (audionode/audiozone/vizwave are guest-allowed + persisted +
  replayed like any object).
- BUG fixed (commit 7c5acbc): `window.__suite.update()` was never called in setAnimationLoop, so the
  positional-audio pan/vol, reverb-zone response, and audio-reactive viz never ticked — mounted but
  dead. Now hooked into the loop (try-guarded, beside MP.tick()). Behavioral proof (a stone getting
  louder as you approach) needs real WebGL + speakers — deferred to a real-browser pass since this
  sandbox can't boot /forge/ headless.
- Still open: full voice/reverb-zone/mask suite depth; a forge-native placement affordance beyond the
  ear mixer panel.

## FC5 — collaborative modeling depth
- **Live look-at cursors — shipped.** forge-relay.js's presence lane (forge-join/forge-cursors) was
  built (commit 8bdb219) but had no client speaking it; wired this pass — MP's existing WS connection
  now sends forge-join on ready + throttled forge-cursors on pointermove, renders peers' cursors via
  the same #mplabels host the claim-boxes use. 2-client verified: cursor x/y fractions round-trip
  exactly. window.__forgeRelayHandlers is a general hook, so FC4 (EAR) or future features can listen
  to the same relay without a second socket.
- Still open: epoch-gating (LM4) on claims; FE2 edit-mode (vertex/edge/face) with MP-sync designed in
  from the start.

## Law
Every AI/remote action rides the SAME op path as a human edit (broadcast + persist + undo), so
consistency holds no matter who — human, Copilot, or a team AI — makes the change.
