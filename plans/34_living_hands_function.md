# 34 — LIVING HANDS: function for the blue spectral hands (2D + 3D)

> Juna: give the blue spectral hands FUNCTION. Point → a ray-laser stretches to touch objects.
> Touch a wrist → a palette sub-menu (wishlist · env · camera · upload · tools · others — classified
> now, filled later; each gets a wishlist button). Grab / move / **throw** objects with light physics,
> collisions, and sound. Works in 2D UI and 3D/VR. Continue phases via /loop.

Grounded in what's REAL (upgrade, don't duplicate): `spectralhands.js` (blue hands, both modes) ·
`handinput.js` (gesture brain: pinch/point/grab + `e.setRay`) · `grab.js` (grip-grab + grabbables +
onMove) · `wristpalette.js` (radial wrist menu: items[]+onSelect+hitButton) · `chime.js` (WebAudio
`tone()` for SFX) · select-ray/click already in each scape. **No physics engine** (cannon-es refused,
plan 32) → light hand-rolled physics. Law: reconcile, reuse, one lib per concept.

## Phases (HND)
- **HND1 — `lib/handbeam.js` ray-laser pointer. (build now)** Each hand/controller shoots a visible
  beam that STRETCHES to the first hit interactable + a glow dot at contact; the hovered object
  pulses. VR (controller/hand ray) + flatscreen (camera-centre reticle). Pure `beamLen(hitDist,max)`.
- **HND2 — Wrist palette classifications. (build now)** Touch either wrist → the radial palette with
  the classified buttons: 🌱 **Wishlist** · 🌐 **Env** · 🎥 **Camera** · ⬆ **Upload** · 🛠 **Tools** ·
  ⋯ **Others**. Each fires onSelect(id) → scape wires it (wishlist opens the tree, env/camera/upload/
  tools their tools). Placeholders classified now, filled later. (upgrade `wristpalette` items.)
- **HND3 — `lib/handphysics.js` grab → throw → collide → sound. (build now/next)** Extend grab: on
  RELEASE, apply the controller's recent velocity as a throw; a light per-frame integrator (gravity +
  floor bounce + sphere-sphere collision) tumbles thrown objects to rest; `chime` whoosh on throw,
  thud on land/collide. Pure `integrate(pos,vel,dt,g)` + `floorBounce` + `collidePair`.
- **HND4 — 2D parity.** The same actions on flatscreen: click-drag to grab/throw (pointer velocity),
  a reticle for the beam, the wrist palette as a corner radial. Bridge-UI: one input brain, two
  surfaces.
- **HND5 — polish + classify.** Fill the palette classifications with real function, per-object grab  [✅ haptics + camera/tools filled]
  affordances, haptics (`gamepad.hapticActuators`) on touch/grab.

## Verify
Pure helpers self-tested; `eyecheck` (render + console clean) + screenshot for the beam/palette;
2-socket where grab/throw broadcasts (grab already syncs via onMove). The VR feel (beam aim, throw,
haptics) is Juna's Quest eyes-pass. `web/` untouched · gates on every step.

## Order
HND1 (beam) → HND2 (wrist classes) → HND3 (throw physics) → HND4 (2D parity) → HND5 (polish).
`/loop /selfupgrade` can carry the tail; each phase small + verified.
