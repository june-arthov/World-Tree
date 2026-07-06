# Plan 52 — Shared real-time terminal in the 3D room (everyone sees it together)

> From `rnd/SHARED-VR-TERMINAL.md`. Turn the local per-client terminal mirror into a SHARED surface: one
> host broadcasts the terminal text over the room WS; all peers render the SAME screen on a 3D panel — no
> local iframe (so no auth, no freeze). Host types, others watch; bounded control handoff later. Security-
> gated because it's a root shell. Ties [[roundtable-scene]] [[triangle-channel]] plan 28/29 (xterm3d spine).

## S1 — `sharedterm.js` (the keystone)
- **Host side**: read the xterm buffer (like xterm3d), throttle ~6fps, broadcast changed lines over the room
  WS as `room-object-sync` `kind:'sharedterm'` `{id:'sharedterm-<room>', lines:[…], cursor, from}`.
- **Viewer side**: on receiving `kind:'sharedterm'`, render the lines on a 3D panel (reuse xterm3d's canvas
  draw, fed by the message — NO iframe). Register the panel with `xrpointer` for interaction.
- Reuse: net.js (`buildObjectSync`), xterm3d draw, xrpointer. Pure helpers (line-diff, ring-buffer) node-tested.
- **Verify (2-client)**: host types on flatscreen → a viewer (desktop or headset) sees the same text live.

## S2 — anchored shared panel + presence
- The panel is a persisted room object (anchored one spot, everyone sees it together; late-joiners get it via
  replay). A small "🖥 driven by <name>" badge shows who's hosting.

## S3 — control handoff (bounded)
- Single-owner "chalk": the host can grant control to one peer at a time (like the dream-seed single-owner
  transfer). Never simultaneous raw input to a root shell.

## S4 — security review (gates S1 going near root)
- Decide WHAT is safe to broadcast: default a SAFE surface (read-only log / non-root council terminal / the
  Sifu-brain conversation), NOT the raw root ttyd. Root sharing stays behind explicit host opt-in +
  read-only + owner-only + room-scoped; credentials never leave the host. Archimedes/verify before shipping.

## Build order + safety
S4 decision first (what surface) → S1 (broadcast + viewer render, 2-client verified) → S2 anchor/presence →
S3 handoff. Reuse libs; client-only where possible; the WS broadcast is text-only (never creds); keep the
gate green. Immediate win: viewers render broadcast text with no iframe → crash-proof + shared view.
