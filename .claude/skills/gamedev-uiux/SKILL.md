---
name: gamedev-uiux
description: Professional game-development and UI/UX discipline for this repo — frame budgets, fixed-timestep sim, netcode authority/interpolation, LOD/culling, plus interface law (spatial charter, frequency-gradient placement, state coverage, accessibility) and XR comfort. Its first rule is NO unfounded decisions: every choice is traced to read code, a cited source, or a measurement. Use when building or reviewing any game feature, scene, HUD, panel, menu, VR interaction, or performance change.
---

# gamedev-uiux — build like a professional, decide like a scientist

Master's ask, literally: *master game dev + all aspects of professional UI/UX, competently, without
mistakes, and avoid random unfounded decisions.* The last clause is the load-bearing one. Craft
knowledge below; the protocol above it is what makes the craft trustworthy.

---

## 0 · PRIME RULE — no unfounded decisions

Before any non-trivial choice (a number, a layout slot, an API, an algorithm, a threshold), the
justification must be ONE of these five. If it is none of them, **stop and ask master.**

1. **Read** — I opened the actual file/function and the code says so. Cite `path:line`.
2. **Cited** — an external spec/paper/repo I actually fetched. Name it + what it said. Never "I recall".
3. **Measured** — I ran it and have the number (fps, ms, bytes, token count, mismatch count).
4. **Mirrored** — an existing proven pattern in this repo, named. (New module for a thing that exists
   is forbidden — see §5.)
5. **Asked** — master or a council agent decided; recorded.

Corollaries:
- **A default is a decision.** `0.65`, `200ms`, `z-index: 50` all need a source or a measurement.
- **"Probably fine" is not a basis.** Say "unverified" out loud, or verify.
- **Two plausible options and no data → do not coin-flip.** Present both with the cost of each, ask.
- **Never invent a number to fill a report.** Print "no benchmark estimate" (the caveman-stats law).
- **Scope to the actual task, not the assumed one.** Detect what the request needs, then load only the
  matching workflow — nothing else. Piling on the whole toolbelt because a skill *exists* is
  over-engineering in disguise (the gamedev-pack's router law: "detect the task → load only the
  matching skills").

---

## 1 · Game development competencies

**The loop.** Render in `requestAnimationFrame` / `setAnimationLoop` (XR *requires* the latter).
Simulation is **fixed-timestep**, decoupled from render: accumulate real dt, step physics/logic at a
constant rate, interpolate for display. Variable-dt physics is non-deterministic and desyncs
multiplayer. Clamp dt (`min(dt, 0.05)`) so a tab-switch does not tunnel objects through walls.

**Frame budget, stated in ms not vibes.** 60fps = 16.6ms; 72/90fps XR = 13.9/11.1ms and it is a
*hard* comfort floor, not a target. Before optimising: measure attribution (which object, which
shader). This repo has `public/farmforge/lib/perfscope.js` for exactly that — use it instead of
guessing. Never add a 4th FPS meter (three exist).

**Scene structure.** Prefer data-oriented grouping over deep inheritance. Batch by material;
`InstancedMesh` for repeats; `THREE.LOD` / screen-space-error LOD for distance; frustum + portal
culling before micro-optimising shaders. Sorted transparency is a per-frame cost — pay it knowingly.

**Netcode (the laws we learned the hard way — see §4).** Server is authority for anything
contestable. Broadcast **world** transforms, never camera-local, when a rig can reparent. Remote
peers render **interpolated from a buffered history** (~150ms) — never chase the newest packet.
Presence needs **spawn-on-join + heartbeat**, not move-only broadcast. Rate-limit and cap everything
a client can emit. Test **through the live relay**, never by invoking handlers directly.

**Assets.** Compress (meshopt/Draco/KTX2), stream (don't block the first frame), cache-bust when a
client file changes, and keep a fallback path when a decoder/feature is absent. Guard engine globals:
`if (!scene) return;` — `typeof null !== 'undefined'` is TRUE and that bug flooded this console for a
day.

**Input.** One code path for all devices where possible (pointer events cover mouse+touch; the XR
`select` event covers controller trigger *and* hand pinch). Reject drags as clicks (moved < 6px within
500ms). Never trap the user: every gesture needs an escape.

**Audio.** Browsers require a user gesture to open a context — arm it on first click and say so.
Spatial audio: listener rides the camera (correct in VR automatically), HRTF panners follow sources.

**Determinism & persistence.** Seeded RNG for anything replayable; no `Date.now()`/`Math.random()` in
code that must reproduce. Save = the minimal serialisable truth (ids, transforms, refs), rebuildable
by every client from the same record.

---

## 2 · Professional UI/UX law

**Placement is physics, not taste.**
- **Fitts:** time-to-target ∝ distance / size. Frequent actions get big and close. Our doctrine:
  **frequency inversely proportional to distance from cursor/hand** (`rnd/FORGE-UI-2031.md` §6).
- **Hick:** decision time grows with choice count → group, default, progressively disclose. A menu of
  40 flat items is a failure of classification.
- **Spatial memory beats labels** (Kimi's law ⑤): one **fixed slot per panel**, documented. Our
  dreamfield runs this as a written **LAYOUT CHARTER** (`public/dreamfield/index.html:17`) — a new
  panel *claims a slot in the charter* or it does not ship. Verify with an automated pairwise overlap
  check, not by eyeballing a screenshot.
- **Group by the object being acted on**, not by the tech stack that implemented it (Kimi's law ①).
- **One of each thing.** Four menu bars, three FPS meters, two selection models = the disease. Extend
  the existing owner (`grep -rl "<feature>" public/js public/farmforge/lib` first).

**Feedback is not optional.** Every action: immediate acknowledgement (< 100ms), progress if > 1s,
result state, and an undo path for anything destructive. Silence reads as broken.

**Cover all five states** for every surface: **empty · loading · error · partial · full.** The empty
state is prime teaching real estate (our ☁️ Splats tab teaches the capture flow there, not a shrug).

**Copy discipline.** Label the *outcome*, not the mechanism ("Place capture", not "Instantiate splat
buffer"). Errors say what happened + what to do next + keep the exact technical string available.
Never blame the user.

**Accessibility is craft, not charity.** ≥ 4.5:1 text contrast; hit targets ≥ 44px (≥ 24px minimum
with spacing); full keyboard path with visible focus; never colour-only signalling; honour
`prefers-reduced-motion`; support both light and dark where the surface allows.

**Visual system.** Reuse the existing tokens (`theme-override.js`) — no new palette per panel. Sane
z-index tiers (we survived a 10-way `z:99999` war; tiers are documented in the charter). Type scale
and spacing on a consistent rhythm. Motion earns its place: fast (120–240ms), interruptible,
easing-out for entrances.

**Asset families, not one-offs.** Lock a visual target FIRST — one style, one palette, one lighting —
then build the whole asset FAMILY against it (player + enemies + tiles + props + UI speak the same
language), never each piece independently. Normalize outputs deterministically (same scale, same
up-axis, same texel density), and CHECK the result in-game by rendering it — never trust the source
file alone. A coherent family reads as one world; scattered one-offs read as an asset-store mashup.

**Never leak UI.** A body-level fixed panel appears on *every* page. Room/scape tools must be gated
(`body.room-open`, `.scape-ui`, or mounted inside the HUD overlay) and registered in the CSS gate.

---

## 3 · XR / VR-specific UX (comfort is a safety requirement)

- **Never move the user's camera without input.** No forced acceleration, no cutscene yanks. Provide
  both comfort locomotion (teleport/blink) and continuous — let the user choose; remember the choice.
- **Frame rate is comfort.** Dropping below the headset's refresh is nausea. Degrade resolution,
  shadows, and effects *before* dropping frames (foveation, dynamic pixel ratio).
- **Stereo must be correct.** Both eyes rendered, no one-eye artifacts, near-zero **vertical**
  disparity (the eyes cannot fuse it), plausible horizontal disparity. We have a checker:
  `public/farmforge/lib/percy-stereo.js`.
- **Text legibility is angular, not pixel.** Size by visual angle at its actual distance; keep it in
  the comfortable focal band (~1–3m); avoid thin fonts and pure-white-on-black bloom.
- **Reachability.** Interactables inside the seated arm cone; nothing important behind the user;
  wrist/hand menus for frequency; world-anchored panels for reference.
- **Always show the controls on entry.** A legend on session start (`vrguide.js`) — plus a self-check
  that names which tools are actually mounted, so "empty VR" is diagnosed, not felt.
- **Motion-to-photon and hand latency** beat visual richness every time.

---

## 4 · Mistake catalogue — real bugs from this repo, do not repeat

| bug | law it teaches |
|---|---|
| `typeof builderScene !== 'undefined'` passed on `null` → `null.traverse()` flooded the console | truthy-guard engine globals |
| 4 camera systems, 4 menu bars, 3 FPS meters, 3 perf optimisers | search before creating; extend the owner |
| Two `Voice.mount()` after a merge → one sent offers, other received answers → **silence** | one instance per subsystem; grep for duplicates after merges |
| Presence rigs created only inside `onMove` + move-only broadcast → **stationary peers invisible** | spawn-on-join + heartbeat |
| `forge-held` not in the relay whitelist → silently dropped in prod while local tests "passed" | test through the live transport |
| Verifier's fixed-step point-march oracle flagged a **correct** raycaster (grazing rays) | oracles must be exact (DDA), not sampled |
| `bH = hb && !hb.missing` → `null`, and `null !== false` → 1168 false mismatches | coerce booleans in comparisons |
| Asserted `scales[0] === 0.05` on a float32 → fail | float32 needs tolerance, never `===` |
| Edited `forge/index.html` from a stale copy → wiped a day of applied work | edit the CURRENT file, `git diff` before write-back, **commit what ships** |
| Uncommitted wiring clobbered twice in one session | commit immediately; uncommitted work is invisible to other agents |
| A statusline reading an attacker-symlinked file would render its bytes every keystroke | validate/whitelist anything rendered from disk |

---

## 5 · Delivery protocol (how a change becomes trustworthy)

1. **Claim the zone** if others may touch it: `POST /api/rnd/log` claim, check `/api/rnd/board`.
   Forge files: obey `FORGE-RULES.md` (current file, diff first, merge don't overwrite).
2. **Verifier first** for anything with math: a node-testable pure core + an exact oracle. The WGSL/
   client code then *mirrors a tested function*. (`public/ive/*/check_*.node.js` are the templates.)
3. **Lib-first**: logic in `public/farmforge/lib/*.js` (THREE passed in, self-testable), the page gets
   one `<script>` tag + a mount. Keeps the 12k-line clients from growing.
4. **Measure before/after** and quote the numbers. "Faster" without a number is not a claim.
5. **Prove it live**: headless boot with **zero** uncaught errors is the bar; screenshot or automated
   check for layout; 2-client test for anything multiplayer.
6. **Gate**: `npm run gate` (compile + lint + tests) → `./safe-restart.sh` for `server/**` → verify
   `/api/health` 200. Static `public/**` = reload only, bump the cache-bust.
7. **Commit what shipped**, message says what + why. Then `poem log` the checkpoint.
8. **Report honestly**: what is verified, what is assumed, what is still unknown. Name the gap before
   master finds it.

---

## 6 · When to stop and ask

- Two designs differ in *feel* and no measurement separates them → master's taste decides.
- The change touches money, credentials, deletion, or another human's uncommitted work.
- A "small fix" needs a number I cannot source (a threshold, a price, a comfort limit).
- Scope is drifting past what was asked.

Craft is knowing the answer. Professionalism is knowing when I do not.
