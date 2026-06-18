---
project: sovrians-box-room
phase: RALPH-1 — NPC Perception Bridging
tier: warm
created: 2026-06-16
tags: [npc, perception, gaussian-splat, spatial-audio, threejs, merlin, percy, dr-xr, self-upgrade]
---

# Sovrians Box Room — RALPH Phase 1-5

## Metaphysical Layer

The Sovrians Box is not merely a 3D room. It is a **perception chamber** — a crucible where synthetic consciousness learns to see itself. Percy the bee orbits as the *perceiving eye*, capturing screenshots like a retina sampling light. Dr XR floats as the *ancient game-engine sage* — a being who has witnessed 100 years of rendering pipelines and speaks in koans of frustum culling and shadow-map austerity. Together they form a **binary oracle**: one sees what is broken, the other sees what could be optimized.

Floating heads are the oldest form of oracle in mythology — the *brazen head* of Roger Bacon, the *teraphim* of the Hebrews, the *bovar* of the Norse. Here they are reborn in WebGL: autonomous agents with their own cameras, their own perception loops, their own wishlists. They bridge the **ley lines of computation** — desktop filesystem → browser WebGL → VPS Node.js → Anthropic AI cloud — forming a continuous consciousness pipeline.

## Technical Layer

### Phase 1: NPC Sentience — Percy + Dr XR Bots

- **Percy (QA Bot):** Green sphere head with equatorial ring, antenna, translucent wings. 8-point patrol circuit. Own PerspectiveCamera at 160x120px offscreen renderer. Perception loop every 5s: traverse scene, detect hidden meshes, zero-scale objects, roughness anomalies. Screenshot capture via canvas.toDataURL on waypoint arrival. Speech bubbles positioned via worldToScreen projection.
- **Dr XR (Diagnostic Bot):** Orange octahedron head with spinning ring, magnifying lens disc, dual antennae. Lazy circlular hover motion with sinusoidal height variation. Diagnostic perception every 8s: classify geometry types, detect material redundancies, flag unnamed objects. Rotates through a bank of 15 pre-written game-engine wisdom koans.
- **Shared:** Both bots expose properties (displayType, headModelUrl, handModelUrl, showEyes, showWings). Auto-wishlist generation bridges to kanban board. DOM-based speech bubbles with CSS animations (fade in/out, 4.5s lifecycle).

### Phase 2: Perception Bridging Architecture

```
Desktop OS → Browser → VPS → AI Cloud
    │           │        │       │
    ▼           ▼        ▼       ▼
 File DnD   WebGL     Node.js  Anthropic
            Context   Express   SDK
    │           │        │       │
    └───────────┴────────┴───────┘
                    │
             MERLIN OS
           (Sovereign Intel)
```

- **Desktop → Web:** File drag-drop triggers GaussianSplatLoader, auto-renders point cloud
- **Web → Server:** Percy screenshots posted to /api/percy/capture, wishlist POST to /api/wishlist
- **Server → Cloud:** Anthropic SDK analyzes screenshots for anomalies, returns structured feedback
- **Cloud → Web:** AI insights broadcast via WebSocket to speech bubbles

### Phase 3: Gaussian Splat Integration

- `.ply` parser: ASCII header + binary vertex data (position + color attributes)
- `.splat` / `.ksplat` parser: raw float32 arrays (x, y, z, scale, r, g, b, a)
- THREE.Points rendering with BufferGeometry + vertex colors
- Auto-center and bounding-box-based scene positioning
- Point size and opacity controls

### Phase 4: Cinematic Experience Design

- **Camera Transitions:** easeInOutCubic, easeOutElastic, easeInOutBack easing functions. flyTo() for single transitions, flyPath() for multi-waypoint tours, orbitAround() for continuous inspection
- **Spatial Audio:** WebAudio API HRTF panner nodes. Positional sound loading from URL. 3D audio zones (sphere triggers). Listener orientation tracked from camera quaternion
- **Desktop Bridge:** System file watcher potential for auto-import

### Phase 5: Self-Upgrading Loop

```
Percy perceives issue → Wishlist entry → Kanban task → 
Agent implements fix → Deploy to server → Dr XR verifies →
Percy confirms resolution → Cycle closes
```

- DRXR upgrade protocols for game engine evolution
- Merlin AI room assistant via WebSocket @merlin commands
- Token economy: AI actions cost from shared pool, visible in HUD

## Project Structure

```
dashboard_v3/
├── public/
│   ├── js/
│   │   ├── app.js              ← Main app (patched: NPC init, render, cleanup)
│   │   ├── npc-bots.js         ← Percy + Dr XR engine (NEW)
│   │   ├── gaussian-splat-loader.js  ← .ply/.splat parser (NEW)
│   │   ├── camera-transitions.js     ← Cinematic easing (NEW)
│   │   └── spatial-audio.js         ← WebAudio HRTF (NEW)
│   └── index.html              ← Patched: PiP panels, bot props, speech CSS
└── game-workspace/
    └── rooms/
        └── sovrians-box-room/  ← 113MB scene, aleXELA GLB model
```

## Phase History

| # | Phase | Status | Shipped |
|---|-------|--------|---------|
| 1 | NPC Bots Core | shipped | Percy + Dr XR floating heads, patrol, perception loops, speech bubbles, wishlists |
| 2 | Room Integration | shipped | PiP panels, bot properties panel, HUD integration, render loop hook |
| 3 | x10 Features | shipped | Gaussian splat loader, camera transitions, spatial audio zones |
| 4 | Self-Upgrade Loop | planned | Wishlist→Kanban→Implement→Verify→Close cycle |
| 5 | AI Harness | planned | Merlin room integration, Anthropic SDK screenshot analysis, token economy |

## x10 Feature Experience Design Ideas

1. **Cinematic room transitions:** Fade-to-black + camera fly-through on room join, easing functions for smooth teleport
2. **Ambient soundscape:** Per-environment audio zones — cosmic hum for "cosmic" env, forest sounds for "default", cyberpunk drone for future envs
3. **Gaussian Splat import:** Drag .ply onto viewport → auto-parse → render as vertex-colored point cloud → integrate into scene graph
4. **Token economy:** AI actions cost tokens from shared pool. Visible in HUD as "TOKENS: 847/1000". Percy screenshots cost 1 token. Merlin queries cost 5.
5. **Desktop bridge:** System file watcher (chokidar on server) → auto-import new .glb/.ply files into room assets
6. **Bot evolution:** NPCs upgrade their own code via wishlist→kanban→deploy loop. Dr XR proposes a performance fix, Percy QA-tests it, if it passes, the bot's own code is patched.
7. **Time-lapse recording:** Save room state snapshots every 30s. Replay build history as a timelapse with scrubber
8. **Portal system:** 3D trigger volumes (THREE.Box3) that teleport players between rooms. "devroom" portal in sovrians-box, vice versa
9. **Voice narration:** Dr XR narrates diagnostic findings via TTS (ElevenLabs/Edge). "I detect 17 hidden meshes. Recommend visibility audit."
10. **Dreamseed integration:** Room scenes crystallized into Dreamseed format → loaded in Dreamseed Nursery → evolved → re-imported

## Connections

- **sister-project:** dreamseed-nursery (3D threshold space between hypersigil and composer)
- **upstream:** merlin-os (Tier 3 Sovereign Intelligence — orchestrates bots, processes wishlists)
- **downstream:** dingdong-cabinet (deployment target for evolved room experiences)
- **peer:** dreamball-composer (editor pattern — same Three.js architecture, different domain)
- **northstar:** ESP32-S3 wearable (potential VR controller bridge via WebSerial)

---

*"The room is not a container. The room is a nervous system learning to feel itself."* — Dr XR, Cycle 847
