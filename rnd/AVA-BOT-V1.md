# 🦾 AVA BOT v1 — the R&D home
*(master × Fable · 2026-09-04 · the consolidated ledger for the avatar bot thread: head · body · hands · scale)*

This is the canonical index for **ava bot v1** — the avatar robot that wears a head (helmet), a
body in space, and interchangeable HANDS. Every piece of R&D and code from the claw-hand + Earth-view
thread lives here, in one navigable place, each with a BUILT vs PLANNED status. The older avatar docs
(AVATAR-X10-PLAN / AVATAR-X10-EXECUTION-PLAN / AVATAR-UX-RESEARCH) cover the pre-v1 avatar UX; this
doc is the v1 hand/scale/anti-lost layer on top.

## THE BOT (what v1 is)
A spaceship-helmet avatar that stands in the dreamfield, faces Earth, and wears tools as hands.
Three bodies of work, one bot:

| layer | what | home doc |
|---|---|---|
| HEAD | camera → headset → GLTF head → face → composer | `rnd/HEAD-CRAFT-FUNDAMENTALS.md` |
| HANDS | claw grappler + the verb collection | `rnd/RALPH-HAND-TOOLS-PLAN.md` |
| SCALE | Earth view · altitude · anti-lost | `rnd/dreamfield1/EARTH-VIEW-SCALE.md` |

## BUILT (code, node-tested, this thread)
| module | what |
|---|---|
| `public/dreamfield1/dreamfield1-hands.js` | the VERB core — 10 verbs, mirror (L/R), grapple + catapult physics, state machine, mechanics, addon format + sign statement |
| `public/dreamfield1/dreamfield1-hand-rig.js` | wear a hand + drive the grapple loop (fire → grab → catapult); resolveNodes finds parts in a GLB |
| `public/dreamfield1/dreamfield1-spectral-hands.js` | the living blue hand (spectralhands.js) as the WEARER — wrist = anchor, pinch = trigger |
| `public/dreamfield1/dreamfield1-graticule.js` | altitude → tone (7 bands, C→G spiral), ruler HUD, home bearing |
| `public/dreamfield1/dreamfield1-camera-clip.js` | auto near/far + Earth-view geometry (d = R/sin(θ/2)) |
| `public/dreamfield1/dreamfield1-camera-rig.js` | ONE camera owner (claim/release registry) |
| `public/dreamfield1/dreamfield1-headset.js` | OpenXR headset layer (the XR camera owner) |
| `public/dreamfield1/dreamfield1-face.js` | facecam → head (the living skin, consent-gated) |
| `public/dreamfield1/dreamfield1-spatial-compass.js` | volumetric field compass + `reparentBlend` (the grapple primitive) |
| `public/dreamfield1/dreamfield1-percy.js` | 🐝 Percy's body + sight — the miniship EYES, see/scan/perceive verbs, honest report |
| `public/dreamfield1/dreamfield1-percy-hud.js` | 🐝 Percy's HUD — the eye's face (sight readout, perceive, ask copilot) |
| `public/dreamfield1/dreamfield1-banter.js` | 💬 the Council banter — persona layers reflecting off each other (perception→diagnosis→oracle→mastery) |

## THE HANDS (planned → built)
- **claw1** (forge scene `36566435`): right claw hand. Real node names (read from the GLB): root
  `elbow` = pivot, `forearm` = segment, `lights_ball_hand` = emission-20 glow ball = the beacon,
  `laser_pointer` = the grappler finger (**the "claw" is a laser beam, not physical claws** — hence
  `laser` in the verb registry), `main_screen_wrist_` = wrist HUD. 5 materials on the shared
  `PaletteMaterial` palette.
- **The verb** — a hand is not geometry, it's a verb. `dreamfield1-hands.js` ships 10: grapple, punch,
  boost, drill, cut, weld, laser, paint, music, splat.
- **The mirror** — the left arm is the same verb mirrored (`mirrorManifest`: hand R↔L, part names
  `_L`/`_R`, verb kept). A/B = pair, L/R = side.
- **The mechanic** — grapple = fire (arm shoots) → hold (claw grips) → release (catapult). The
  catapult is a **kinematic exchange of handle vs handler**: the pivot transfers to the grabbed point
  and you become the pulled thing — exactly `reparentBlend`, no new physics.
- **The wearer** — the blue spectral hands (`farmforge/lib/spectralhands.js`, BLUE 0x6fd8ff) are the
  player's living hands. `dreamfield1-spectral-hands.js` bridges them to the verb system: the wrist
  is the wear-point, the pinch is the trigger. The living hand is not replaced by the tool — it is
  armed ("the blue hand as the primal tool", wrist-palette).
- **Human + AI parity** — VR pinch/trigger/grip/release and the agent's tool-verb resolve to the same
  grammar, anchored to Earth centre.

## THE DREAMBALL ADDON FORMAT (trade / sell)
A hand addon = a DreamBall + a **verb manifest**:
```
{ name, hand:'R'|'L', mesh:{ root:'elbow', head:'lights_ball_hand' },
  palette:[…PaletteMaterial…], verb:{ kind:'grapple', params:{ range,pull,torque }, pivot, head },
  sig: <IdentiKey signature> }
```
Same geometry + different verb = a different item. Signed (sovereign) → tradeable, sellable,
provenance-able. Phases: A grappler → B verb manifest → C signed format → D gloveforge → E collection
→ F parity (see `rnd/RALPH-HAND-TOOLS-PLAN.md`).

## THE SCALE + ANTI-LOST
Earth R = 100 units = 6,371 km (1 unit = 63.71 km). The half-view shot = 2R from centre = 1R altitude.
Lost is the default in isotropic space; the fix is one law — **Earth is always the reference** —
expressed three ways: tone (altitude → pitch), bearing (0° = home), distance + spawn (the ruler).
Human gets a compass; AI gets a coordinate anchor. Full detail in `rnd/dreamfield1/EARTH-VIEW-SCALE.md`.

## NEXT
- **Phase A render** (DR XR / Kimi): the engine is done — rig (fire/grab/catapult loop), spectral-hand
  bridge (wrist anchor + pinch trigger), resolveNodes (finds parts in the GLB), claw-hand mount
  (`dreamfield1-claw-hand.js` loads claw1 + mounts the rig). **VERIFIED headless**
  (`npm run verify-hands`, tools/verify-hands-headless.mjs): GLB loads (meshopt), elbow/head/claws
  resolve, fire→grab→catapult runs in a real Chromium. Remaining: the VR hand-track feed + the
  in-visor visual/feel — the code path is proven, the headset pass is the last mile.
- **Phase C format** (Fable): **SHIPPED** — `server/services/hand-addons.js` (`/api/hand-addons`) verifies a
  signed hand addon's IdentiKey sig over the RECOMPUTED `signStatement` (tamper-proof provenance), records
  it, serves the roll. Live: claw1 registered, proven by `wt15p33…`. A hand is now saveable/shareable/sellable
  with sovereign proof. (Phase D gloveforge UI + Phase E render + Phase F parity stay Kimi/Dr XR's browser+headset lane.)
- **AVA v1 assembly**: **SHIPPED** — `dreamfield1-ava-bot.js` assembles head (helmet) + claw hand (grappler,
  worn at the avatar's right hand ±0.35/-0.1/+0.15) + graticule (Earth anchor, marble sweet spot = 1R) into
  one bot, one anchor. `botManifest()` names it; `mount()` wears the claw and binds the anchor.
