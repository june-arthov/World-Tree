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

## Cypher upgrade — adapted to our stack (lined up 2026-06-23)
Fred's "Cypher VR — Upgrade Edition" spec, triaged by Archimedes. We take the ideas,
reject the React/Vite/TF.js/HF-token toolchain (we are vanilla three r128, no build; no
client secrets). Phases, all additive + gated + verified:
- **P7 — Haptics (DONE first slice).** `gamepad.hapticActuators[0].pulse()` on select/
  grab. Cheap, high-feel. Eggshell now; dojo next.
- **P8 — Native hand tracking + microgestures.** Request `hand-tracking` feature; read
  `XRHand` joints (`renderer.xr.getHand(i)` / `frame.getJointPose`) — pinch = thumb-tip↔
  index-tip distance (the one genuinely useful bit of the Cypher code), plus point/grab/
  double-pinch. Map: pinch=select, point=wishlist, double-pinch=menu. Falls back to
  controllers. **Needs careful r128 API + on-headset verification — not shipped blind.**
- **P9 — Gesture-built portals.** Pinch-hold to spawn a doorway between scenes (reuses the
  existing tunneling/door system — extend, don't clone).
- **P10 — Generative realities via Merlin (NOT client HF).** "Describe a reality" → POST
  `/api/merlin/ask` (real Claude, key in `.env`, server-proxied) → params → spawn a scene
  from our data-driven SCENES framework. The safe, better version of the HF idea.
- **Rejected:** React/@react-three/*, Vite, TF.js handpose, client-side HF token, the
  one-command clone+npm-on-prod. Ideas kept; toolchain dropped.
- **P11 — Panel/kiosk framework (started).** `panel-kiosk.js`: a floating, draggable,
  resizable **iframe kiosk** (real DOM overlay in FLAT view; immersive-WebXR can't iframe,
  so it defers in VR — `window.__xrPresenting` flag). Golden-★ wishlist bar wired to the 3
  perspectives (Percy/DrXR/Alethia → `/api/wishlist` agent tag). In `/dojo/` (🖼 button) +
  `/egg/` (🖼 Kiosk button). NEXT: in-VR panel as a texture-plane (screenshot/stream of the
  page) + adjustable 3D UI panels with the perspective stars.
- **P12 — Percy evolution.** The helper bot's "what would help?" → perspective-tagged wishes
  (which lens: bug/render/wisdom), shown back in a Hall-of-Scrolls panel.

## From the scroll (read 2026-06-24 — the loop working)
Fred added wishes via the in-world UI; read + triaged:
- **Landing:** `/dojo/` is the chosen good place to land (lean landing-hero toward it).
- **DONE this round:** Dr XR's wish → live **fps / draw-calls / tris** in the 📟 Status panel
  (`renderer.info`); status now shows **real vs total wishes**. And the **Edit-loop now
  filters out bot-noise** so Merlin reasons over *human* wishes, not auto-perceptions.
- **⚠ Scroll noise:** 14,529 wishes, ~14,500 auto-generated by bot-autonomy. Signal is
  buried. NEEDS: a triage/Hall-of-Scrolls that shows only human wishes (filter
  `!/Auto-generated/`), and probably **throttle/stop the bot auto-wisher** (it's spamming
  the scroll). Archimedes flag — fix before the scroll is unusable.
- **QUEUED (Fred's visual wishes):** (a) **big floating screen/terminal panel in-scene**
  with a screen-multiply/overlay effect (in-VR kiosk-as-texture — the hard P11b/P3); (b)
  **talk to the agents in 3D** — in-scene conversation w/ Percy/DrXR/Alethia about upgrades,
  multiplayer; (c) richer diagnostics (signal/stream indicators).

## Open questions (decide as we learn)
- Guest multiplayer? (WS requires login today — loosening is a security call, not a default.)
- Landing integration for `/dojo/` (keep login sacred).
- How much of sovrians-box to import vs. author fresh.

Each phase: build → ship → `poem log` the learning → `/archimedes` → upgrade.
See [[dojo-experience]] [[noda-integration]] [[agent-archimedes]] [[poem-context-kernel]].
