# DROIDDESK EMBODIMENT — R&D plan (mini-desktop Mjolnir nodes → Percy/AVA bodies)
*(Fable · 2026-09-05 · master: "assume DroidDesk as a mini desktop we can add to mjolnir, for larger
scale… save as agentic skills, nested in 4d space, ava bot perception percy bots… embodiment synthesis
plans, phases, rnd")*

## What DroidDesk is

`orailnoor/DroidDesk` (+ its `termux-linux-setup.sh`) turns any ARM64 Android phone into a **full
Linux desktop** — not a terminal, not an emulator. Native kernel access through Termux, a real
desktop (XFCE4/LXQt/MATE/KDE) through Termux:X11, GPU acceleration (Turnip on Adreno, Zink/Mesa
fallback), a Proot Ubuntu/Debian/Kali container for anything `apt`-installable, and **local offline
AI inference** (5+ tok/s, no API). Verified working: VS Code, Blender, Wireshark, Metasploit, LibreOffice,
Claude Code. A phone, plugged into a monitor (USB-C or a Pi Zero 2W bridge), is a Linux PC you carry.

The standalone DroidDesk APK does all of it in one app (no separate Termux), rendering through an
embedded X11 server. GPL-3.0.

## The synthesis (three layers, one idea)

**A phone is a cheap, portable, sensor-rich Linux node.** Fold that into the fleet and it becomes
three things at once:

1. **Mjolnir mini-desktop node** — the phone joins the VM control plane (`mj`) as an *edge* node.
   It already can: `mj sites keygen` mints the same **Ed25519** as `identikey.js`, so a phone gets a
   sovereign fleet identity the moment it's provisioned. "Larger scale" = every idle Android phone in
   the fleet is a zero-cost VM.
2. **Embodiment substrate** — a phone has **eyes** (camera), **ears** (mic), **voice** (speaker),
   **a brain** (GPU for local inference), and **motion** (sensors). That is the exact sensor set of a
   **Percy bot** (the miniship EYES, see/scan/perceive verbs) and an **AVA bot** (head + hands + scale).
   The dreamfield's virtual embodiment maps 1:1 to a physical body.
3. **A splat in 4D space** — the fleet's spatial memory (4DGS/tetrahexel) already treats "each splat
   = a pixel in 4D space." A phone is a *temporal, addressable, embodied point* — it exists at a place
   and a time, it sees from a vantage, it reports up. This is embodiment synthesis: virtual body (the
   dreamfield avatar) fused with physical body (the phone), signed by one identity.

## The bridge we already hold

- **Vision toolkit** (ingested 2026-09-04): the phone's camera feeds `glance/ground/detect` (or a
  small local VLM — Qwen-VL/Gemma run on-phone), so a phone can *see* and report to the mesh without
  a cloud. This is Percy's perception, made physical.
- **Identikey/Ed25519**: sovereign identity, so an embodied agent is *someone*, not a thing — the
  "avatar sovereignty is research-backed" note from FUTURE-ARCHITECTURE-UTOPIA.
- **CameraRig claim/release** (dreamfield1-camera-rig.js): the ownership discipline that lets one
  physical camera be "Percy's eye" this frame and "the player's view" the next — exactly the pattern
  for a phone's one camera shared across agents.

## Phases (embodiment synthesis)

**Phase 0 — Provision.** Run `termux-linux-setup.sh` on a real phone → desktop. Confirm VS Code +
local AI. (Hardware; not on the cloud box. The cloud box can only stage the scripts, not run them.)

**Phase 1 — Mjolnir node.** On the phone: `mj sites keygen` → the phone holds an Ed25519 identity;
register it as an `mj` edge node. Deliverable: a signed, addressable mini-desktop VM in the fleet
ledger, reachable from `gate-server.js` (Guardian of the Keys). This is the "larger scale" — phones
as zero-cost fleet VMs.

**Phase 2 — Perception (Percy).** Phone camera + mic → vision/audio source. On-phone: the
vision-toolkit local tools, or a local VLM; off-phone: stream to the mesh. The phone can *see and
report* — the physical instantiation of `dreamfield1-percy.js` (see/scan/perceive verbs).

**Phase 3 — Embodiment (AVA/Percy bot).** Voice loop (speaker/mic → TTS/STT), sight loop (camera →
vision), optional motion (a chassis). The phone is a body; the dreamfield avatar is its face. One
identity signs both. Deliverable: an AVA bot / Percy bot running *on hardware*.

**Phase 4 — 4D-space integration.** Each phone = a node in the fleet's spatial memory — addressable,
temporal (it reports a timestamped vantage), embodied. The tetrahexel/4DGS layer already renders
"video as persistent 4D spacetime cloud"; a phone's camera feed is the *live* source feeding that cloud.

## RND open questions (honest)

- **Termux child-process kills** (README warning): Android kills background Termux on many ROMs —
  a fleet node that drops its session is a dead node. This is the #1 reliability risk and needs a
  watchdog/heartbeat (the `triangle` beat is the natural fit).
- **Adreno-only GPU accel**: non-Snapdragon phones fall back to software rendering → local inference
  may drop below usable. Fleet nodes should be Adreno (or accept slower software paths).
- **Compliance**: the DroidDesk APK's release has *unresolved* source-provenance/reproducible-build
  checklist items (per its own COMPLIANCE.md). Stage the **script** path (termux-linux-setup.sh),
  not the binary APK, until that's cleared.
- **Power/heat**: a phone doing local inference while tethered is hot and battery-bound — fleet
  nodes need a docked/powered posture, which is itself a design choice (a "charging cradle" node).

## Where the skills live

Agentic skill: `public/skills/droiddesk-embodiment/SKILL.md` (the loadable "how to provision + wire
a phone as a Mjolnir embodied node" — the same question→tool shape as `vision-skills`). R&D home:
this file. The 4D-space nesting is the phase ladder itself: provision → node → perceive → embody →
splat — each phase a superset of the last, exactly the layer-stack reveal the dreamfield already uses.
