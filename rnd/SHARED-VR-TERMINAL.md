# Shared real-time terminal in the 3D VR room — research + design (2026-07-06)

> Mark: "multiplayer shared control terminal in a 3D room in VR so we can all see together real-time."
> Today the VR terminal (xterm3d) mirrors EACH client's OWN local /devterm iframe — local-only, auth-gated,
> and it froze the headset (fixed: no iframe auth-load in VR). A SHARED terminal is a different architecture.

## Research (WebXR collaborative surfaces)
The standard for shared WebXR is **WebSocket state-sync** (Three.js + WS) for position/gesture/objects, and
for a shared *surface* you **broadcast its content** (screen-share pattern). We already have this spine:
`net.js` + the room WS + `room-object-sync` persistence/replay. So a shared terminal = broadcast the
terminal's TEXT over the room channel; every peer renders the same text on a 3D panel. No new engine.
Sources: Shared Spaces (Cabanier), James Miller's multiplayer-WebXR series, Three.js+Socket.IO/WebRTC worlds.

## Architecture (fits our infra, and fixes the crash)
- **HOST / driver**: one client owns the REAL authed terminal (their flatscreen-authed /devterm iframe).
  It reads the xterm buffer (as xterm3d does) and **broadcasts the text** over the room WS, throttled
  (~4–8 fps; send only changed lines / a small rolling window to stay light).
- **VIEWERS**: render the received text on a 3D panel (reuse xterm3d's canvas-draw, fed by the broadcast
  instead of a local iframe). **No iframe → no basic-auth → no freeze.** Viewers become crash-proof AND
  finally see the SAME screen as the host — the thing Mark wants.
- **Placement**: the panel is a shared room object anchored at one spot (everyone sees it together), via
  `room-object-sync` (persist/replay so late-joiners get it). Reuse `xrpointer` to interact.
- **Input**: **host types, others watch** (the safe default for a shell). Optional bounded "pass the chalk"
  handoff so one peer at a time can drive (never simultaneous raw input to a root shell).

## Security spine (do NOT skip — this is a ROOT shell)
Broadcasting ttyd (a writable ROOT shell) to every peer is high-risk. Bounds:
- **Default OFF.** Sharing is an explicit host opt-in ("📡 share this terminal to the room").
- **Read-only for viewers** by default; control only via an explicit, single-owner handoff the host grants.
- **Room-scoped**; **guests cannot host** (authed owner only); **credentials never sent** — only rendered text.
- **Strongly prefer sharing a SAFE surface, not raw root**: a bounded/read-only log, a non-root "council
  terminal", or the Sifu/brain conversation. Decide WHAT is safe to share before wiring the root shell.
  (Archimedes/security review gates this — like the plan-29 spine that xterm3d already respects.)

## Plan (see plans/52)
- **S1** `sharedterm.js`: host broadcasts buffer text (throttled diff) over the room WS; viewers render it on
  a 3D panel (no iframe). Reuse net.js + xterm3d draw + xrpointer. 2-client verify (host + viewer see same).
- **S2** anchored shared panel as a room object (everyone same spot) + a "who's driving" presence badge.
- **S3** bounded control handoff (single-owner "chalk", host-granted).
- **S4** security review: pick the safe shareable surface; keep root behind explicit opt-in + read-only.

The immediate win from S1: viewers render broadcast text with NO local iframe → the freeze can't happen for
them, and everyone sees one screen together. Ties [[roundtable-scene]] [[triangle-channel]] [[bleevr-bridge]].

## Sources
- [Shared Spaces — open-source WebXR multiplayer (Cabanier)](https://twinreality.in/exploring-shared-spaces-open-source-multiplayer-xr-for-the-web/)
- [James Miller — real-time multiplayer WebXR (parts 1–3)](https://jamesmiller.blog/how-to-make-real-time-multiplayer-webxr-experiences-part-1/)
- [Realtime multiplayer worlds with Three.js & WebRTC (Vitalify)](https://www.vitalify.asia/en/blog/xr-3d-web/realtime-multiplayer-worlds-threejs-webrtc)
