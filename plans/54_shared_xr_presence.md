# Plan 54 — Shared XR presence: see each other point & gesture (the meeting, made real)

> From rnd/SHARED-XR-PRESENCE.md. Peers exchange hand POSITIONS (xr.h) but not pointer RAYS or GESTURES —
> so you can't see what a teammate points at or does. Broadcast + render those. Backward-compatible (extra
> xr fields; old peers ignore). Ties [[roundtable-scene]] plan 51 (xrpointer) / 52 (shared terminal) / 53.
> NOTE: avatar.js is the shared rig — its own rule (line 6) requires a 2-CLIENT re-verify for changes here.

## XP1 — broadcast (roundtable sendMove)
Add to the move payload's `xr`: `r` = per-hand ray direction (target-ray forward, normalized) and
`g` = per-hand gesture code (0 idle · 1 pinch/SELECT · 2 grab · 3 point), from controller press / handinput.
Tiny payload, same ~6fps channel. Additive — `xr` is free-form.

## XP2 — render on peers (avatar.js, 2-client-verified)
`makePeer`: give each hand its OWN material (today one shared hMat tints both) + a faint per-hand laser line
(hidden). `interpPeer`: orient each laser from the hand point along `p.tr[hh]`; tint the hand + laser gold
by `p.tg[hh]` with a small SELECT/GRAB tag. Reuse the xrpointer/hand-indicator visual language.

## XP3 — parity + verify
Every net.js VR scape sends the richer `xr` (backward-compatible). VERIFY 2-client (headset + desktop):
one peer points/pinches → the other SEES the ray + gold hand. This is the acceptance gate.

## XP4 (stretch) — shared reticle
Broadcast the peer's hit point on a shared panel → you see the DOT where they're aiming ("look what I'm
clicking") on the shared terminal / 3D menu.

## Why / discipline
Turns co-presence into co-WORK — watch a teammate point at a menu button and press it. Because it edits the
shared avatar rig, XP2 ships ONLY behind a 2-client re-verify (the rig's own discipline + lean-verification:
proof proportional to risk; shared-MP is the high-risk lane). XP1 (broadcast) is safe groundwork now.
