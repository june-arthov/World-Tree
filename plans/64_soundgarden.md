# Plan 64 — 🌻 SOUNDGARDEN + audio-everywhere rollout

## The garden (SHIPPED with this plan)
`/soundgarden` = the DEMO SCAPE: every best R&D tool alive in one place, on the shared spine
(net v6 reconnect+versionGuard · voice v4 + 🎭 masks · 📷 live faces · 👂 Ear mixer · 🎵 audionodes ·
🌀 nested reverb zones (cathedral grove east, underwater pond west, shimmer root) · 📊 wave walls ·
🎯 echo hunt · 🔴 loop-jam seeds · 📻 sovereign radio (library-first) · chat/readaloud/councilvoices ·
spectral hands / fly / XR / passthrough · scapecheck+audiocheck). Procedural garden scene — instant
first paint, no GLB deps, 19fps headless. Verified: eyecheck PASS + facecheck 8/8 + zones/radio/UI probe.
Purpose: (1) show visitors everything at once, (2) the REFERENCE WIRING for rolling the stack out.

## Audio-everywhere rollout (the "across all projects" checklist)
The pattern per scape = script tags (audiobus v3, ear v4, audionode v1, voicemask v1, echohunt v1,
vizwave v1, recorder v1) + 4 mounts (anodes/echohunt/recorder + lazy vizw) + Ear button + loop update()
calls + roomPreset + onclose reconnect + versionGuard — copy from /soundgarden (the reference).

| scape | spine? | has now | needs |
|---|---|---|---|
| roundtable | ✓ | FULL stack | roomPreset only (done: hall) |
| vrlab | ✓ | FULL stack | — |
| soundgarden | ✓ | FULL stack + radio | — (reference) |
| ballroom | ✓ | voice v4/avatar v3 | ear stack + reconnect wiring |
| ballroomdevterm | ✓ | voice v4/avatar v3 | ear stack + reconnect |
| farmforge | ✓ | voice v4/avatar v3 | ear stack + reconnect |
| dreamballforge | ✓ | voice v4/avatar v3 | ear stack + reconnect |
| starseed | ✓ | voice v4/avatar v3 | ear stack + reconnect |
| dojo / egg / worlds / atrium | ✓ partial | net/avatar | ear stack + reconnect (worlds=viewer: audionode+zones esp. — forge manifests carry audio[]) |
| theater | ✗ own WebRTC | — | E17 dedup onto voice.js FIRST, then stack |
| dashboard app.js | ✗ own everything | — | E17 (4x voice dedup) — big stone, plan 63 |
| /forge (Merlin) | ✗ | — | counsel sent: mount audiobus+ear script tags |

Rollout order: worlds (forge audio[] needs it) → ballroom → farmforge → dreamballforge → starseed →
ballroomdevterm → dojo/egg/atrium → theater+app.js (E17). Verify each: facecheck SCAPE=<x> + eyecheck.
