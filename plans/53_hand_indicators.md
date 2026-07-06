# Plan 53 — Hand gesture indicators (the hand half of control-visibility in VR)

> From rnd/VR-CONTROL-INDICATORS-RND.md: hand-tracking has no gamepad, so controller-indicators is blank
> in hand mode. Give hands the same visual language — a wrist ring that glows on the active gesture + labels
> its function. Reuses handinput.js (pinch/fist/point). Ties [[unified-input]] plan 51.

## H1 — hand-indicators.js  ✓ (built)
Per-hand wrist RING that glows gold on the active gesture with a function label: pinch=SELECT · fist=GRAB ·
point=AIM · open=idle. Driven by handinput events (pinch/grab start-end + point timestamp). Positioned at
the wrist joint each frame, faces the camera. Pure gestureAction() self-test 5/5.

## H2 — mount alongside controller-indicators  ✓ (roundtable)
Mounted in roundtable next to HandInput; update() in the loop. Controllers show dots, hands show rings —
whichever input source is present. (controller-indicators + hand-indicators = both modes covered.)

## H3 — coverage sweep (next)
Mount hand-indicators in every VR scape that has controller-indicators + handinput (ballroom, dojo,
farmforge, dreamballforge, starseed, worlds, atrium, ballroomdevterm, devfield, skygraph3d). Same 3-hook
pattern (include + mount + update). The "auto check hand ctrl works in every scene" quest, completed.

## Verify
Mark on headset in hand mode: a ring at each wrist; pinch → ring glows + "SELECT"; make a fist → "GRAB";
point → "AIM". Then propagate (H3).
