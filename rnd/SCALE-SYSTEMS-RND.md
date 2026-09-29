# Scale systems R&D — why the miniship is the size of a country

## The math that makes it feel wrong (computed, not felt)

The field uses one scale for everything: `R=100` units = Earth's 6,371 km, so
**1 field unit = 63.7 km**. That's the whole bug in one number.

| object | field units | real size that implies |
|---|---|---|
| Earth | R=100 | 6,371 km radius ✅ |
| Percy's splat head-ship | ~6.4 units (×8 of a 0.8 bbox) | **~408 km** ← a country |
| scout ship ring | ~1.6 units | ~102 km |
| a human head (should be) | 0.2 m | = **3.1 × 10⁻⁶ units** |

So the miniship is **~2,000,000× too big**. That is not a rounding error — it's the fundamental
span between a planet (6.37×10⁶ m) and a human head (0.2 m): a ratio of **3.2×10⁷ (~32 million)**.

A single coordinate space cannot hold both: WebGL's float32 has ~7 significant digits, so a head at
`3.1e-6` units sitting next to a planet at `100` units is below the precision floor — it would
jitter, snap, or vanish. That's why every space game invents a trick.

## How the big games actually solve it (deep-web findings)

1. **Floating origin / camera-relative rendering** — the world is re-centred on the camera each
   frame so precision always lives where the camera is. Used by No Man's Sky, Kerbal Space Program,
   Space Engine, Elite: Dangerous. (The field's `__dfFly` already moves target+camera together; this
   is the half-built cousin.)

2. **Logarithmic depth buffer** — a standard z-buffer piles all its precision at the near plane, so
   you cannot have a planet (100,000 km) and a nose (0.2 mm) in one frustum without z-fighting.
   `z = log(C·z+1)/log(C·Far+1)` distributes precision evenly; Space Engine and Cesium both ship it.
   Cesium's numbers: with log depth you can hold a 0.1 m near plane and 10⁸ m far in ONE frustum.

3. **Scale-domain separation + seamless transition** (the NMS secret) — the planet and the surface
   are not the same scale domain. A Steam-community teardown of NMS puts it bluntly: *"you never
   move — all the celestial objects are simply rescaled and move around you … the planet shrinks
   under you."* In orbit the ship is one scale; on the surface it's another; the transition is a
   scale fade, not a real flight through one continuous metre-space. "Planetary-scale streaming"
   (genome-of-games) describes the same thing: one continuous simulation, but coordinates handled at
   *multiple scales* so arithmetic doesn't break far from origin.

## The dreamfield's specific disease

It renders **one scale domain** (R=100) and drops human-scale objects into it at "visible" sizes
(6 units) so you can see them from orbit. That's why the miniship is a country: it's a *visibility
hack*, not a scale. The planet is right; the objects are the wrong size; and there's no transition
between "orbit" and "surface" — you stay in orbit-scale the whole time.

## Relative-scale UI/UX plan (the buildable fix)

Phase 1 — **a scale ladder in the HUD** (cheap, ships today): a `SCALE` registry tags every object
with its real size in metres + its render size in units. The HUD then shows the real size next to
every blip/target ("Percy · 0.2 m · 408 km away"), and a live altitude readout ("you are 38,000 km
up"). This ends the confusion instantly: the miniship is *labelled* a head even while it renders big.

Phase 2 — **log depth buffer** ✅ DONE (`public/js/logdepth.js`): `renderer.logarithmicDepthBuffer=true`
+ a ShaderMaterial constructor patch that injects the `logdepthbuf` chunks into every custom shader
(globe, splat, aurora, scouts…). Built-in materials get them from the ShaderLib. Zero shader-compile
errors, render verified. See the injection notes in the file header — the `#include` must be
newline-bracketed and the vertex remap goes at the end of main, not after the first `gl_Position`.

Phase 3 — **scale-domain transition** ✅ DONE (`public/js/scale-transition.js`): a registry of local
objects (Percy, XELA, the 24 scouts) each carry orbit-size + real-size; a per-frame loop crossfades
`scale = mix(orbit, real, t)` where `t = 1 − smoothstep(10, 100, altitude)` — so objects hold their
inflated size in orbit (default camera ≈ 111 units / 7,115 km up, t=0) and shrink toward real size as
you descend to the surface. Real sizes come from the Phase 1 `SCALE.real` ladder, floored at 0.005
units (~318 m) — below that float32 jitters near the planet, which is exactly what Phase 4 (floating
origin) unlocks for true 0.2 m heads. Math node-tested, 26 objects auto-registered, live crossfade
verified.

Phase 4 — **floating origin** (the precision ceiling): re-anchor world coords on the camera each
frame so Phase 3's real-size objects stop jittering below float32. The field already has the `__dfFly`
moving-frame skeleton; this completes it.

## Recommendation

The planet is not broken — the *objects* are. Fix the objects, not the planet. Ship Phase 1 (the
scale ladder) first: it's a day's work, it ends the "am I small or is the planet small?" confusion,
and it's the foundation Phases 2–4 build on. No at-scale glTF needed — the at-scale planet is already
in the field; what's missing is the *relative* scale system between planet and object.
