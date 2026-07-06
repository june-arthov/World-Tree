# Shared XR presence — see each other POINT and GESTURE (R&D, 2026-07-06)

> "rnd xr" · the north-star is "the meeting" (multiplayer VR collaboration) · quests "friend work together"
> + "interact with you all in 3d". We just built local xrpointer (laser+select) + hand-indicators (gesture
> rings). The next XR frontier: make those SHARED — you should see your teammate's pointer ray and their
> pinch/grab, not just their hands drifting. That's what turns co-presence into co-WORK.

## What travels between peers today
`player-move.xr` carries `{ p: pitch, h: [[handPos],[handPos]] }` — head pitch + each hand's WORLD offset.
`avatar.js` renders peer hands (spectral-blue dots via handPools). So peers see hands MOVE. They do NOT see:
- **the pointer RAY** (where a peer is aiming — the laser from xrpointer is local-only)
- **the GESTURE** (pinch/grab/point — hand-indicators glows locally only)
So you can't tell what a teammate is pointing at, selecting, or grabbing. Collaboration is blind.

## The upgrade (extends net.js + avatar + xrpointer + hand-indicators)
Add two small fields to the move payload and render them on peer rigs:
- **`xr.r`** = per-hand ray direction (the target-ray forward, normalized). Render a faint laser from each
  peer hand → you SEE where they point. Reuse the xrpointer laser look.
- **`xr.g`** = per-hand gesture code (0 idle · 1 pinch/SELECT · 2 grab · 3 point) from handinput /
  controller press. Colour the peer's hand gold + show a tiny SELECT/GRAB tag → you SEE what they're doing,
  the same visual language as the local hand-indicators.
Payload stays tiny (2 dirs + 2 ints, ~6fps, same channel as h). No new WS type; just more inside `xr`.

## Plan 54 — shared pointing/gesture presence
- **XP1** broadcast: roundtable `sendMove` adds `xr.r` (hand forward dirs) + `xr.g` (gesture per hand from
  the controller press / handinput state). Pure: encode/clamp. (net contract note: `xr` is free-form.)
- **XP2** render: `avatar.js` `interpPeer` draws a peer laser per hand (from hand pos along `xr.r`) + tints
  the peer hand by `xr.g` + a small gesture tag. Reuse the xrpointer/hand-indicator visuals.
- **XP3** parity: every net.js VR scape sends the richer `xr` (it's backward-compatible — old peers ignore
  the extra fields). Verify 2-client (headset + desktop): pointing/gesture visible across.
- **XP4** (stretch) shared reticle: broadcast the peer's hit point so you see the DOT where they're aiming
  on a shared panel — true "look what I'm clicking" for the shared terminal / menus.

## Why it matters
This is the difference between "someone is near me" and "we are building together." It makes the shared
terminal (plan 52) + the 3D menu (plan 51) genuinely collaborative — you watch a teammate point at a button
and press it. Backward-compatible, tiny payload, reuses everything. Ties [[roundtable-scene]] plan 51/52.
