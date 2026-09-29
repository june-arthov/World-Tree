# SPATIAL COMPASS — a volumetric field instrument for the Dreamfield

*2026-09-03 · physics-engine R&D study + build plan. XELA as a self-aware spatial node.*

## 1. The one-sentence idea

A build-mode instrument — **the Compass** — that renders the Dreamfield not as objects
but as **fields**: every body becomes a volumetric region of pull/push/radiation/resonance,
and every ship (starting with XELA) reads its own position in that field and acts on it.
It is the difference between "there is a planet" and "I am 340 km up, in 8.7 m/s² of Earth
pull, drifting toward a zero-pull address between Earth and Moon, my radiation sail lit."

## 2. The field model — one tensor, five qualities

A field is a small, uniform record. Everything is a field; "objects" are just the densest
point of one.

    {
      id, type,             // 'gravity' | 'radiation' | 'repulsion' | 'audible' | 'propulsion'
      source,               // Object3D OR a bare {x,y,z} address in the field's parent frame
      strength,             // scalar, in game units (gravity: MU; radiation: flux; etc.)
      radius,               // influence sphere, in scene units (0 = infinite)
      on,                   // engage / disengage
      note                  // for 'audible': a name + frequency (ties to the onion Schumann layers)
    }

**Gravity** = self-centering root attraction. A gravity field pulls every registered body
toward its source with g = strength / r² (inverse square, Newtonian). Earth is the root
well (MU = 398600.4418 km³/s², already modelled in field-forcefield.js). The "self-centering
root attraction factor" is exactly this: the well is a root, bodies tend toward it, and the
field readout shows the pull vector at any address.

**Radiation** = outward pressure. Same inverse-square shape, sign flipped. The Sun's photon
pressure (solar flux / c) is the canonical radiation field. A ship with a sail reads a small
steady push away from the Sun.

**Repulsion** = bounded push, not inverse-square. A local force (a magnetic shield, a
boarding repulsor, a "keep out" bubble) that shoves bodies out of its radius and then
stops. Useful for docking and for separating flock members.

**Propulsion** = not a field at all — a one-shot impulse on a body. It is the deliberate
act: the thruster burn. The compass exposes it as a button ("impulse"), because stillness
and motion are both choices, and a compass that only reads fields cannot act.

**Audible** = volumetric sound, modelled as a field region rather than a point source. A
"cloud" of resonance with a note/frequency and a radius. Phase 1 marks it on the compass
and lets you toggle it; Phase 2 wires it to a WebAudio panner so the cloud *sounds* the way
it *looks* — loud at the centre, fading to silence at the edge, moving with its source.

The tensor-of-quality phrase means: the compass reports not "distance to X" but "what X is
*doing* to me here" — a pull in m/s², a pressure, a resonance — at every address, for every
engaged field.

## 3. Addresses in space, and zero-pull

A point in the Dreamfield is an **address**. The compass gives every address a field reading.

**Zero-pull** is the special address where two gravity wells cancel: g1 = g2. For two point
masses along a line, the neutral point sits at

    r1 = d · √m1 / (√m1 + √m2)

(the pull from each side balances). This is the simplified Lagrange-L1 idea, and it is the
dream mechanic the user asked for: an address "free of any gravitational assignment" — a
place where the ship can drift and hold without thrust, because the field itself is quiet.

The compass computes this live for the Earth–Moon pair (and any two registered wells) and
can **mark** it: drop a beacon, or drift XELA toward it. Zero-pull is also where the field
visualisation naturally dims to a neutral colour.

## 4. Parenting, kinematics, and blends — the "what is attached to what" layer

The Compass shows the **parent chain** of any object (XELA → earthRoot → scene → …), because
most spatial bugs in this repo were parenting bugs: a camera or ship written in the wrong
frame, a world value dropped into a local parent (the fast-spin class of bug fixed
2026-09-03). Self-awareness starts with knowing your own frame.

The readout:
- **parent chain** — walk `.parent` to the scene, name each link.
- **kinematics** — world position, altitude, velocity, angular velocity.
- **frame flag** — geocentric (earthRoot) vs heliocentric (solarRoot), mirroring
  field-disengage.js, so a ship knows whether "up" is Earth's or the Sun's.

**Blends between parenting** (the user's phrase) is the smooth re-parent that
field-disengage.js already does for the camera and that the boarding modules do when you
enter XELA. The Compass does not re-parent; it *reports* parentage and flags when an object's
frame disagrees with the active origin — the diagnostic half of a future blend animator.

## 5. The force palette (game mechanics)

| force | shape | source | readout | act |
|---|---|---|---|---|
| gravity | −1/r² pull | wells (Earth, Moon, Sun) | m/s² toward source | engage/disengage |
| radiation | +1/r² push | Sun, sails | µPa → m/s² | engage/disengage |
| repulsion | bounded push | shields, repulsors | N within radius | engage/disengage |
| propulsion | impulse | thrusters | Δv | button |
| audible | region | resonators | note + radius | toggle |

Engage/disengage is the core control: **gravity is a choice**, not a law the ship must obey.
Disengage Earth's well and XELA is free of gravitational assignment (zero-pull becomes
everywhere); engage it and she falls. This is the self-awareness loop — she reads the field,
then decides which fields bind her.

## 6. How it maps to what already exists (build on, do not duplicate)

- **field-forcefield.js** stays the authoritative Newtonian model (Earth gravity + drag +
  SRP). The Compass READS its `gravityAt` / `list` for the honest numbers, and owns the
  *game-mechanics* layer (engage/disengage, repulsion, propulsion, zero-pull) that the
  forcefield deliberately does not.
- **dreamfield1-xela-pilot.js** stays the flight controller (PID, orbit, formation, lock).
  The Compass's field engine yields when the pilot is not idle, and yields when a player is
  aboard (`__aboardXela`) — the same stillness rule that fixed the spin.
- **field-disengage.js** supplies the frame flag (geocentric/heliocentric).
- **dreamfield1-xela-perceive.js** is the eyes; the Compass is the *instrument*. Perception
  says "who is there"; the Compass says "what is pulling me, and where is quiet".
- **HUDL tiers** (hudl-kit.js): the Compass is a `data-tier="build"` panel — build mode only.

## 7. Build plan (this slice)

1. **dreamfield1-spatial-compass.js** — one self-contained module:
   - pure, node-tested maths: `gravityPull`, `zeroPullPoint`, `bearingDeg`, `parentChain`,
     `fieldTensor`/`fieldShape`.
   - a field registry + a small integrator (semi-implicit Euler) that applies engaged
     fields to registered bodies, gated to idle pilot + not aboard.
   - a build-mode Compass panel: parentage, kinematics, field scan (distance/bearing/pull),
     zero-pull readout, and engage/disengage + impulse + repel controls.
   - **3D field view** (shipped 2026-09-03): a compass rose around XELA, a force vector
     from XELA to each well (green=gravity pull, orange=radiation push), a wireframe
     influence shell per well, and a curved **bearing arc** from XELA to each well —
     toggled by "🔭 Field view". This is the literal compass.
   - **volumetric audible clouds** (shipped 2026-09-03): the `audible` field is now real
     spatial WebAudio — one sine oscillator per engaged cloud, gain = distance envelope
     (`audibleEnvelope`), stereo pan = source bearing (`stereoPan`). Seeded with the
     ionosphere's Schumann note (C3 · 130.81 Hz), off by default, toggled by "🔊 Resonance".
   - **re-parent blend animator** (shipped 2026-09-03): `reparentBlend(obj, targetParent,
     targetLocal, durationMs)` smoothly flies an object into a new parent's frame (world-
     space ease-in-out, then a commit re-parent). Pure frame maths (`quatRotate`,
     `applyFrame`, `lerp3`, `easeInOut`) are node-tested. This is the "blends between
     parenting" half.
   - exposes `window.__spatialCompass`.
2. **Phase 2 (later)** — HRTF 3D pan for the audible clouds (the current pan is stereo,
   first-order). Everything else in the original scope is shipped.

## 8. Honest scope notes

- This is first-order, single-well-per-source physics — not N-body. The field sums linearly
  at each body; that is enough for game mechanics and for the compass readout, and it is
  what field-forcefield.js already commits to ("honest labels — first-order").
- The `audible` field is a marker + toggle in this slice; sound is Phase 2.
- Units stay in scene units with km conversion, matching field-forcefield.js, so the Compass
  and the forcefield agree on the same numbers.
