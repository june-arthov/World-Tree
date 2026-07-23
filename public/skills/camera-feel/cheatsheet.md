# The Wing-School Checklist — run against EVERY camera move before it ships
*(vow-by-vow, 60 seconds. Nausea is a dreamer waking — there are no small failures here.)*

## The Five-Vow audit
1. **Mass** — does the move's inertia match the subject's weight? (pebble ≠ planet) Any instant velocity change = FAIL.
2. **Arrival** — does it settle? Overshoot ≤2% of travel, no orbit-around-the-target, no rest jitter.
3. **Doubt** — does motion BEGIN within 1 frame of input? (completion may take its time; beginning may not)
4. **Sovereignty** — does anything move the camera without the hand? VR: is the view-rotation byte-identical to the pose? Any engine-written rotation delta = FAIL.
5. **Occlusion** — can anything pass between camera and target? If yes: is there a predictive raycast + clearance slide? (Today: OPEN — do not ship a chase/warp path that pretends this is solved.)

## Mode + transition audit
6. **Mode named?** — cockpit / orbital / warp. ("Fourth mode" = a blend — say which two.)
7. **Transition is a bridge?** — velocity/heading/target carry over; authority transfers by ceremony (announced override, like `_onCamOverride`), never ambush; no black frames, no pose discontinuity.
8. **Clip planes legal?** — derived from SCENE UNITS (we are compressed-scale, R=100), near auto-tunes, far reaches the stars, band crossings eased ~1s (no precision pop).
9. **Warp honesty?** — FOV dilation ≤15° + streaks carry the speed feel. No fake Lorentz shaders unless the GAP scrolls landed AND were verified.
10. **Scale-law read?** — any number copied from a meter-scale reference is translated to our units FIRST.

## Ship criteria
- [ ] all 5 vows pass or the failing vow is named OPEN in the commit message
- [ ] mode + transition named
- [ ] clip logic stated in scene units
- [ ] a feelcheck metric proposed for the move (even before feelcheck.mjs exists)
