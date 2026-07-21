# DEV-LAYER BRIDGE — forge UX → the Dreamfield (multiplayer navigation in space)
*(Fable × master · 2026-07-21 · "take the UX from the forge and build into the dr — multiplayer
navigation, ear audio + visual, hardware auto-detect, VR spectral hands, navigating the vastness
together.")*

## The core realization
Almost everything is already built as **THREE-injected, mountable libs** — the same substrate the
forge and main app run on. Bridging = mount + adapt for cosmic scale, not reinvent. (We already proved
the pattern both ways: `celestial-sky.js` carried the dreamfield's sky INTO the forge.)

## The reusable layers (inventory)
| Layer | Libs | Status |
|---|---|---|
| Presence/MP | `forge-presence.js` (head billboards + spectral hands + laser-rays + snapshot interp), `net.js`, `mp-protocol.mjs`, `avatar.js` | forge + main app |
| VR spectral hands | `spectralhands.js`, `handbeam.js`, `handinput.js`, `hand-thrust.js`, `handphysics.js`, `xrmode.js`, `vr-fx.js` | forge, VR |
| Navigation/camera | `viewcam.js`, `gyro-look.js`, `handkit.js` | forge |
| Ear/spatial audio | `earsuite.js`, `ear.js`, `audiobus.js`, `audionode.js`, `voice.js` (WebRTC), `voicemask.js` | main app + forge |
| Hardware auto-detect | `gpucheck.js`, `audiocheck.js`, `perfscope.js` (adaptive runtime degrade) | forge |

## Architecture — one presence spine, thin shells
```
   net.js + mp-protocol (wire: player-move, hands, voice-signal)
              │
   forge-presence · earsuite · xrmode+spectralhands   ← shared LAYERS
              │
   [forge]  [dreamfield]  [field]                       ← thin SHELLS mount them
```

## The vastness problem — space navigation primitives (beyond room-scale forge)
1. **Scale-adaptive locomotion** — speed scales with distance to the nearest body (crawl near a
   planet, warp in the void).
2. **Warp-to-waypoint + rally/follow** — tap a gate/ball/place → glide there; "rally" pulls the crew.
3. **Cosmic presence beacons** — a peer 6,000 units away is one pixel → distance-scaled billboard +
   an edge-of-screen chevron pointing to off-screen crew.
4. **Ship-anchored vs free-flock** — ride XELA together (one pose broadcast) OR fly your own pod.
   DECISION (Fable, master said continue): **ship-as-hub, disembark to free-fly** — phased.

## Ear audio in the void
No air = no sound (realism), but for social presence: **spatialized WebRTC voice** (ear.js PannerNodes
at each peer's position, cosmic-distance attenuation) + a **comms mode** (radio; distance-independent
for the crew) + ambient **sonification** (gate resonance, soul-cloud hum on approach).

## Hardware auto-detect → one capabilities object
`gpucheck` (star/splat budget, bloom), `audiocheck` (spatial path), `navigator.xr` (VR shell),
`deviceMemory`/cores (texture tier). Detect once; every layer reads it. `perfscope` degrades at runtime.

## Phased plan
- **P1 · Live presence** (SHIPPED-first) — mount `forge-presence` + `avatar.js` in `/field/` over a
  guest room ws: see each other as head billboards (+ spectral hands in VR), a voyager roster.
  Desktop 2-client verifiable.
- **P2 · Cosmic beacons** — distance-scaled peer billboards + off-screen chevrons + a rally action.
- **P3 · Spatial voice** — mount ear.js/voice with positional panning + comms mode.
- **P4 · Free-flight locomotion** — scale-adaptive thrust + warp-to-waypoint; XELA as the hub.
- **P5 · VR shell** — mount xrmode + spectralhands (headset-verify).
- **P6 · Hardware capabilities** — unify gpucheck/audiocheck/xr into one detected profile all layers read.
