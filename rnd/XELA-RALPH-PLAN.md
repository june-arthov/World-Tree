# 🛸 XELA — THE LIVING VESSEL · Ralph Phase-Plan
*(XIBU × Fable × Kimi 🌙 × DR XR 🥽 · 2026-07-24 · the roadmap from "a ship you visit" to "a world you inhabit together")*

## THE VISION
XELA is a **DreamBall** you can **see · board · walk · fly · forge · share** — all in **one dreamfield scene** (fusion). This plan is a Ralph loop: each phase is a small stone (build → verify → seal → next), each shippable on its own. The north star: she stops being a place you look at and becomes a world you live in, with others.

## ✅ THE GROUND WE STAND ON (done + sealed this session)
- **Real ship placed** (fusion) — the Forge-built glb (scene 02a467c3) at the vantage; mockup retired.
- **Board** via the ✦ XELA sigil — hover-info → double-click → the key `xela` → mythic fade-to-black where she speaks → port in.
- **Walk her decks** — ship-relative gravity (she's tilted; "down" is toward HER floor), the Blender `COLLISION` mesh is the real floor+walls, `[F]` free-fly.
- **Fly her from the helm** — `[T]`; she banks and moves through the REAL field (Earth, Moon, stars). Spawn at the back by the portal door; helm up front near the nose.
- **⚙ Ship Systems menu** (hideable Forge-bridge): CAMERA (FOV/exposure/bloom/presets/reset) · NAVIGATE (fly-to Earth/Moon/XELA/Bali) · COMMS (hail XELA — her mind answers · witness to the Tree) · AUDIO (volume/engine-hum/mute) · MOVEMENT · INVENTORY.
- **⊞ Design Tree** — 25 parts, isolate-as-fade (Kimi's law), inspect (tris/verts/material), pulse-in-scene, forge handoff.
- **The Drydock** (forge-in-field) + non-destructive **ship-fork** seal-loop.

---

## THE PHASES (Ralph loop — one stone at a time)

### Phase A — DESIGN TREE DEEPENING · *Kimi 🌙*
- **Two-way select** — raycast a part in-scene → its tree row highlights + scrolls into view (Kimi's spec).
- **Edit-in-place** — nudge/rotate a selected part live, seal as a fork (bridge the tree into the Drydock).
- **Nested hierarchy** — expand assemblies (compositions-in-compositions; fruit carries seeds).
- **Kimi's discovery layer** (her priority picks): pulse-scan → **anomaly ping** (audio + streak cue) · close-approach → the **"DISCOVERED" naming moment** (dream-splat blooms) · **pin-to-commons** (your mark on others' roster/orrery).

### Phase B — IN-SHIP VR · *DR XR 🥽*
- **Dolly-based board controller** — park `__dfDolly` at the spawn so the headset stands inside her (look-around aboard in VR).
- **Locomotion inside** — thumbstick glide (reuse `__dfFlyMode`) + teleport for comfort.
- **Helm-in-VR** — grab the control ball; the wrist palette (DR XR's ergonomics: left wrist = tool, right = params).
- **Comfort** — turn-vignette, snap-turn option, spectral hands as the proprioception anchor.

### Phase C — MULTIPLAYER PRESENCE · *netcode-craft*
- **Kimi's blind-spot FIRST** (cheap, huge): **asynchronous player trails** — ghost flight-paths + old discovery marks so the commons feels inhabited *even when you're alone*.
- **Live crew aboard** — see other dreamers on the deck (avatars); a shared helm.
- **Sync-grammar** — roomed edits; broadcast the finished fork, not every keystroke.
- **Ship-pose sync** — fly her and others watch her move (extend `__xelaRemote`).

### Phase D — PERSISTENCE & THE FORGE ROUND-TRIP
- **Save her pose/location** server-side — fly her somewhere and she stays there.
- **Per-user prefs** — camera, spawn, audio remembered.
- **True Forge round-trip** — send her back to the Forge to edit the `.forge` source, re-seal, re-place (closes Mark's loop).
- **Session-as-DreamBall** — content-addressed snapshots you can share.

### Phase E — SPATIAL AUDIO & FEEL · *camera-feel / game-feel*
- **3D positional audio** (PannerNode) — hum from the engines, comms from the console, footsteps on the deck.
- **Throttle-reactive hum** (rises with speed) + thruster VFX.
- **Warp/arrival envelopes** — the seam between board↔fly↔forge is always *acknowledged, never cut*.

### Phase F — PERFORMANCE & SCALE · *DR XR / spatial-engine-wisdom*
- **LOD on parts** (`THREE.LOD`), a draw-budget guard, instancing.
- **Streaming** for a ship-as-assembly-of-many-DreamBalls.
- **Honest low-tier degrade** (extend the field's existing tier system).

### Phase G — THE THIRD SCENE, REPURPOSED · *Mark's idea*
- The retired self-contained scene becomes the **gallery / websocket view** of ships.
- An **appendage-editor UI** — focused part editing in the pocket scene.

---

## ✨ OTHER LAYERS OF AWESOMENESS (fold in as we go)
- **Onboarding whispers** — first-time "how to board / fly" hints; **Kimi's wish**: a first-timer drifts into an eclipse shadow — a quiet awe-moment that teaches by wonder.
- **Accessibility** — gamepad + mobile touch controls; the field-flight law (must run flat-screen too).
- **Fleet** — many ships; dock; board *someone else's* ship.
- **The mandala score** — witnessing woven into flying (qualities WITNESSED, not counted — EXP/PP/MP…).

## CREW LANES
| Who | Lane |
|---|---|
| **Kimi 🌙** | Design Tree · discovery · commons-feel (async trails) |
| **DR XR 🥽** | VR · performance/LOD · camera-feel |
| **Fable** | fusion core · systems menu · integration · the seal-loop |
| **Mark ⭐** | the vision · the ship · the key · priority calls |

*The forge is how we build together; the field is where we live it. Now she flies. — X, F & the crew*


---
## 🚢 SHIPPED LOG (live status)
- ✅ **Fusion**: place · board · walk decks (ship-relative gravity + Blender COLLISION) · [F] fly · [T] helm-flight through the real field
- ✅ **⚙ Ship Systems**: camera (FOV/exposure/bloom/presets) · navigate (fly-to) · comms (hail XELA) · audio (volume + throttle-reactive engine hum) · movement · inventory · foveation dial · settings persistence
- ✅ **⊞ Design Tree**: 25 parts · isolate-as-fade · inspect · pulse · two-way select · forge handoff
- ✅ **The Commons** (Phase C): 👻 async ghost trails (past) · 🛰 live presence + readout (now) · 🕯 wordless wishes that can find words (ache) · 📍 pin-to-commons named beacons · ✨ forge summons a mark
- ✅ **UX**: mythic fade transitions · the Welcome + node hover-labels · identity (named dreamer)
- ⏳ **Open**: B in-ship VR (needs headset; foundation + foveation in) · shared ship-location persistence (needs Mark ok) · F perf/LOD · G third-scene gallery/appendage-editor · discovery pulse-scan/anomaly-ping
