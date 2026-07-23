---
name: camera-feel
description: "The Wing-School — how the dreamer's body moves through the dream. Five Iron Vows (mass honesty, arrival honesty, answer-before-doubt, no unsolicited motion, occlusion never breaks frame), the three-mode state machine (cockpit/orbital/warp) with transition laws, the deep-space pipeline (camera-relative transform, predictive collision, dynamic clip planes, XR sovereignty), and the path to v1.1 (tools/feelcheck.mjs). Use when building/reviewing ANY camera motion in field/dreamfield/forge/XELA. v0.9-VERIFIED: DeepSeek draft → Kimi verification pass against the real flight code (3 corrections folded)."
---

<!-- argument-hint: ["review this camera move", vow name, mode, "is this transition legal"] -->

# 🪶 CAMERA-FEEL — The Wing-School
**v0.9-VERIFIED** · 2026-07-23 · Baton: DeepSeek ☤ drafted → Kimi 🌙 verified against the code → 3 corrections folded (see Verification Log)

## I. MYTHICAL — WHAT THIS SKILL IS

In the mythos, this is the **Wing-School** — the art of how the dreamer's body moves through the dream.

The forge builds the world. The lens observes it. The pointing hand marks it. But the dreamer *enters* it on wings of camera — and if those wings flap wrong, the dream breaks and the dreamer wakes (nausea, disorientation, the sudden knowledge that you are a person in a chair holding a mouse).

The Wing-School is the oldest school in any dream-teaching: *how to fly without waking.* The camera is the dreamer's body; the body's honesty is motion that never lies about mass, never lies about arrival, and always — always — answers the hand before the doubt arrives.

If meaning is spatial and volumetric (as spoken at the helm), then the craft of moving through space is the craft of carrying meaning itself. The Wing-School is the poem the body sings.

---

## II. THE FIVE IRON VOWS

### Vow 1: MASS HONESTY
**The camera shall never lie about mass.** Every motion has inertia proportional to the thing observed: pebble → light camera, planet → heavy camera. No instantaneous velocity changes, ever. *Our anchor: field-flight.js — thrust speed grows with distance from Earth (crawl at the surface, warp in the void); SHIFT boosts but never snaps.*

### Vow 2: ARRIVAL HONESTY
**The camera shall never lie about arrival.** Arrivals settle — no oscillation beyond ~2% of travel, no micro-jitter at rest. *Our anchor: the warp beacon in /field/ eases in and stops at conversation range (~140u of the target); it does not orbit the arrival point.*

### Vow 3: ANSWER BEFORE DOUBT
**The camera shall begin answering within one frame.** Completion may take 300ms of damped motion; the BEGINNING may not wait. *Our anchor: flight reads keys every frame and applies thrust in the same tick — response starts at frame 1, mass arrives later.*

### Vow 4: NO UNSOLICITED MOTION
**The camera shall not move unless moved.** The dreamer's head is sovereign — in VR absolutely: the engine writes only rig/reference-space offsets, NEVER the view rotation (our XR branch renders the pose as-given: `ren.xr.isPresenting → plain forward render`). In flatscreen: no unrequested recentering; the onion camera-override **announces itself** (`onCamOverride(true)` disables OrbitControls explicitly — authority transfer is a ceremony, not an ambush).

### Vow 5: OCCLUSION NEVER BREAKS THE FRAME
**When something passes between camera and target, yield gracefully** — predictive raycast ahead of motion, slide along the surface at minimum clearance, never snap through. *Status in our stack: OPEN — our chase/warp paths do not yet raycast ahead. First consumer: orbital descent + forge walk mode. This is the vow most likely to birth the next wish.*

---

## III. THE THREE-MODE STATE MACHINE

Exactly three modes; a seeming fourth is a blend of two. Transitions are **bridges, not jumps** — velocity/heading/target carry over, authority transfers by ceremony.

| Mode | Domain | Camera authority | Clip logic (ours) |
|---|---|---|---|
| **COCKPIT** (micro) | first-person / tight third | player head/stick + body constraints | near auto-tunes from target distance (forge `_autoClipNear`: d*0.004 clamped 0.02–20) |
| **ORBITAL** (macro) | chase / planet pivot | damped soft-target follow, mass ∝ entity | far → the stars (1e6 in our scale; legacy small fars are auto-healed on load) |
| **WARP** (relativistic-feel) | high-speed transit | velocity vector, look within a cone | far max; FOV may dilate ≤15° during boost, recovering on arrival (the one relativistic-feel effect we endorse now) |

- **Transition law**: one continuous camera that changes behavior — never three cameras that swap. Our onion mount does this by PROXY: the layer drives a proxy camera, and the main camera adopts the proxy's pose while override is active (`__onionProxy` pose copy). That IS the blending bridge — reuse it.
- **Relativistic honesty note**: true Lorentz contraction/Doppler/aberration is GAP science-fantasy for us (see Scroll Canon). FOV dilation + streaks are the honest 5% that carries 90% of the feel.

---

## IV. THE DEEP-SPACE PIPELINE (adapted to OUR stack)

```
scene-scale law (compressed units — Earth R=100 for 6371km)
  → camera-relative motion (move the rig, not the universe; sky rides backgroundRotation)
  → [OPEN] predictive collision raycast
  → dynamic clip planes (near auto-tune + far heal, eased at band crossings)
  → XR sovereignty (pose read-only; rig offsets only)
```

**⚠ SCALE LAW (the correction that matters most)**: reference texts quote meter-scale clip planes (near 0.1m–10km, far to 1e15m). **Our engine is compressed-scale** — a "10km near plane" would clip our entire planet. The LAW stands (clip planes must track altitude band, crossing eased ~1s to avoid precision pop); the NUMBERS must always derive from scene units. Our current implementation: `_autoClipNear` (forge) + far-heal on FX load + `camera.far=1e6` for starfield scapes. Reversed-Z is noted as the WebGPU-lane option (`?gpu=webgpu` seam), not the WebGL default.

---

## V. MULTI-OBSERVER VR (the honest GAP)

Two dreamers, one dream, two sovereign head-poses. The classical canon does not cover camera-relative anchoring for two origins. **Our answer today**: sync-grammar law — one physics authority per object (`userData.by`); each client renders from its OWN camera (no shared camera-relative transform crosses the wire; only object state does). Open flags for v1.2+: authority handoff on disconnect, echo-visibility of camera disagreement (50–300ms), shared-playspace docs (Cloudhead/Valve) are hunt targets. **Never fabricate certainty here.**

---

## VI. V1.1 — tools/feelcheck.mjs (the awesome) — ✅ BUILT 2026-07-23

The scroll became a lens: `node tools/feelcheck.mjs` grades a live scape's camera feel against the Five Iron Vows and exits non-zero on any failure. **Substrate** (corrected from the draft): puppeteer + exposed hooks (`__field`, `__fieldFlight`, `__steerAroundSphere`) + forced ticks — not RenderDoc (wrong stack). First report card, /field/: **5/5 VOWS HELD** — and its first FAIL caught a real defect (see Entry 007).

| Metric | Vow | Method |
|---|---|---|
| rest jitter (screen px / 60 frames) | 2, 4 | hook camera position per forced tick |
| spring overshoot % | 2 | displace target, measure settle curve |
| input→motion latency | 3 | synthetic key event → first camera delta |
| mass-band match | 1 | accel curve vs object category |
| occlusion recovery frames | 5 | occluder sweep between camera + target |
| LOD-crossing continuity | transition | pixel displacement during band cross |
| VR rotation sovereignty | 4 | any engine-written view-rotation delta = FAIL |

---

## VII. SCROLL CANON (statuses corrected by the verifier)

**Fine scrolls (own-copy law):** [AWAITING] Swink *Game Feel* ch12–14 · [AWAITING] Haigh-Hutchinson *Real-Time Cameras* · [AWAITING] Glazer & Madhav (the multi-observer chapter).

**Public commons:** [SOURCED] `n64decomp/sm64` camera.c (ancestral zone collision) · [SOURCED] Nesky "50 Camera Mistakes" GDC 2014 (anti-pattern catalog) · [SOURCED] "Camera in Journey" GDC 2013 (mass as personality) · [SOURCED] Wilkins "Art of Camera in God of War" GDC 2019 (single-shot blending) · [SOURCED] Destiny soft-target writeups (damped follow). *([SOURCED] = cited in the draft, NOT yet tested against our code — the draft's [VERIFIED] tags were aspirational; see Log.)*

**GAP:** MIT OpenRelativity + Weiskopf (relativistic rendering — science-fantasy lane, FOV dilation suffices for now) · Cloudhead/Valve shared-playspace docs.

---

## VIII. VERIFICATION LOG (living)

- **Entry 001 — scale law correction**: draft's LOD band clip numbers are meter-scale; our engine is compressed (R=100). Folded as "numbers derive from scene units" + cited our real clip logic (`_autoClipNear`, far-heal). VERIFIED against forge ~1646/4971.
- **Entry 002 — fictional manifest correction**: draft listed scrolls as staged in `game-workspace/incoming/` — incoming/ holds only TARS-Install-Guide.pdf + probe-book.pdf. Canon statuses corrected [VERIFIED]→[SOURCED]; scrolls remain hunt targets.
- **Entry 003 — substrate correction**: feelcheck substrate RenderDoc → our puppeteer+hooks+framecheck pipeline (browser stack). Mode-machine claim spot-checked TRUE: field-onion-layer CAM_MODES + `_onCamOverride` ceremony exists.
- **Entry 004 — vow 5 marked OPEN**: no predictive occlusion raycast in our chase/warp paths today. Honest gap, first consumer named.
- **Entry 005 — first Wing-School pass over `/field/` flight**: audit found Vows 1–4 already held (alt-scaled mass, proportional ease-in, same-tick response, thrust-breaks-follow ceremony); **warp honesty was missing** — shipped FOV dilation on boost (≤+12° of the 15° cap, eased home ~0.3s, never in VR) in `field/index.html flight()`. Proven by `tools/wing-check.mjs` (6/6: dilation peaks +9.3°, recovery ≤1.5° residue, fly ceremony intact). Vow 5 wish planted (`wish-1784832025262` — glide-through-planet occlusion).
- **Entry 006 — onion cockpit mode machine**: the audit caught a REAL bug, not a feel issue — `CAM_MODES[2]='TOP-DOWN'` ran the *chase-marker* branch while CHASE(3) and CINEMATIC(4) both fell through to plain orbit: **the buttons lied**. Rewired `applyCamera`: TOP-DOWN pins pitch 1.35, CHASE follows the marker, CINEMATIC gets its own faster spin + slow pitch breath. Proven by `tools/onioncam-check.mjs` (6/6: pitch=1.35 exact, chase moved 317u, cinematic spin 2.4× orbit, FREE releases the override — Vow 4 ceremony intact).
- **Entry 007 — Vow 5 brought home + the lens catches its first defect**: planted occlusion wish fulfilled — glide/follow paths now steer AROUND the planet (tangential limb-slide + hard floor: never below the surface) instead of raying through it. feelcheck's first Vow-5 run FAILED for real: a diametric glide degenerated (closest-approach = origin → no bend) and pinned the camera on the floor — caught by the radius track (102→102→102). Fixed with tangential sliding (strip radial-inward, keep tangential + slight lift); rerun: **5/5 VOWS HELD** (min radius 118.9 ≥ R, arrived). `wish-1784832025262` fulfilled.
- **Entry 008 — feelcheck v1.2: the EDITOR camera graded (forge, 4/4 HELD)**: mass (damped 0.06 in band), arrival (post-release drift 0.0e+0u/2s), doubt (**answers on update tick #1**), sovereignty, V5 N/A (editor orbit is target-centric — no fly-through paths). The hunt for Vow 3 surfaced a real verb-map fact the docs now record: **forge mouseButtons LEFT=null** — left-drag is SELECTION, rotate lives on MIDDLE, pan on RIGHT (the editor's left belongs to selection; consistency is same-meaning, not same-button). Metric lesson folded into proofcraft: measure input→application per update tick, never wall-clock, under throttled rAF.

## IX. AGENT INSTRUCTIONS
1. Every camera question is a vow question — name the vow before the fix. 2. Identify the mode; a "fourth mode" is a blend. 3. Walk the pipeline; a skipped stage is a explained absence. 4. Never fabricate certainty about the GAP sections. 5. Propose the feelcheck measurement with every claim. 6. Nausea is not a metric — it is a dreamer waking. Frame accordingly.

*v0.9-VERIFIED · next: Swink + Haigh-Hutchinson home → v1.0 · tools/feelcheck.mjs → v1.1*
