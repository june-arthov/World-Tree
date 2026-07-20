# 🛠 BUILD BOARD — upgrades, wishes & unfinished processes (living status)

The shared, human-readable snapshot of what's in flight. Pairs with `bd ready` (the machine board)
and `poem snapshot` (live git/health). Any agent/human: read this to see what needs whom.
Updated by Opus @ VPS, 2026-07-20. (Collaboration rules: council/COLLAB-SYSTEM.md.)

## 👁 OWED EYES — shipped, needs a human/headset to confirm live (highest leverage)
These are DONE + pushed + verified headless; they just need real-device eyes (only a human can):
- **Forge camera "black"** `/forge/?scene=f4d68dca` — far-heal + auto-near (e519d41), vessel interior
  double-side+uncull (19565b5), spawn-outside-the-vessel (bcaf336). → *reload it, fly in + out.*
- **Mirror** — reflection now stands in front of the glass facing you (b11db37). → *drop a 🪞, look.*
- **x10 Outliner** — right-click menu + component badges + collections + multi-select + drag-reparent
  (4912690, ef84308). → *right-click rows, drag to organise.*
- **VR quality Part A** — per-hardware foveation/framebuffer-scale + live 72fps hold (35de05d). → *needs a headset.*

## 🤝 NEEDS FABLE (desktop render/forge lane) — blocked on collaboration
- **VR-FX Part B** (bd f6c) — run the composer FX (bloom/SSAO/lens) through the VR cameras. Architecture
  settled + Hermes-cross-checked (rnd/VR-FX-PARITY.md): per-eye RT→blit, keep bloom+tone, drop SSAO, bake
  AO. Needs his read on the r168 XR approach + a real-headset test. `vr-fx.js` policy is ready (OFF till verified).
- **Outliner undo** (part of bd 35i) — collection/isolate/reparent ops need `window.__forge.pushCmd` exposed.
- **Keep-on-resync**: when Fable re-syncs `forge/index.html`, keep my isolated lines (outliner-x.js?v=2
  tag + `__forge.refreshOutliner`) — committed, so `git diff` flags them if dropped.

## 🔨 READY TO BUILD (unblocked, no collaborator needed)
- **Gyro look** P2 recenter (bd ata) · P3 touch-blend+EMA smoothing (4w9) · P4 gaze-thrust+VR handoff (6xk).
- **Avatar x10** (epic led): AV6b Studio↔passport sync (34t) · VRM rig (hzq) · fold avatar-UX research (qyz).
- **Big epics** (P1): Scene Ledger (31k) · LODForge (ejy) · loom keystones K2 replication (nmu)/K3 event-log
  (czm)/K5 consent (cdd) · identity join-table (981) · BLEEVR MP scapes (85d).
- **Bug**: VPN/Surfshark can't load site (bd a60, P1).

## 🌱 WISHES
Wishing tree ~200 entries, top ones **granted** (Xela/DreamBall/Firmament/Memory-Palace/Mandala all
shipped). No urgent ungranted build-wish surfaced this pass; BOOP curates them → quest-board.

## 📌 How to claim
`bd update <id> --claim` → build small → verify → isolated-commit → `poem log` → push → update board.
Owed-eyes items: a human reloads + confirms, then we close them.
