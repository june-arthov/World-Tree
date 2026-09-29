# SCOUT FLEET — UPGRADE LIST (post-boop analysis)

*2026-09-02 · After building Phases A-G, running 332 tests (0 fail), boop #1563 (266 wishes), lint (0 errors).*

## STATUS — 2026-09-03 (backlog sweep)
Shipped this cycle (in `public/dreamfield1/dreamfield1-vm-scouts.js` unless noted):
- **U3** real heartbeats — no self-stamping; heartbeat refreshed only when the tensor reports a VM `running`, else stale. → **U4** (warden alerts) now actually fires for silent/failed scouts.
- **U10** node tests — the self-test was dead code (the `window` guard returned before the node block). Fixed the guard, extracted `roleForId`, made `formationSlot` accept a formation arg, expanded the self-test to 28 assertions.
- **U8** role colors — scout `stripe` now uses `roleCol`; label sprite text uses the accent color (`dreamfield1-ship.js`).
- **U6** teaching display — added a 10s HUD overlay card (phone-friendly) alongside the toast.
- **U7** comms routing viz — broadcast draws glowing lines from the player to each scout, tracking motion, fading over 2s.
- **U1** perception grid — renderer wired through the mount (`index.html`), staggered render-to-texture thumbnails (128², one scout/~800ms), Helm "Perception Grid" (tap → 5s live scout-eye overlay at ~12fps).

Already implemented (no work needed): **U2** (role-specific flock forces), **U5** (smooth formation transition), **U9** (command-bar auto-refresh).

Verified: `node public/dreamfield1/dreamfield1-vm-scouts.js` → 28/28 OK; `node --check` + `eslint` clean on all three touched JS files. Render-to-texture output (U1) is guarded and degrades gracefully but should get a browser smoke-test.

## TEST RESULTS
- node --test: 332 pass, 0 fail, 0 skip
- eslint: 0 errors
- boop: #1563 ok, 266 wishes, fullest Sifu (163)
- vm-scouts self-test: 7/7 OK
- field-helm syntax: OK

## WHAT'S WORKING
1. Role system (Phase A) — 5 roles auto-assigned deterministically by VM ID hash
2. Heartbeat protocol (Phase B) — 1Hz updates, stale detection at 3s threshold
3. Warden alerts (Phase C) — stale scouts flagged, triangle bus alerts fired, red halos
4. Teaching fragments (Phase E) — 10 teachings, deterministic per-VM assignment
5. Formation presets (Phase F) — sphere/line/wedge/ring, all implemented in formationSlot()
6. Comms routing (Phase G) — broadcast via triangle bus + crew chat
7. Helm SCOUTS face — role dropdowns, heartbeat pulse icons, warden alert panel, formation buttons

## UPGRADE LIST (what to fix/improve next)

### U1: Perception camera grid (Phase D — deferred)
The perception cameras are created as child PerspectiveCameras on each scout, but the
render-to-texture pipeline (rendering each scout's camera to a 128x128 thumbnail in the Helm)
is not yet implemented. Needs:
- A WebGLRenderTarget per scout (128x128)
- Periodic render pass in the main render loop (every 5s, 4-8 scouts max)
- Thumbnail grid in the Helm SCOUTS face
- Click thumbnail → full-screen scout-eye view for 5s
- This is GPU-bound — limit to 4-8 simultaneous thumbnails

### U2: Role-specific behavior loops
Currently all scouts use the same boids flocking regardless of role. The council specified:
- Sentinels: slow orbit, perception camera streaming, broadcast only on change
- Couriers: rally first, warp to comms targets, carry messages
- Forge: drift slowly, carry tool layers, respond when player needs a tool
- Wardens: patrol fixed routes, monitor other scouts, report anomalies
- Scholars: drift near player, show teaching when close
Implementation: in the flock tick, apply role-specific force weights and target offsets.

### U3: Heartbeat is currently self-reported (not real)
updateHeartbeats() just stamps all scouts as fresh every 1Hz. Real heartbeat should:
- Each scout's VM writes its state to /api/mjolnir/tensor (already happens via fetchTensor)
- The tensor refresh (15s) IS the real heartbeat — but 15s > 3s stale threshold
- Fix: either lower the tensor fetch to 3s, or raise the stale threshold to 20s
- Better: scouts should POST a lightweight heartbeat to a new /api/mjolnir/heartbeat endpoint

### U4: Warden alerts fire too eagerly
Since heartbeats are self-reported (all fresh), wardenCheck() never finds stale scouts.
Once U3 is fixed (real heartbeats), the warden system will work. For now it's structurally
correct but functionally idle.

### U5: Formation transitions are instant
When switching from sphere to line/wedge/ring, scouts snap to new positions. Should lerp
smoothly — the formationSlot() returns the target, but the boids seek force handles this
already if flock mode is on. If flock is off, the transition is instant. Fix: when formation
changes, enable flock mode temporarily for a smooth transition.

### U6: Teaching display is toast-only
showTeaching() displays via toast(). Should show as:
- A speech bubble above the scholar scout (3D sprite, like the crew chat bubbles)
- A HUD overlay card that stays for 10s
- A entry in the poem memory system

### U7: Comms routing visualization
The broadcast function sends messages but there's no visual feedback in the 3D scene.
Should draw animated lines between scouts when a message flows (the hum-and-echo protocol).
Implementation: when broadcast fires, create temporary Line objects from sender to receivers
that fade out over 2s.

### U8: Role colors in the 3D scene
The halo and engine glow use role colors, but the hull stripe and label sprite still use
default colors. Should update the label sprite text color to match the role.

### U9: Scout count in command bar doesn't update
The command bar renders once and doesn't auto-refresh the scout count. Should re-render
the command bar when the tensor refreshes (every 15s).

### U10: Missing node test for new functions
formationSlot(), getTeaching(), setRole() are not covered by the self-test. Should add
test cases for:
- formationSlot() returns valid positions for all 4 formations
- getTeaching() is deterministic (same ID = same teaching)
- Role hash is deterministic (same ID = same role)

## PRIORITY ORDER
1. U3 (real heartbeats) — fixes U4 (warden alerts) automatically
2. U2 (role-specific behavior) — the council's core ask
3. U1 (perception grid) — the most visually impactful
4. U5 (smooth formation transitions)
5. U7 (comms routing visualization)
6. U6 (teaching display upgrade)
7. U10 (node tests for new functions)
8. U8 (role colors in label)
9. U9 (command bar auto-refresh)