# Hand-thrust locomotion — "swim through space" with both hands (R&D)

> Mark: "both hands OPEN + pushed FORWARD (+z, out to max reach) → slowly increase thrust, move forward in
> the direction of the hands. Close both hands into fists + pull BACK to the hips → move backward." This is
> the dolphin/breaststroke fly-mode the tree already wished for ([oracle·ballroom] "move like a dolphin
> with a thrust n reverse trigger… fly mode"). Grounded in what we have; reuses handinput + the dolly.

## The gesture model
Two continuous states, read from BOTH hands each frame (handinput already classifies open/fist; joints give
positions relative to the head):
- **FORWARD thrust** = both hands **open** AND **extended forward** (hand z well in front of the head, near
  full reach). The further forward + the longer held, the more thrust (slow ramp). Direction = the average
  hand "push" direction (hands→forward), projected to level flight (or free-fly incl. y).
- **REVERSE thrust** = both hands **fist** AND **pulled back** (hands near/below the hips, behind the head
  plane). Ramps reverse.
- **NEUTRAL** = anything else → thrust decays to 0 (glide + damping), so you coast to a stop.

It's a PUMP, not a toggle: push-open-forward → pull-fist-back → push again = repeated strokes build speed,
like swimming. Not the thumbstick fly (that stays); this is hands-only, controller-free.

## Physics (tune on headset)
- `thrust ∈ [0..1]` ramps up while the gesture holds (e.g. +2.2/s), decays when released (−3/s).
- velocity += dir · thrust · MAXSPEED · dt; velocity damped each frame (·0.92) → glide + natural stop.
- MAXSPEED capped (~4 m/s); a hard clamp so a bug can't fling you. Reverse uses −dir at a gentler cap.
- Free-fly (include hand-y in dir) vs level-flight — a toggle; default level for comfort.

## Reuse (don't add an engine)
- **handinput.js** — open/fist gesture per hand (+ joints via getHand for position/reach).
- the scape **dolly** — move it (same object thumbstick fly moves); one shared movement sink.
- **flymode.js** — the existing locomotion lib; hand-thrust becomes a second DRIVER feeding the same dolly,
  or a mode inside it. Don't fight thumbstick fly — one of them drives at a time.
- **plan 54 (xr.g / xr.r)** — broadcast the thrust pose so peers SEE you swim (a lovely presence cue).

## Plan 55 — phases
- **LT1** hand-thrust.js pure core: `classifyThrust(leftPos,rightPos,leftGesture,rightGesture,headPos)` →
  {mode:'fwd'|'rev'|'idle', reach} and `stepThrust(state, mode, dt)` → new thrust + velocity scalar.
  Node-tested (the whole feel is in these two pure fns). ← BUILD NOW (verifiable without a headset).
- **LT2** wire to a scape: read handinput + getHand wrist/tip + head; feed classifyThrust/stepThrust; move
  the dolly along the hand-average direction; cap + damp. Roundtable first. (headset-tuned)
- **LT3** comfort + safety: speed cap, vignette/comfort option, free-fly toggle, auto-stop on tracking loss.
- **LT4** peer-visible swim (broadcast thrust via plan 54's xr) + a wrist HUD hint ("push→go, pull→back").
- **LT5** verify on headset → seed a quest (questgen) → tune from ⚠ issues. Then propagate to VR scapes.

## Safety / discipline
Locomotion can nauseate — cap speed, damp hard, default level-flight, auto-stop on lost tracking. LT2+ need
a HEADSET to tune (can't headless-verify); ships behind Mark's verify + a quest. LT1 pure core lands now.
Ties [[roundtable-scene]] [[unified-input]] plan 51/53/54, and the [oracle·ballroom] fly-mode wish.
