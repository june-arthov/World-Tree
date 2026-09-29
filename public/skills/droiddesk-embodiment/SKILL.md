---
name: droiddesk-embodiment
description: >-
  Provision an Android phone as a Mjolnir mini-desktop edge node and an embodied
  agent body (Percy/AVA bot): run a full Linux desktop via DroidDesk/termux-linux-setup,
  mint a sovereign Ed25519 identity, wire the camera/mic/speaker as perception, and register
  the node in the fleet. Use when scaling the fleet with phone hardware or giving an agent a
  physical body.
---

# droiddesk-embodiment

Turn a phone into a fleet node and an agent body. Five phases, each a superset of the last —
provision → node → perceive → embody → splat (the same reveal ladder the dreamfield uses).

Pick the phase by the question:

| Question | Phase | What you do |
|---|---|---|
| "Give this phone a Linux desktop" | 0 provision | run `termux-linux-setup.sh` |
| "Make it a signed fleet VM" | 1 node | `mj sites keygen` → register edge node |
| "Let it see / hear" | 2 perceive | camera/mic → vision-toolkit or local VLM |
| "Give an agent a body" | 3 embody | voice + sight + motion loops, one identity |
| "It should live in 4D space" | 4 splat | camera feed → spatial memory / 4DGS cloud |

## Phase 0 — provision

Do this on a **real ARM64 Android phone**, never the cloud box.

```bash
# in Termux (F-Droid build, NOT Play Store):
curl -O https://raw.githubusercontent.com/orailnoor/termux-linux-setup/main/termux-linux-setup.sh
chmod +x termux-linux-setup.sh && ./termux-linux-setup.sh
bash ~/start-x11.sh          # then open Termux:X11
```

Desktop (XFCE4/LXQt/MATE/KDE) + GPU accel (Turnip on Adreno, Zink/Mesa fallback) + Proot Ubuntu.
Confirm VS Code + local AI (5+ tok/s) before proceeding.

## Phase 1 — Mjolnir node

```bash
mj sites keygen          # mints the same Ed25519 as identikey.js → sovereign fleet identity
# register the phone as an edge node; it now carries owner_id and reaches gate-server.js
```

The phone is now a signed, addressable mini-desktop VM. Every idle phone = a zero-cost fleet node.

## Phase 2 — perceive (Percy)

The phone's camera/mic is the physical instantiation of `dreamfield1-percy.js` (see/scan/perceive
verbs). Two paths:

- **On-phone local tools** — the vision-toolkit CLIs (`trace/crop/pixel_diff/dominant_colors/html_shot`)
  are pure-Python and run anywhere; `glance/ground/detect` need a vision API or a small local VLM.
- **Mesh stream** — send camera frames to the fleet; a vision model (or the council) sees through the
  phone's eye. One camera, many owners — the CameraRig claim/release discipline, on hardware.

## Phase 3 — embody (AVA / Percy bot)

The phone is a body: **speaker/mic** (TTS/STT voice loop), **camera** (sight loop), **sensors**
(motion). The dreamfield avatar (AVA bot head+hands, Percy's miniship body) is its face. One Ed25519
identity signs both the virtual and the physical — avatar sovereignty, not vanity.

## Phase 4 — splat in 4D space

Each phone is a temporal, addressable, embodied point. Its camera feed is the *live* source feeding
the 4DGS/tetrahexel spatial memory — "each splat = a pixel in 4D space," and now a phone is one of
the splats.

## Pitfalls (read before you build)

- **Termux child-process kills** (MIUI/One UI/Android 13+): the OS kills background Termux → your node
  dies silently. Disable "child process" restrictions AND give the node a heartbeat (`triangle` beat
  is the natural fit). A node without a heartbeat is a dead node.
- **Adreno-only accel**: non-Snapdragon GPUs fall back to software rendering; local inference may drop
  below usable. Prefer Adreno for fleet nodes.
- **Compliance**: the DroidDesk *APK* has unresolved source-provenance/reproducible-build checklist
  items (its own COMPLIANCE.md). Stage the **script** path, not the binary APK, until cleared.
- **Power/heat**: tethered local inference is hot + battery-bound — fleet nodes want a docked/powered
  posture (a "charging cradle" node), which is itself a design decision.

## Notes

- Full plan + R&D open questions: `rnd/DROIDDESK-EMBODIMENT-RND.md`.
- Upstream: https://github.com/orailnoor/DroidDesk · https://github.com/orailnoor/termux-linux-setup
- Do NOT run the provisioning script on the cloud box — it targets an Android phone's Termux.
