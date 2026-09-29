# HELMET INHABIT + SCALE — upgrade plan
*(Fable · 2026-09-04 · dreamfield1 · master: "how would you upgrade the virtual avatar helmet crafts…
let's make a plan and put to memory of systems")*

The miniship3 helmet (eb158f57) is the presence body of the fleet. This plan upgrades it from a
"cute headset that glows" into a craft you **inhabit** — and ties it to the scale ladder the whole
field is built on. Seven upgrades, each grounded in the six authored parts (EYES / GLASFACE /
inner SCREENFACE / BODY / back boosters / beacon Sphere), plus the scale-indicator system that
makes the scale legible everywhere.

---

## A. FPV INHABIT + INTERIOR AWARENESS POINT
Two modes, one camera yield (the same `__aboardXela` / `__onionCamOverride` discipline that XELA
already uses):

1. **FPV** — the EYES anchor becomes the camera mount; the head-rig drives it. You are the helmet.
2. **Awareness point** — slide back *inside* the ship to a free-look point that shows the cockpit
   controls and lets you look around the interior. This is the "I am here, and here is my cockpit"
   read — the difference between being a camera and being a body in a room.

Reuse: `perceptionCam` (cockpit viewpoint), `head-rig` tick, `field-seat`/`xela-boarding` board flags.
New: the two-mode toggle (eyes ⇄ interior) and the cockpit-controls scene.

## B. VISOR CANOPY + RIM LIGHT
- GLASFACE becomes a real canopy: transmission + a faint fresnel/refraction so you feel enclosed
  by glass while seeing the field. Tiers: clear → tinted → polarized → augmented (HUD layer).
- **Rim light** on the hull/visor — a fresnel-rim emissive so the helmet reads stylised and
  colourful against the dark field (the neon-trim look).

## C. INNER SCREEN = FACE / HEAD PROJECTION (not a HUD)
Correction to earlier plan: the inner SCREENFACE was designed as a **websocket surface** that
projects a **faceforge output** — or a **webcam with computer-vision mocap** (auto-detect eye /
mouth / head) — the "someone's live face on the helmet" fun. It is the social surface, not a
telemetry HUD. Reuse the mediapanel surface already mapped to the inner screen; the new bit is
the faceforge/CV-mocap stream wired to it.

## D. BOOSTERS = GAUSSIAN-SPLAT THRUST STREAMS
Thrust becomes **gaussian splat particle streams** that fade over time — colours driven by the
user's preference — plus **shader bloom emission** with **pulse / charge-release** events. The
back boosters flare in proportion to real delta-v; a "boost" releases a charge. This is the
momentum made visible.

## E. BEACON = SOUL
The beacon Sphere is the emissive heart: pulses with your heartbeat, tints with your wish/poem,
readable across the field. "Love it — yes."

## F. SELF-PRESENCE
A self-view (your own helmet from a shoulder-cam) and a gaze reticle on the visor. You inhabit it
when you can see yourself inhabiting it.

## G. SCALE-LADDER BOARDING (mini → XELA → meteor → beyond)
The heart of the game mechanic. The craft is not one size — it is a **ladder** you climb by
boarding bigger things:
- start **mini** (the 13 cm helmet)
- dock onto a **XELA**-scale craft
- then **meteor** size, then **beyond**

Mechanism: a **scale lever inside a special part of the helmet** — a cockpit control that drives
the camera's scaling factor and the avatar's scale, with a **scale slider + indicator**. This is
the `viewScale` channel the Scale Card already touches, promoted from "readout" to "control."
It is game-mechanics as we go, so it ships as a feature (see SCALE-POWER-GAME-MECHANIC.md).

**VR note:** the fun is flying around and **grabbing onto larger flying objects** — so the scale
ladder also needs a grab/attach affordance (ride a moving thing).

---

## H. UNIVERSAL SCALE INDICATOR (dev-edit mode)
"An indicator of scale for all objects in dreamfield — a simple box that detects meshes / objects'
diameter, height, width (xyz), displayed in camera dev-edit mode."

This is the **bounding-box detector** generalised from what the Scale Card already measures:
- a `Box3` per selected object → `{ diameter, height, width }` in both **metres (true)** and
  **units (drawn)**, plus the clamp factor and the lexicon registers.
- rendered as a wireframe box + a data readout in a **camera dev-edit mode** toggle (the field
  already has dev/editor surfaces to hang this on).

---

## BUILD ORDER (dependency-respecting)
1. **H** — the bounding-box scale indicator. Smallest; it is pure `Box3` + the Scale Card's existing
   measurement. It feeds G and every other tool's honesty.
2. **A** — FPV + interior awareness point (reuses the XELA board/yield machinery).
3. **B** — visor canopy + rim light (material + shader work, no new systems).
4. **G** — the scale lever + slider/indicator (consumes H + the Scale Card's `viewScale`).
5. **D** — gaussian-splat thrust streams + bloom/pulse (needs a splat renderer already on hand).
6. **E** + **F** — beacon soul + self-presence (small, additive).
7. **C** — faceforge/CV-mocap projection (depends on the faceforge websocket + CV pipeline).

None of this touches the live `/dreamfield/` line; all additive client-side (C is one websocket
consumer, D one shader/material pass, H one dev-mode overlay).
