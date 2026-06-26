# 05 — PERSONA / AVATAR

## The dream
- Avatar character per user; outward-facing expressions.
- **Glasses / Helmet** — the viewer/editor layer.
- **Camera system per user** — post effects, distortion fields, cinematic tones, Photoshop-like layer
  effects. Each user views the shared field through their own lens.

## ═══ GROUNDED (what's real on the box) ═══
- **The rig — built + verified.** `lib/avatar.js` = the ONE peer rig: head + eyes + body + halo +
  **2 spectral-blue hand pools** (6 joints each) + **floating name label** above the head. `makePeer` /
  `interpPeer`. Behavior-identical across every surface (the cure for the hand-copied-rig rot). Verified
  live (see-each-other + blue hands, 2026-06-26).
- **Expression carried over the wire** — the `xr` field broadcasts `{p:pitch, m:mouth, h:[hands]}`;
  Dr-XR rig adds voice-driven jaw + head-nod (`agent-drxr-avatar-rig`).
- **Per-user lens — partial.** `lib/camera.js` WorldCamera (orbit/fly/pick modes) + `theme-override.js`
  tokens. The *lens* exists; the per-user post-FX stack does not yet.

## ⏭ NEXT (one buildable step)
**Glasses/helmet editor-layer + per-user camera post-FX**: a wrist/HUD toggle that applies a personal
post pass (tone/vignette/distortion) to *your* WorldCamera only — others keep their own. Start with one
verifiable effect (exposure/tone via `renderer.toneMappingExposure`), prove it's per-client, then layer.
Don't fork the rig — extend camera.js.

Scrolls: memory `agent-drxr-avatar-rig`, `lib/avatar.js`, `lib/camera.js`.
