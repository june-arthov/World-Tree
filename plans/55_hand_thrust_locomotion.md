# Plan 55 — Hand-thrust locomotion ("swim through space"; the dolphin fly-mode)

> Mark: both hands OPEN + pushed FORWARD → ramp thrust, glide forward along the hands; both hands FIST +
> pulled BACK to hips → reverse; neutral → coast to a stop. A pump (stroke to build speed), hands-only, no
> controller. The [oracle·ballroom] "move like a dolphin, thrust n reverse, fly mode" wish. See
> rnd/HAND-THRUST-LOCOMOTION.md. Reuses handinput + getHand + the dolly.

## LT1 — pure core (hand-thrust.js)  ✓ built + node-tested 8/8
`classifyThrust(hands,cfg)` → fwd/rev/idle from both-hands gesture + forward-reach/hip-pull.
`stepThrust(state,mode,dt,cfg)` → accel while gesturing, damped glide otherwise, hard speed clamp.

## LT2 — driver wired to the dolly  (headset-tuned)
`HandThrust.mount({renderer,dolly,handinput,camera})`: reads getHand wrists rel to the head + handinput
open/fist → classify → step → move the dolly along the level hand-forward. Wired into roundtable.

## LT3 — comfort + safety
Speed cap (~4 m/s fwd, gentler reverse), hard clamp, damped glide, level-flight default (free-fly toggle),
auto-stop on lost tracking / when not presenting. Optional comfort vignette. Don't fight thumbstick fly.

## LT4 — peer-visible swim
Broadcast the thrust pose via plan 54's `xr` so peers SEE you swimming; a wrist HUD hint (push→go / pull→back).

## LT5 — verify + tune
Seed a quest (questgen) → Mark runs it on the headset → ⚠ issues → tune the cfg (reachFwd, ramp, caps) →
propagate to VR scapes. Acceptance: push-open-forward glides you forward smoothly, fist-back reverses, you
coast to a stop, no nausea, no fight with thumbstick.
