# DOJO-RND.md — experimental R&D, self-upgrading loops

The `/dojo/` world (and the Eggshell `/egg/`) are our **experimental sandbox**. This doc
is the framework + phase plan: small additive increments, each shipped behind its own
scene/mode/hook, each verified, each **feeding what we learn back into the next**.

## The loop (how we self-upgrade)
Every increment runs the same cycle — this is the "R&D loop we learn from":

1. **BUILD** — one small, additive framework piece (a scene, a mode, a hook). Never break
   the working path; everything gated so it can be turned off.
2. **SHIP + TEST** — the pack walks it on headset/browser. Reality is the judge.
3. **LEARN** — capture what worked / what didn't into the POEM journal (`poem log`) and a
   memory file. The journal IS the learning substrate.
4. **AUDIT** — Archimedes (`/archimedes`) weighs it: Q.E.D. or back-to-the-bath. Findings
   become the next build's inputs.
5. **UPGRADE** — next increment, informed by 3+4. Repeat. Frameworks left open so a later
   stage can deepen any piece without a rewrite.

Rooted in the existing rails: POEM (memory/journal), Archimedes (verify), Sifu Xibu
(keeps the map), the WS server (multiplayer), safe-restart (server changes).

## Framework shape (so upgrades slot in)
- **Scenes/modes are data-driven** — `SCENES` registry in `/dojo/`: `{bg, floor, fog,
  fogFar, spawn, build(group), name}` + `door(g,x,z,target,label,color)`. Add a mode = add
  an entry + a door. No engine changes.
- **Multiplayer is scene-scoped for free** — current scene rides in `player-move.animState`;
  any new scene is automatically a per-scene presence room. (Room: `world-tree-dojo`.)
- **Hooks are stubbed, not faked** — voice, tools, avatars each have a named seam that says
  what it is and what phase fills it. Honest placeholders > broken features.

## Phases
- **P0 — DONE.** Scenes + door-tunneling + WS multiplayer + per-scene presence + peer avatars.
- **P1 — Open Sky mode (this increment).** Open-environment scene (sky dome, floating
  platforms, far fog) — sovrians-box's "no ceiling, it is the sky." Multiplayer-ready.
  Proves the scene/mode framework extends cleanly.
- **P2 — Audio / spatial voice.** WebRTC voice (server already signals: `voice-join/leave/
  offer/answer/ice`). Framework: a `voice` module, per-scene voice presence, spatial
  attenuation by peer distance. Hook scaffolded now.
- **P3 — Multiplayer depth.** Head + hand pose sync (reuse the Eggshell head-rig), position
  interpolation (smooth peers), per-user color/name, a presence list. Tighten the netcode.
- **P4 — In-world tools.** Make the Eggshell wrist-menu real here: uploader (asset→node),
  shared screen (texture/stream), the **live in-VR terminal** (xterm→canvas→plane + input).
- **P5 — Scape import.** Pull aspects/objects from `sovrians-box-room` (and any room) via the
  rooms API → data-driven environments. Bridge to CanonCraft/LegendCraft scapes + Sifu's
  unfolded dojo (`/egg?map=sifu-xibu-scape`).
- **P6 — Self-upgrading.** Sifu Xibu + Archimedes read the journal and *propose* the next
  increment from what we learned — the loop starts feeding itself.

## Open questions (decide as we learn)
- Guest multiplayer? (WS requires login today — loosening is a security call, not a default.)
- Landing integration for `/dojo/` (keep login sacred).
- How much of sovrians-box to import vs. author fresh.

Each phase: build → ship → `poem log` the learning → `/archimedes` → upgrade.
See [[dojo-experience]] [[noda-integration]] [[agent-archimedes]] [[poem-context-kernel]].
