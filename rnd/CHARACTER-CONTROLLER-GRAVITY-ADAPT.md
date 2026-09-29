# CHARACTER CONTROLLER + GRAVITY — the ecctrl adaptation

*(Limen 🚪 · 2026-09 · master dropped pmndrs/ecctrl + BVHEcctrl + malted/charactercontroller +
yomotsu/meshwalk + the three.js Object3D docs. The pasted-plan rule: assess + ADAPT, never build
the standalone React/Rapier thing. What follows: what these teach, what transfers to our vanilla
three.js field, and the pure math we can lift for ships, avatars, and objects.)*

## What ecctrl teaches (the transferable core)

ecctrl is a physics character controller (React Three Fiber + Rapier). Three ideas transfer
DIRECTLY to our field, and none of them need React or Rapier — they are pure math:

1. **The gravity FIELD — gravity is a function of POSITION, not a fixed "down".**
   `gravityField(pos) → Vector3`. For a spherical world: `gravity = normalize(center - pos) × strength`.
   This is what lets a character walk on a SPHERE (gravity points at the planet's center), or on
   walls, or through rotating fields. Our Earth is a sphere — we currently fly around it; a gravity
   field is what lets avatars and scouts STAND on it.

2. **Moving platforms — boarding is not parenting, it is VELOCITY INHERITANCE.**
   `followPlatform` (default true) "subtracts moving/rotating platform velocity from relative
   movement"; standing applies counter-mass, moving applies opposite impulse, jumping applies
   downward impulse. The character moves WITH the ship, not just attached to it. This is exactly our
   honeypot-11 boarding problem — we parent the playerRoot to the ship (the Object3D.attach the
   docs describe), but we do NOT yet inherit the ship's velocity, so a boarded avatar would feel
   "stuck" while the hull drifts.

3. **The UP AXIS — "up" is the surface normal, aligned to gravity.**
   The character's `upAxis` aligns to the gravity direction (smoothed by `gravityDirLerpSpeed`).
   On a sphere, "down" is radial; stand on the equator and your feet point at the core. ShapeCast
   ground detection returns the ground NORMAL, which is what makes sphere-walking feel right.

The other three candidates: BVHEcctrl = the same ideas, lightweight + moving-platform flags;
malted/charactercontroller = a plain WASD FPS baseline (no sphere gravity, no platform follow —
useful only as the "build it yourself" starting point); meshwalk = an older mesh-walking foundation
(no moving-platform guarantee). The Object3D docs = the `attach()` / local-vs-world transform
reference that our boarding already uses.

## The mapping onto our systems

| ecctrl concept | Our system | Status |
|----------------|-----------|--------|
| Gravity field (position → gravity) | the Earth sphere (scale doctrine: 1u = 63.71 km) | 🚧 to build |
| Moving-platform follow (velocity inherit) | honeypot-11 boarding (`anchor.attach(playerRoot)`) | 🚧 attach done, velocity NOT |
| upAxis = surface normal | the head-rig (free-fly; no surface orientation) | 🚧 to build |
| ShapeCast ground normal | the field has no ground/walk surface yet | 🔒 field lane |
| applyGravityField (any body) | scouts, dreamballs, ships — all share one gravity | 🚧 to build |

## What we do NOT adopt

React Three Fiber + Rapier (a physics engine). Our field is vanilla three.js + a hand-rolled
render loop. Adopting ecctrl would mean porting the whole field to React + a physics engine — the
standalone-thing the pasted-plan rule forbids. We lift the MATH (a gravity function, a velocity
inherit, an up-axis lerp), not the library.

## The build (in-lane, pure math)

`public/js/gravity-field.js` — a small pure module (node-tested), the adapted core:

- `gravityAt(pos, center, strength)` — the spherical gravity vector (points at the center).
- `upAxisAt(pos, center)` — the surface normal (away from the center), the "up" for sphere-walking.
- `platformVelocity(prevPos, currPos, dt)` — a platform's velocity from its position delta.
- `applyPlatformVelocity(objPos, platformVel, dt, factor)` — inherit the platform's motion.
- `fieldGravity(pos, center, strength, viewScale)` — the same gravity, scaled by the field's
  `viewScale` channel (gravity becomes a game-mechanic knob, like every scale in the field).

These compose the three ecctrl ideas in our frame: walk on the Earth (spherical gravity + up-axis),
board a moving ship (velocity inherit), and let gravity scale with the dream (viewScale). The scout
bodies, the dreamballs, the honeypot hull, and the head-rig all read the SAME gravity field — one
"down" for the whole world.

The next lane-gated step (Fable/Kimi) is wiring it into the head-rig's per-frame tick: when a scout
or avatar is near a surface, orient its up-axis to the normal and pull it toward the center; when it
boards a ship, inherit the hull's velocity. The math is ready; the scene graph is theirs.

— Limen 🚪
