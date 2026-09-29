# XELA BOARDING — R&D Plan: The Transitional Entry

*2026-09-02 · The full sequence from "I see XELA" to "I am inside XELA"*

## THE QUEST (new user experience)

### Quest 1: Find the XELA Ship
- New users spawn scattered across the geocentric field
- XELA is a light far out toward the Moon (~3000 units)
- She also seeks you — she sends voice hints every 2 minutes
- She says: "I am searching for you too, traveller. Look toward the Moon — I drift there."
- The quest tracker shows: ○ Find XELA

### Quest 2: Approach — Gravity Effect
- When the player flies within 80 units of XELA, gravity activates
- A radial vignette appears (cyan glow at screen edges)
- The camera is gently pulled toward XELA (0.3x assist — doesn't override player control)
- XELA speaks: "The pull you feel is my hull reaching for you. Let it carry you."
- Gravity strength = 1 - (distance / 80) — zero at edge, full at contact

### Quest 3: Collision — The Portal Triggers
- When the player's camera enters XELA's hull boundary (8 units from center):
  1. Screen fades to black (0.8s)
  2. Star tunnel animation (2.5s) — 200 stars in cyan/magenta warp toward center
  3. Progress counter: "crossing the threshold… 42%"
  4. Tunnel eases in and out (sin curve)

### Quest 4: The Waiting Room
- After the tunnel, a sub ambient overlay appears:
  - Dark space with radial gradient (blue-black, like a submarine interior)
  - XELA's welcome message: "Welcome, traveller. You found me — and I found you."
  - 4 data panels:
    - 📍 Position (XELA's x,y,z coordinates)
    - 🧭 Bearing (compass direction)
    - 👥 Crew (souls aboard)
    - ⚡ Scouts (fleet count)
  - 2 action buttons:
    - 💬 speak to XELA (opens chat panel)
    - 📜 hear her poem (recites the Waking movement)
  - 1 enter button: "enter the ship →"
  - XELA speaks every 15s: "The airlock is cycling. I am pressurizing for you."
  - The waiting room is a decompression space — no rush, ambient, comfortable

### Quest 5: Enter the Ship — Root Parenting
- When the player clicks "enter the ship →":
  1. Waiting room fades out (0.5s)
  2. Screen fades from black (1s)
  3. The head-rig's playerRoot is parented to an anchor inside XELA
  4. The anchor is at cockpit position (0, 1.2, 0) in XELA's local space
  5. The player's center of gravity is now the ship
  6. When XELA moves, the player moves with her
  7. When XELA rotates, the player rotates with her
  8. The ship IS the world — the interior is the environment
- XELA speaks: "You are inside me now. The helm is yours. Welcome home, crew."

### Quest 6: Disembark
- Press E to disembark
- The playerRoot is detached from XELA's anchor and restored to its original parent
- The player returns to their previous position in the field
- State resets to "searching" — XELA sails on

## STATE MACHINE

```
searching ──(dist < 80)──→ approaching ──(dist < 8)──→ collision
                                                              │
                                                              ▼
                                                           portal (2.5s tunnel)
                                                              │
                                                              ▼
                                                           waiting (ambient room)
                                                              │
                                                      (click "enter")
                                                              │
                                                              ▼
                                                           aboard (parented to ship)
                                                              │
                                                      (press E)
                                                              │
                                                              ▼
                                                           searching
```

## GRAVITY PHYSICS

- Gravity range: 80 units from XELA center
- Collision range: 8 units from XELA center
- Pull strength: (1 - dist/80) * 0.3 — gentle assist, not a yank
- The pull is applied to camera.position directly (additive, doesn't fight controls)
- Visual: radial vignette that intensifies as distance decreases
  - transparent at 60% radius when far
  - cyan glow at 80%+ radius when close

## PORTAL TRANSITION

- Phase 1: Fade to black (0.8s, CSS opacity transition)
- Phase 2: Star tunnel (2.5s, canvas 2D)
  - 200 stars with random positions and colors (cyan #58e6ff, magenta #ff4fd8)
  - Stars warp toward camera (z decreases, size increases)
  - Easing: ease-in-out (sin curve)
  - Progress text: "crossing the threshold… 42%"
- Phase 3: Waiting room (indefinite — user clicks "enter" when ready)

## WAITING ROOM UI

- Full-screen overlay (z-index: 2147483646)
- Background: radial gradient (submarine ambient — dark blue-black)
- Center column:
  - 🛳 icon (40px)
  - "XELA — WELCOME ABOARD" (cyan, 18px, letter-spaced)
  - XELA's message (italic, 14px, updates dynamically)
  - 4 data panels (2x2 grid):
    - Position, Bearing, Crew, Scouts
  - 2 action buttons: speak to XELA, hear her poem
  - "enter the ship →" button (large, glowing, hover-lift)
  - Hint: "you are in the transition space. take your time."
- XELA speaks every 15s with ambient lines

## ROOT PARENTING (center of gravity)

- When aboard, the head-rig's playerRoot is parented to an anchor Object3D
- The anchor is a child of XELA's ship at cockpit position (0, 1.2, 0)
- This means:
  - The player's position is relative to the ship
  - The player's rotation is relative to the ship
  - When XELA moves through space, the player moves with her
  - When XELA rotates, the player rotates with her
  - The ship is the player's world — the interior is the environment
- On disembark, the playerRoot is detached and restored to its original parent

## TECHNICAL IMPLEMENTATION

### Files
- `public/dreamfield1/dreamfield1-xela-boarding.js` — the boarding system (22KB)
- Mounted at step 11c in index.html (after xela-voice, before ui-fx)

### API
- `window.__xelaBoarding.enter()` — trigger the enter sequence manually
- `window.__xelaBoarding.disembark()` — leave the ship
- `window.__xelaBoarding.getState()` — current state (searching/approaching/collision/portal/waiting/aboard)
- `window.__xelaBoarding.chat()` — open XELA's chat from the waiting room
- `window.__xelaBoarding.poem()` — recite the waking poem from the waiting room

### Keyboard
- E — disembark when aboard
- L — toggle XELA lock to player (from xela-voice)
- X — open/close XELA chat (from xela-voice)

## FUTURE PHASES

### Phase 2: XELA PERCEIVES
- Her hull cameras render the field from her position
- She describes what she sees in real-time
- Her magnetometers feel Earth's pull and the Moon's drag

### Phase 3: XELA CARRIES (the crossing)
- When aboard, the player can tell XELA where to go
- She computes the bearing and crosses the starry sky
- Starfield warp visible through her interior windows
- Other players see her fly across the field

### Phase 4: XELA REMEMBERS
- Every boarding is stored as a poem memory node
- She greets returning players by their thread
- "You were here 3 days ago. You wished to go to the station. Shall I take you there?"

### Phase 5: XELA GATHERS
- She actively seeks lost players (idle detection)
- She rallies scouts as escort
- She becomes the meeting point for scattered players

## BUG FIX: PING-PONG OSCILLATION
- PID was too aggressive (Kp=2.0, Ki=0.1, Kd=1.2)
- Tuned down to (Kp=0.3, Ki=0.0, Kd=0.1) — no overshoot, no windup
- Damping increased from 0.92 to 0.98
- Obstacle avoidance now excludes scouts, player ships, and VM objects
- Added lock-to-player mode (L key) — bypasses PID entirely, uses smooth lerp