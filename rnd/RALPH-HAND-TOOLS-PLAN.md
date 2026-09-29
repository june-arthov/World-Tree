# 🦾 GLOVEFORGE — THE HAND FORGE · Ralph Phase-Plan
*(master × Fable × Kimi 🌙 × DR XR 🥽 · 2026-09-04 · from "a claw hand asset" to "hands as verbs you can trade")*

## THE VISION
A hand is not geometry. A hand is a **verb**. The grappler claw doesn't just look like a claw — it
*does* grapple: it shoots, it grabs, it catapults. The north star: every hand in the collection is a
**geometry + verb + signature** — a self-contained DreamBall addon you can pick up, wear, and later
**trade or sell** like a skin with a move.

## THE ASSET WE START FROM (claw1 · scene 36566435 · 5 nodes · 5 materials)
Grounded in the live scene + GLB (node names read from the file, not recalled):
- **elbow** — the ROOT node (the pivot point), confirmed.
- **forearm** — the arm segment.
- **lights_ball_hand** — the emitter ball: `PaletteMaterial002`, **emission_strength 20.0**, white-hot,
  roughness 0.12 → the beacon that says "I have a target" and the thing you aim with.
- **laser_pointer** — the grappler finger. **The "claw" is actually a LASER beam, not physical claws**
  — which is why `laser` sits in the verb registry beside `grapple`. Fire = the laser extends and grabs.
- **main_screen_wrist_** — a wrist HUD/screen (note the trailing underscore — it's part of the name).
- **materials** (the palette is already the shared WORLD-SHADERS `PaletteMaterial` convention — mergeable):
  - `003` gold brass (base .30/.29/.045, metallic .57) — the arm/body.
  - `002` the glow ball (emission 20.0) — the light.
  - `001` cyan emitter (emission strength 3.65, metallic .68) — an energy seam.
  - `006` polished mirror metal (metallic 1, roughness .118) — the claw edges.
  - one more (the 5th) — the finger/wrist detail.

## THE MECHANIC — the grappler (Spider-Man web-shooter, but the arm IS the web)
- **Fire** — the arm shoots OUT from the elbow: claw + `lights_ball_hand` fly as a projectile (the
  elbow is the pivot; the hand is the payload).
- **Grab** — the claw closes on whatever it hits (an item to collect, or a surface to pull toward).
- **Catapult / swing** — the core idea, and it is a **kinematic exchange of handle vs handler**: the
  instant the claw bites, the *handle* (pivot) transfers from your body to the grabbed point, and the
  *handler* (you) becomes the thing being pulled. One moment of transference through virtual space.
  In the scene graph this is exactly the **re-parent blend** we already built (`reparentBlend` in the
  spatial compass): re-parent the player to the grabbed object, blend, release. No new physics — a
  re-parent is the whole trick.
- **Verbs** (the input grammar, shared human + AI): `fire` → `hold` → `release`. In VR it's
  trigger/grip/release; for AI it's the same three verbs resolved against the home anchor (Earth
  centre) — the claw is both a toy for hands and a tool for agents (collect, travel).

## THE MIRROR — the opposite arm (A/B · L/R)
The claw ships RIGHT-handed (scene root `elbow`). The left arm is **the same verb, mirrored geometry**
— never a second build. `mirrorManifest` (dreamfield1-hands.js) flips `hand: R↔L`, mirrors the part
names (`elbow → elbow_L`, `lights_ball_hand → lights_ball_hand_L`), and **keeps the verb** — a left
grapple is the same grapple. Naming: **A/B = the pair identity, L/R = the side** (clawA_L + clawA_R
are one pair; clawB is a different hand). Runtime mirror is `scale.x = −1` + `material.side = DoubleSide`
(or bake a true _L GLB for clean culling); the verb manifest carries `hand` + the mirrored pivot/head.

## THE COLLECTION (each = geometry + verb, a DreamBall addon)
| hand | verb | reference |
|---|---|---|
| grappler claw | grapple · collect · catapult | Spider-Man shooter |
| punch gloves | melee · multiplayer battle | boxing |
| booster gloves | fly far · super-jump | Superman |
| mega arms | drill · cut · weld · laser (tools) | Mega Man |
| paint gloves | painting · trails | Tilt Brush |
| musical gloves | audio · play the field | the shell octave |
| plasma splat gloves | gaussian-splat audio-visual | the grimoire thesis |

## THE DREAMBALL ADDON FORMAT (how we trade + sell)
A hand addon is a DreamBall (the existing sealed format) plus ONE new field — the **verb manifest**:
```
{ sceneId, name, author,
  mesh:   { root:'elbow', head:'lights_ball_hand', claws:[...] },   // the pivot + payload names
  palette: [... PaletteMaterial ...],                                // shared WORLD-SHADERS palette
  verb:   { kind:'grapple', params:{ range, pull, torque }, pivot:'elbow', head:'lights_ball_hand' },
  sig:    <IdentiKey signature over the above> }                     // already the dreamball pattern
```
The verb is what makes it an *addon* instead of a *model*: same geometry, different verb = a different
item. Signed by IdentiKey (sovereign, already the rule) → tradeable, sellable, provenance-able.

## THE PHASES (Ralph loop — one stone, build → verify → seal → next)
- **Phase A — the grappler** · *Kimi 🌙* — shoot/grab/catapult on claw1; the re-parent-blend as the
  transference primitive. Verify: grab a ball, catapult to it, land where the claw bit.
- **Phase B — the verb manifest** · *Kimi 🌙* — hands stop being meshes; the `verb` field + input
  grammar (fire/hold/release) drives the arm. One verb shipped = the pattern proven.
- **Phase C — the DreamBall hand format** · *Fable* ✅ **SHIPPED** — the sealed addon (geometry + palette +
  verb + IdentiKey sig), so a hand can be saved, shared, and later sold. `server/services/hand-addons.js`
  verifies the sig over the recomputed `signStatement` (tamper-proof), records + serves the roll. Live:
  claw1 registered, proven by a sovereign wt1 key.
- **Phase D — the gloveforge** · *Kimi 🌙* — assemble hands from parts (pick a root, a head, a verb);
  the forge-side surface for building the collection.
- **Phase E — the collection** · *Kimi 🌙 × DR XR 🥽* — punch, boost, mega, paint, music, splat, each
  as a Phase-A-grade grappler (verb + re-parent). Battle + travel + tools + art in one vocabulary.
- **Phase F — human + AI parity** · *DR XR 🥽* — the same verb for both: VR trigger/grip and the AI
  tool-verb resolve to one grammar, one anchor, one hand.

*One line: the claw hand is the proof that a hand is a verb — build the grappler, seal it as a signed
DreamBall, and the rest of the collection is the same verb wearing different geometry.*
