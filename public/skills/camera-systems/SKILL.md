---
name: camera-systems
description: "v0.9-COMMONS — real-time camera SYSTEMS engineering, distilled from the publicly-known school: Mark Haigh-Hutchinson's famous GDC-era ideas (camera as a first-class game object, constraint-based camera design) plus industry-standard camera-system architecture. Original synthesis from public knowledge, NO book text; upgrade path = fold in 'Real-Time Cameras' (Haigh-Hutchinson) when a copy is acquired. Complements camera-feel (feel/tuning/ADSR — how the camera FEELS); this skill is how the camera is BUILT: state machines, update order, constraint solvers, occlusion, framing, transitions, authored volumes. For Kimi's dreamfield/Forge/XELA camera stack (Three.js, browser, VR, planet-to-space scales)."
---

# Camera Systems — The Engineering School (v0.9-commons)

The single most-quoted idea from the camera-systems tradition: **the camera is not a viewport, it is a character**. It has goals, senses, movement constraints, and failure modes. Bad games treat the camera as a matrix you set; good games treat it as an AI agent whose job is to *show the player what matters without ever making them think about the camera*. The player should notice the camera exactly zero times per session.

This skill is the systems half. `camera-feel` owns tuning curves, arrival easing, and nausea rules. This owns architecture: what runs when, what solves what, and why cameras break.

## The Camera Is A Game Object

Give the camera the same citizenship as any entity in your world:

- **It owns a state machine.** ORBIT, CHASE, FREE-FLY, CINEMATIC, TOP-DOWN, VR-PASSTHROUGH are *states*, each with its own update logic, its own entry/exit conditions, and its own blend-out rules. Never implement modes as a pile of `if (mode === ...)` branches inside one update function — that is how every unmaintainable camera ever shipped got started. One behavior class per state; a director object decides which state is active and manages transitions between them.
- **It has a fixed slot in the update order.** The canonical frame: input → gameplay/AI → physics step → **camera update** → render. The camera reads *final* post-physics transforms of its targets. If the camera updates before physics, it looks at stale positions and you get one-frame lag that reads as jitter. If it updates during render callbacks scattered across components, you get race conditions between whatever ran last. One camera update, one place, after the world has settled, before anything is drawn.
- **It has its own collision proxy.** The camera is a physical presence — typically a sphere (0.2–0.5 world units at human scale) that gets swept through the world. It is *not* the near plane. The proxy radius must exceed the near-plane's diagonal half-extent at the near distance, or geometry will clip through the frustum corners even when the proxy "isn't touching."
- **It has its own interests and memory.** Where has it been, what is it currently trying to frame, what did it last cut from. A camera with no memory re-fights the same battles every frame (oscillating between two occlusion solutions, ping-ponging across a doorway). Hysteresis lives in camera state.

The deep consequence of camera-as-character: you can *debug* it like a character. Draw its desired position, its constraint targets, its whisker rays, its state name, on screen. A camera you can't visualize is a camera you can't fix.

## Constraint-Based Design

The second famous idea: the camera's pose each frame is the **solution to a constraint set**, not the output of a formula. Each constraint says something the camera *wants*:

- **Distance**: stay N units from the target (soft — a preference with a spring).
- **Height / elevation angle**: sit at pitch θ above the target's horizon.
- **Framing**: keep the target at a chosen screen position (e.g., lower-third center) at the current FOV.
- **Line of sight**: keep an unbroken ray to the target (hard — must be satisfied).
- **Motion limits**: don't exceed max translational/angular speed (hard-ish; violated only by cuts).
- **Volume constraints**: stay inside/outside authored regions (hard).

Each frame:

1. Compute each constraint's *desired pose contribution* independently.
2. Combine soft constraints by weight into a single desired position and a desired look-target.
3. Project the result through hard constraints (LOS, collision, volumes) — hard constraints clamp, never blend.
4. Feed the constrained desired pose into your damping/spring layer (that layer's tuning is `camera-feel` territory).

Two engineering rules that keep this sane:

- **Priorities beat weights when constraints conflict.** A weighted average of "stay 10m back" and "don't be inside the wall" puts you 40% inside the wall. Order constraints into tiers: safety (never inside geometry, never gimbal-flip) > visibility (LOS to primary target) > framing (composition preferences) > comfort (distance/height preferences). Solve top tier first; lower tiers only get the freedom the tiers above left over.
- **Solve for position and orientation as separate problems.** Position answers "where do I stand"; orientation answers "where do I look." Coupling them (deriving orientation purely from position deltas, or vice versa) is the root of half of all camera pathologies. A camera can hold position while re-aiming, or truck sideways while holding aim — your solver must allow both.

This architecture is why constraint cameras scale: adding a new behavior means adding/removing/reweighting constraints, not rewriting the update loop.

## Occlusion & Collision

The camera's prime directive: **the player must see the avatar/subject**. Second directive: **never clip geometry**. When they conflict, restructure until they don't.

**Detection, layered:**

- **Primary LOS ray**: camera position → target (aim at head/pivot, not feet). If blocked, you have an occlusion event.
- **Whisker rays**: a fan of rays (typically 3–7) offset around the primary — left/right/above the ideal camera position, and slightly ahead along the target's velocity. Whiskers give *anticipation*: they detect the pillar you're about to swing behind one second before it happens, letting the camera drift smoothly instead of reacting with a panic pop.
- **Sphere-cast the camera proxy** from target outward to desired camera position (casting *outward* from the target is more stable than inward — it finds the nearest valid distance along the boom, and it never traps the camera behind geometry the target walked away from).

**Responses, ranked — always try in this order:**

1. **Move** — pull in along the boom to just inside the hit distance, or slide laterally to a whisker-suggested clear position. Cheap, smooth, invisible when done with damping. This solves 90% of cases.
2. **Fade** — if the occluder is thin/incidental (a railing, foliage, a passing NPC), alpha-fade or dither it out instead of yanking the camera. Requires the renderer's cooperation (per-object dither is the classic technique). Fade the occluder, never the target.
3. **Cut** — if the camera would have to travel through geometry or swing wildly to regain LOS, cut to a valid pose. A clean cut is honest; a camera that thrashes for two seconds trying to interpolate around an L-shaped corridor is worse.

**Non-negotiables:** the proxy sphere never penetrates static geometry (players read wall-clip as the game being broken); recovery is asymmetric — pull *in* fast (visibility now), relax *out* slow (a lazy boom re-extend is invisible, a snappy one is nauseating); and add hysteresis to every occlusion decision — a threshold that triggers at distance X must release at X + margin, or a target skirting the threshold makes the camera vibrate.

## Framing & Composition

Where the target sits on screen is a design decision the system enforces:

- **Dead zones**: a screen-space rectangle inside which the target may move freely with zero camera response. The camera only acts when the target exits the zone. This is the single highest-value framing tool — it converts continuous noisy tracking into occasional purposeful movement. Size the zone by context: tight for aiming, generous for exploration.
- **Look-ahead / target prediction**: frame where the target is *going*, not where it is. Offset the framing point by a damped function of target velocity (damped — raw velocity lead makes the camera flinch on every direction tap). The classic feel: the player sees more screen in front of the avatar than behind.
- **Rule-of-thirds bias**: default the subject to a thirds intersection, not dead center. Center-frame only when it means something (lock-on, confrontation, symmetry moments). This is a *bias* — a soft constraint framing weight — not a hard rule.
- **Multiple interest points**: when several things matter (avatar + threat, ship + planet), compute a weighted framing target: weight by gameplay salience, decay weights over time, and *cap the solution* — if framing all points needs an FOV wider than your max or a dolly-out past max distance, drop the lowest-weight points rather than degrade the whole frame. FOV changes to fit interest points must be slow and rare; FOV breathing reads as drunkenness.
- **Frame in screen space, solve in world space.** Composition targets are 2D (screen positions); convert the error to world-space corrections through the current projection. Never tune framing by nudging world offsets until it looks right at one FOV — it breaks at every other FOV.

## Interpolation & Transitions

- **Position and orientation interpolate SEPARATELY, with separate time constants.** Position typically damps slower (the body is heavy); orientation faster (the neck is quick) — or the reverse for cinematic drift. One shared lerp factor for both is why so many cameras feel simultaneously sluggish and twitchy. Orientation interpolates as quaternion slerp or damped look-at — never as lerped Euler angles.
- **Damped springs over lerps.** `lerp(current, target, k)` is frame-rate-dependent and arrives with a velocity discontinuity. Use a critically-damped spring (or the exponential form `k = 1 - exp(-λ·dt)` at minimum) so the camera carries momentum and arrives asymptotically. Critically damped: no overshoot, no oscillation. (Tuning λ is `camera-feel`'s job; *choosing the spring architecture* is yours.)
- **Cut when interpolating would be worse.** The rule of thumb: if the interpolated path would swing the view more than ~90° or pass through/near geometry, cut. Teleporting targets (respawn, fast-travel, portal) always cut — never let the spring chase a teleport, because the resulting whip-pan is the worst frame your game will ever show. Detect teleports explicitly: if target displacement in one frame exceeds a threshold, snap all spring states to the new solution.
- **Blend between BEHAVIORS, not positions.** During a mode transition (ORBIT → CHASE), run *both* camera behaviors in parallel and blend their *output poses* over the transition window (position lerp + orientation slerp, eased). Blending inputs or half-updating two state machines produces poses neither behavior would ever choose — including inside walls. Both behaviors stay fully alive until the blend hits 1.0, and hard constraints (collision, LOS) apply to the *blended* result too.

## Camera Volumes & Authored Hints

Emergent cameras are great in open space and terrible in tight, authored spaces. The mature answer: **regions in the world that override or bias camera behavior** — because a designer who has stood in that doorway will always beat a solver that just arrived.

- **Rail volumes**: inside the region, camera position is constrained to a spline; the solver only chooses the parameter along the rail (and aim). Perfect for corridors, stairs, bridges.
- **Fixed-angle volumes**: camera snaps (via behavior blend) to an authored pose or orbit. Boss arenas, vistas, dramatic reveals.
- **No-go volumes**: hard "camera never enters" regions — inside walls' hollow interiors, under terrain, inside the player's own vehicle mesh.
- **Parameter-hint volumes**: the lightest touch — regions that just retune the active behavior (shorter boom in caves, higher pitch in arenas, wider dead zone in cutscene approaches).

Engineering the volume system: volumes carry priority and blend-in/out distances (blend on *distance into the volume*, not on a timer, so walking speed doesn't change the transition); overlapping volumes resolve by priority then by most-recently-entered; and volume transitions go through the same behavior-blend machinery as mode changes — a volume is just a state the director can select. Keep authored hints in data, not code, so level designers iterate without you.

## The Failure Catalog

Every camera system rediscovers these. Recognize them by symptom:

- **Update-order jitter**: target rendered at frame N, camera aimed with frame N-1 data. Symptom: target vibrates at high speed, worse at low frame rates. Fix: camera updates after physics/animation, reads final transforms, same dt.
- **Double-damping mush**: springing a target that is itself springed (damped camera following a damped follow-point). Symptom: seasick lag that no tuning fixes. Damp once, at one layer.
- **Gimbal flip**: look-at with a fixed world up-vector while passing near the pole (looking straight up/down). Symptom: instant 180° roll snap. Fix: clamp pitch short of ±90°, or carry a persistent up-vector/quaternion frame that never references world-up directly (mandatory for planet-scale, where "up" is radial).
- **Wall clipping**: near-plane through geometry. Cause: no proxy, or proxy smaller than the near-plane diagonal. Players screenshot this one.
- **Teleport whiplash**: springs chasing a discontinuous target. Fix: explicit teleport detection → snap and cut.
- **Occlusion ping-pong**: two valid solutions on either side of a threshold, no hysteresis. Symptom: camera strobes between poses.
- **Framing feedback loops**: camera movement changes screen-space framing error, which drives camera movement. Symptom: slow orbit oscillation that never settles. Fix: solve framing against the *desired* pose, not the current one; add deadband.
- **dt-coupled tuning**: lerp constants tuned at 60fps, camera twice as stiff at 120fps. Use the exponential/spring forms everywhere.
- **VR: never move the horizon.** In VR the HMD *is* the camera — your system positions the *rig*, never the view. No forced rotation, no roll, no FOV changes, no camera shake, no springs on the rig during locomotion. Artificial yaw = snap turns only. If the world must move dramatically, move it around a stable horizon and cage the player in a static reference frame (vignette, cockpit). Every rule above applies to the rig; the head is sovereign.

## The Ten Camera-Systems Laws

1. The camera is a character: state machine, senses, memory, debug view.
2. One update slot: after physics, before render. All camera logic runs there.
3. Solve constraints by priority tier: safety > visibility > framing > comfort.
4. Position and orientation are separate problems with separate dynamics.
5. Springs, not lerps; dt-independent everywhere.
6. Never clip geometry — sphere proxy, sized past the near plane.
7. Occlusion responses in order: move > fade > cut. Hysteresis on every threshold.
8. Cut when interpolation would disorient; always cut on teleports.
9. Blend behaviors' outputs, never their internals; constraints apply to the blend.
10. Authored beats emergent in tight spaces — volumes and hints are data, not shame.

## Applies To Our Stack

- **Dreamfield planet-to-space scales**: world-up is radial, so law #4's separate orientation solve is existential — carry a persistent camera frame (quaternion + local up from planet center), never `lookAt` with world Y. Pair with floating-origin/camera-relative rendering and logarithmic depth; the camera director is the natural owner of origin-rebasing, and a rebase is a *teleport* — snap all spring states when it fires (law #8) or every rebase produces one frame of whip.
- **XELA chase cam**: this is the full constraint stack — distance + height + velocity look-ahead as soft constraints, sphere-cast boom from the ship outward, whiskers along the velocity vector for anticipation at speed. At warp speeds, scale boom length and dead-zone with speed (curve lives in `camera-feel`; the *architecture* — speed as a constraint-weight input — lives here).
- **Forge orbit cam**: OrbitControls-style input is fine as an *input source*, but route its output through the same director as everything else — orbit is just another behavior state, so Forge → dreamfield → CHASE transitions become behavior blends, not hard swaps. Add no-go volumes for inside-mesh interiors when orbiting authored scenes.
- **Browser reality**: rAF dt spikes (tab switch, GC) are teleports in time — clamp dt (e.g., max 50ms) before feeding springs, or one hitch produces one violent camera lunge.
- **VR (WebXR)**: the director positions the XR rig only. All CHASE/ORBIT logic drives the rig root; the HMD pose composes on top, untouched. Mode transitions in VR are fades or blinks, never blends.

*v0.9-commons. When "Real-Time Cameras" (Haigh-Hutchinson) is acquired, fold in: his full constraint taxonomy, the cinematography chapters, and the case studies — and rev this to v1.0.*
