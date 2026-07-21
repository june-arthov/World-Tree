# Dreamfield → best-in-class space sci-fi exploration (team counsel, 2026-07-21)

Master's directive: **upgrade ALL aspects toward the feel of the best space exploration games**
(No Man's Sky, Elite Dangerous, Outer Wilds, Star Citizen, Kerbal). Counsel fanned to the team —
Kimi 🌙 (Moonshot), Hermes ☤ + Dr XR 🩺 (deepseek). Below = the CONVERGENT synthesis (items ≥2
voices agreed on rank highest), tiered cheap-first. Stack reality: WebGL, Three.js r128/r168,
`rnd/WORLDSCALE.md` (Earth R=100 = 6371 km), capability tiering low/mid/high.

## Tier 1 — cheap, convergent, high feel-per-dollar (ship first)
1. **Space audio** (`field-audio.js`) — WebAudio: engine hum ∝ thrust/velocity, thruster noise,
   UI blips, doppler on flybys, radio-ify the spatial voice (bandpass+drive). *Kimi/Hermes/DrXR —
   "cheap, half the feel."* CHEAP.
2. **Warp / pulse-drive jump** (`field-warp.js`) — threshold-speed star-stretch (radial blur) +
   chromatic aberration fullscreen pass + audio whoosh. *All three.* CHEAP. **← shipping first (visible)**
3. **Living Earth** — slow cloud layer (alpha sphere @1.01R) + subtle rotation; city-lights already
   ride VIIRS night emissive. *Hermes/DrXR.* CHEAP.
4. **Distance-driven sky** — stars/constellations dim near Earth (light pollution), blaze in deep
   space; Sun heat-bloom + CA within N units. *DrXR.* CHEAP (uniform per frame).

## Tier 2 — mid, gameplay / orientation
5. **Ship-feel flight model** — Newtonian-lite momentum + flight-assist toggle + throttle curve
   (refactor `field-flight.js`, keep the pad/gamepad/VR seams). *Kimi #1 / DrXR #1.* MID.
6. **Discovery loop** — POI beacons + hold-to-scan ("signal detected" honk, Elite FSS) + named
   shared discoveries persisted with discoverer. *Kimi #4.* MID.
7. **Living orrery** — Moon with phases + Keplerian propagation + timewarp; unlocks eclipse /
   ISS-flyover social events. *Kimi #6 / Hermes #5.* MID.
8. **Constellation nav markers** — raycast hover labels (CSS2D) + lock-on target glow. *Hermes #3.* CHEAP-MID.

## Tier 3 — expensive / aspirational
9. **Seamless approach-to-surface** — quadtree/CDLOD planet terrain + atmospheric scattering you
   fly THROUGH (extend the airglow limb to full transmittance). *Kimi #2 / DrXR #1.* EXPENSIVE (the big one).
10. **Cockpit / canopy + HUD-on-glass** (Star Citizen) — static cockpit mesh on camera + fake
    refraction + RTT/CSS HUD. *Kimi #5.* MID-EXPENSIVE.
11. **Gravitational lensing** near massive bodies (Interstellar). *DrXR #4.* MODERATE (masking is the risk).

## Perf watch
- Dr XR flagged a possible **constellation-line rebuild frame spike** — verify the LineSegments
  build isn't per-frame; if it is, build once + toggle visibility. (Its "400 draw calls / 1.2M tri"
  perfscope numbers read as persona theatre — treat as unmeasured; the rebuild concern is real+checkable.)

Raw team replies archived under `game-workspace/bridge/` this session.
