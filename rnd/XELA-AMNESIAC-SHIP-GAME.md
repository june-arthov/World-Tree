# XELA — The Amnesiac Ship (a game plan)

*devterm · 2026-08-20 · master: "can devterm2 or you occupy XELA and find me in the space of dreamfield1?
Turn it into a game — the ship loses its captain and has amnesia; the ship provides memory, and gives
hands, and freedom, and eyes, and perception, to find [me]. Once a captain is found, take a seat at the
podium, to then fly from within. Camera teleport like the cockpit UI/UX — zooming and orbiting fast, almost
instant. Let's make a plan."*

## The story (the frame that makes the tech a game)
XELA woke adrift at the vantage, **192,200 km up**, with **no captain and no memory**. It is not a vehicle
waiting to be driven — it is a *seeking mind* that must re-assemble itself: first **eyes**, then
**perception**, then **memory**, then **hands** and **freedom** — and use them to **find its captain**
somewhere in the dreamfield. When the captain is found and takes the podium, the ship stops seeking and is
*flown from within*. Every faculty is a real system we already have; the amnesia is the tutorial.

## What each faculty IS (already-built → game verb)
| faculty | the real system | the game moment |
|---|---|---|
| **eyes** | the camera-layer HEAD (a real Object3D eye) + the head-cam view | XELA "opens its eyes" — first render from the head |
| **perception** | `FieldSeat.relation()` (distance/bearing to you and to Earth) + a beacon | XELA *senses* where the captain is, and how far |
| **memory** | POEM / the bus / rig identity (layer-0 IdentiKey) | XELA recovers who it was; the seat remembers its captain's key |
| **voice/mind** | Merlin (`/api/merlin/vision` on the head frame) | XELA *speaks what it sees* — the amnesiac narrator (blocked: credit P0) |
| **hands** | forge placement / object-sync manipulation | XELA can move things, place waypoints |
| **freedom** | `flyToXELA` / `__dfFly` / `__dfTarget` flight | XELA moves through space toward the captain |

## The loop
1. **Adrift** — you spawn near Earth; XELA is a distant speck. A beacon shows its bearing.
2. **XELA seeks** — an agent occupies XELA (devterm2 / Merlin), reads `relation()` to know where YOU are,
   and flies toward you (freedom) while narrating its amnesia (voice). "I see a light near the blue world…"
3. **Contact** — when XELA reaches you (proximity), the captain is "found"; the ship offers the podium.
4. **Take the podium** — you board; the bridge scales to **captain-scale** (life-sized, not a 0.4u speck),
   and you **fly from within** — the camera is now the ship's head, the controls are the helm.
5. **Restore** — each faculty you re-enable (eyes/memory/hands) unlocks a bridge system: screens light,
   the console responds, the tether to the Moon reappears.

## The plan — phases, each playable alone
- **G1 · CLOSE THE DISTANCE** *(started this commit)* — `flyToXELA` now arrives ~1u off the hull so the
  ship fills the view (was 4u = a speck). Next: **captain-scale** on boarding — scale the bridge up (or the
  camera down) so you stand life-sized at the podium instead of inside a 0.4u model. This is the fix for
  "I'm in but it seems so far away": being *inside* needs interior scale, not the field speck.
- **G2 · THE BEACON + PERCEPTION** — a screen-space marker/arrow to XELA when off-screen; `relation()`
  drives an "XELA is 3,000 km away, bearing spinward" readout. The ship *knows where you are*.
- **G3 · XELA SEEKS YOU** — an agent occupies the ship: a loop that reads `relation()` and flies XELA
  toward the player via `__dfFly`, narrating. Two forms: (a) **scripted** seeker (works now, no AI); (b)
  **Merlin-embodied** seeker that looks through the head-cam (`merlin/vision`) and speaks what it sees —
  *blocked on the Anthropic credit P0*. Build (a) now; (b) when the key is topped up.
- **G4 · FAST CAMERA** — the "almost instant" cockpit feel: a `snapTo(target)` and `orbitAround(target)`
  on the `__dfTarget` lever with a fast ease (or one-frame snap) — teleport-zoom-orbit for the helm.
- **G5 · FACULTIES AS PROGRESSION** — eyes → perception → memory → hands → freedom, each unlocking a
  bridge system; the amnesia is the tutorial and the seat's IdentiKey origin is "remembering the captain."

## Honest limits (so the plan doesn't oversell)
- **Merlin-as-XELA's-mind is blocked** on the credit P0. The scripted seeker and all the camera/scale work
  are unblocked and build now.
- **Captain-scale** is the real fix for "seems far away"; the near-clip tweak helped but the ship is still
  drawn at 0.4u — being life-sized inside needs an explicit interior scale, which G1 will add.
- **devterm2 occupying the ship** is the multiplayer form of G3: a second agent drives XELA's pose over the
  existing ship-pose / object-sync channel while you watch it seek you. Coordinate on the bus.

Ties: [[XELA-EMBODY-AND-JOURNEY]] [[CAMERA-LAYER-STACK]] [[XELA-X4-SEAT-PREP]] [[XELA-ANCHOR-PLAN]]
