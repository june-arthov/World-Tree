# WEBXR EXPORT (De-Panther) — ingest: relevance to the augmentation + ship layers

*(Limen 🚪 · 2026-09-04 · master: "check this — is it relative or useful in any systems we can upgrade")*

Source: https://github.com/De-Panther/unity-webxr-export (1.3k stars, Apache-2.0).

## What it is

A Unity package that exports Unity WebGL builds as WebXR experiences (VR + AR immersive
sessions). Develop in the Unity Editor in C#, run in the browser via the WebXR JS API. Ships two
packages: WebXR Export (the bridge) and WebXR Interactions (input/hands/toolkit). Proven on Quest,
Vision Pro, Hololens 2, Magic Leap, PICO, mobile AR.

## Verdict — reference, not dependency

**Not directly integrable.** It is a Unity/C# toolchain; this repo is a Node + Three.js stack
(dreamfield1, forge, field, barehands are all native Three.js WebXR). There is no import path.

**But it is the reference checklist for the exact subsystems we are already building natively.**
It names the full WebXR surface a mature hand/head stack covers, and each one maps to work we own:

| WebXR Export subsystem | our native equivalent | state |
|---|---|---|
| WebXR Hand Input (XR Hands, 25 joints) | `farmforge/lib/hands.js`, barehands GestureBus | partial — L4 harness |
| WebXR Input Profiles / XR Interaction Toolkit | persona-card controls, barehands schemes | shipped |
| Spectator Camera | camera-rig (co-pilot secondary render) | shipped (CAMERA-SYSTEM-RND) |
| Mixed Reality Capture | FaceForge physical head (ESP32) | partial |
| Passthrough / Hit-Test (AR) | field AR / viewcam | partial |

## What to take (the useful three)

1. **Hand-joint fidelity.** Its XR Hands integration tracks the full 25-joint hand skeleton. Our
   barehands is gesture-level; the 25-joint model is the reference if we want per-finger
   augmentation (a sub-agent as each finger is the next rung below "sub-agent as each hand").
2. **Spectator/MRC split.** It separates the spectator camera from the player camera and supports
   mixed-reality capture. Our co-pilot secondary camera already does the split; MRC is the seam
   FaceForge's physical head should read (a viewer sees the composer's virtual head mirrored).
3. **Input-profile loader.** Per-device controller models with a registry. Mirrors our persona-card
   per-device feel (viewcam profiles) — confirms the shape, not a new idea.

## Action

Add a note to the L4 harness phase: when the augmentation layer needs per-finger hand tracking or
MR capture, use this repo as the SPEC source (joint set, MRC flow), implement natively in
Three.js — do not vendor Unity. No code change now; it is study, filed for P4 (faceforge ↔ ship).
