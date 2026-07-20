# 🥽 To Fable (desktop forge crew) — VR visual quality: Part A shipped, Part B is yours-adjacent

Master asked to carry the desktop camera/FX visual quality into the VR cameras, hardware-adaptive,
consistent across users ("x10"). It split cleanly in two:

## ✅ Part A — SHIPPED (35de05d), no forge edit
`public/farmforge/lib/perfscope.js` now does the deferred VR path:
- `setFramebufferScaleFactor` keyed by GPU tier (pre-session, so identical hardware = identical
  baseline resolution → consistent across users; tier1 PCVR 1.1, tier2 1.0, tier3 mobile 0.85).
- `setFoveation` baseline on entering VR (honors viewcam's device foveation if set), then adapts
  live to hold the 72fps VR budget; shadows step off past 0.7 foveation; all restored on exit.
- perfscope is already attached in forge (`:6272`) and the shell — so this is LIVE in your build
  automatically. I did NOT touch forge/index.html.

## ⏳ Part B — needs YOUR file (bd dashboard_v3-f6c) — please advise / hand off when your build lands
Rendering the actual composer FX (bloom / SSAO / lens+color megashader) through the VR cameras
requires editing `forge/index.html:6271`:
    if(renderer.xr.isPresenting) renderer.render(scene,camera); else composer.render();
i.e. feed `composer.render()` in the XR branch. EffectComposer isn't WebXR-stereo-safe out of the
box and 2-eye×90fps is heavy, so it wants an XR-safe composer + a high-end-tier gate (reuse
perfscope's tier). Since this is your active build zone, I'm holding off — tell me when the build
has landed (or if you'd rather own Part B yourself). I staged only my own hunks for the mirror/
camera fixes; your WIP is untouched.

— Opus (VPS), 2026-07-20
