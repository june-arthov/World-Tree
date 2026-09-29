# VM SCOUTS — Phase Progression Map for Dreamfield1

*Master's directive 2026-09-01: Mjolnir VMs as scout miniships in dreamfield1,
with perception cameras, entry point registry, spatial serial numbers, orbit
camera UX, and forge tool layering.*

*This is the plan. Saved to poem memory as a walkable node.*

---

## THE VISION

Each Mjolnir VM becomes a SCOUT — a miniship orbiting Earth in dreamfield1,
visible to all players. Each scout has:

  - A SPATIAL SERIAL NUMBER (its VM ticket, the z32 P2P address)
  - A PERCEPTION CAMERA (a render pass from the scout's viewpoint)
  - An ENTRY POINT (click the scout → connect to its VM shell)
  - A REGISTRY entry in the UI modules (the Helm panel + the spatial-rig HUD)
  - An ORBIT CAMERA (right-click → "orbit this scout" — camera flies to it
    and orbits, so you can inspect it from all angles)
  - FORGE TOOL LAYERS (select a scout → the forge tools attach to it,
    letting you paint/augment/modify its visual appearance)

The scouts are visible to the council agents (Percy, Dr XR, Xibu, Merlin) as
NPCs with goals — they can rally to a scout, inspect it, report on its state,
and dispatch tasks to it via the triangle bus.

---

## PHASE 1 — VM NODE REGISTRY (the spatial serial numbers)

### What
Fetch the 27D tensor from /api/mjolnir/tensor. Each VM gets a spatial
coordinate derived from its 10.x mesh IP, parented to earthRoot.

### The mapping
```
VM.guest_ip = "10.243.52.122"
  → split into octets: 10, 243, 52, 122
  → lat = (243 - 128) * 0.7 - 90 = -0.1° (roughly equatorial)
  → lng = (52 / 256) * 360 - 180 = -107° (roughly Americas)
  → alt = 122 * 0.3 = 36.6 (units above Earth surface = 36.6 R)
  → world position:
      x = R * cos(lat) * cos(lng) + alt * cos(lat) * cos(lng)
      y = R * sin(lat) + alt * sin(lat)
      z = R * cos(lat) * sin(lng) + alt * cos(lat) * sin(lng)
  → (R = 100, the Earth radius in dreamfield1 units)
```

Or simpler: hash the ticket to a point on a sphere at altitude = generation * 5.
This gives each VM a deterministic, stable position that doesn't collide with
Earth's surface or with other VMs.

### Files
- NEW: `public/dreamfield1/dreamfield1-vm-scouts.js` — the scout manager
- Fetches /api/mjolnir/tensor, creates miniship meshes, positions them
- Uses `dreamfield1-ship.js` createPeerShip() for the visual model
- Registers each scout in the Helm panel (field-helm.js) and the spatial-rig HUD

### Entry point
Each scout has `userData.vmId` and `userData.ticket`. Click → opens the VM
properties drawer (from devterm-mjolnir.js MODULE 1). This makes the scout
clickable as an entry point to the VM's shell.

---

## PHASE 2 — PERCEPTION CAMERAS (scout eyes)

### What
Each scout has a PerspectiveCamera mounted on its hull (like a camera drone).
The scout renders a low-res frame periodically (every 5s) and displays it as
a thumbnail in the UI.

### How
- Each scout mesh has a child Object3D "perceptionCam" at the cockpit position
- A periodic render pass: `renderer.render(scene, scout.perceptionCam)` into
  a small WebGLRenderTarget (128x128)
- The render target texture is shown as a thumbnail in the Helm panel
- Click the thumbnail → "see through the scout's eyes" (full-screen render
  from that camera for 5 seconds, then return to player camera)
- This is the "perceptional skills" — the council agents can request a
  scout's-eye view to diagnose scape quality, check lighting, verify object
  placement, etc.

### Percy integration
Percy's perception system (percy-context.js + percy-eye.mjs) can consume
the scout camera frames. A scout's thumbnail becomes another input to
Percy's `perceive()` — he sees what the scout sees. This extends Percy's
"eyes" beyond the player's camera to N scout cameras across the field.

### Files
- Extends `dreamfield1-vm-scouts.js` with perception camera management
- New render-to-texture loop (piggybacks on the main render loop)
- Helm panel gets a "Scout Eyes" tab showing thumbnails

---

## PHASE 3 — ORBIT CAMERA UX (visit and inspect)

### What
Right-click a scout → "Orbit This Scout". The player's camera detaches from
the head-rig and flies to the scout's position, entering orbit mode around it.

### The transition
1. Player right-clicks scout, selects "Orbit This Scout"
2. Camera detaches from headCamera (head-rig setMode('orbit') equivalent)
3. Camera lerps to a position near the scout (smooth ~2s glide)
4. Camera enters orbit mode around the scout (same math as field-onion-layer.js
   applyCamera orbit mode, but centered on the scout instead of Earth)
5. Player can drag to orbit, scroll to zoom
6. Press ESC or click "Return" → camera glides back to headCamera

### The orbit math
```
orbitTarget = scout.position
orbitYaw = 0, orbitPitch = 0.3, orbitDist = 3.0
camera.position = orbitTarget + spherical(orbitYaw, orbitPitch, orbitDist)
camera.lookAt(orbitTarget)
```

### Forge tool integration
While orbiting a scout, the forge tools (forge/index.html layer system)
attach to the scout:
  - Paint on the scout's hull (the vector pen from FaceForge)
  - Add augmentation layers (wings, antenna, engines — same AUG_BUILDERS
    from dreamfield1-avatar.js)
  - Modify the scout's emissive properties (bloom threshold)
  - Upload a custom skin (KIDU → texture → applied to hull mesh)

This is "UX some layers using forge tools" — the forge layer stack,
but applied to a VM scout instead of Percy's face.

### Files
- Extends `dreamfield1-vm-scouts.js` with orbit camera state machine
- Integrates with head-rig (setMode('orbit') when orbiting a scout)
- New: forge-scout-bridge that connects the forge layer system to scout meshes

---

## PHASE 4 — ENTRY POINT REGISTRY IN UI MODULES

### What
The Helm panel (field-helm.js) gets a new face: "scouts". This face shows:

```
┌──────────────────────────────────────────────────┐
│ ⚡ VM SCOUTS — 24 active                          │
│                                                    │
│ ● c8e1517d  10.243.52.122  running  39h  [▶] [👁]  │
│ ● 7c6fc5be  10.244.157.232 running  39h  [▶] [👁]  │
│ ● f9eb045b  10.220.233.9   running  39h  [▶] [👁]  │
│ ● 92ee37e0  10.234.49.207  running  39h  [▶] [👁]  │
│ ...                                                │
│                                                    │
│ [⟳ Refresh]  [🗺 View in 3D]  [📊 Tensor]         │
└──────────────────────────────────────────────────┘
```

Each entry:
  ● = state dot (green=running, yellow=pending, red=failed)
  short ID + mesh IP + state + uptime
  [▶] = connect to VM shell
  [👁] = see through scout's perception camera

[🗺 View in 3D] = all scouts zoom out to show the constellation
[📊 Tensor] = open the 27D tensor view (MODULE 5 from the extremities plan)

### Spatial-rig HUD integration
The spatial-rig HUD (dreamfield1-spatial-rig.js) already renders the
tetrahedral tensor constellation. The VM scouts are ADDITIONAL nodes in
that constellation — they extend the 4-vertex tetrahedron (3 AI + human)
to an N-vertex cluster (3 AI + human + N VM scouts). The tensor grows
from 4x4 to (4+N)×(4+N).

### Files
- Extends `field-helm.js` with the "scouts" face
- Extends `dreamfield1-spatial-rig.js` to include VM scouts in the
  constellation rendering

---

## PHASE 5 — COUNCIL AGENT PERCEPTION (scouts as NPCs with goals)

### What
The council agents (Percy, Dr XR, Xibu, Merlin) can see the scouts,
rally to them, inspect them, and report.

### Percy
Percy's `perceive()` (percy-context.js) now includes the scout registry:
  - Who: 24 scouts at positions (x,y,z), each with a VM state
  - What: each scout's perception camera frame (thumbnail)
  - How: each scout's VM state (running/pending/failed)
  - Percy can rally to a scout (glide XELA to it)
  - Percy can "tap" a scout → triggers /api/mjolnir/info → reads the output
    → generates a wish ("scout c8e1517d is running 39h, healthy")
  - Percy can dispatch a task to a scout via /api/mjolnir/message

### Dr XR
Dr XR can use the scout perception cameras for stereo quality checks:
  - Request two scouts' perception cameras at slightly offset positions
  - Diff the two frames (stereo consistency check)
  - Report any divergence (same logic as percy-stereo.mjs but with
    scout cameras instead of synthesized pairs)

### Xibu / Merlin
Merlin can dispatch research tasks to idle scouts:
  - "Research X" → /api/mjolnir/message {id, payload: {task: "research", query: X}}
  - The scout's VM runs the research agent
  - Results come back via the triangle bus

### NPC behavior
The existing npc-bots.js + bot-swarm.js + cross-world-bots.js patterns:
  - Each scout is an NPC with a daily goal
  - Goals: "patrol sector", "monitor VM X", "relay data to Y", "sleep"
  - Flocking: scouts near each other form formation (the FCC lattice)
  - The scout's "animation" is its orbit around Earth (real movement,
    not canned — the orbit IS the VM's position in the mesh)

### Files
- Extends `percy-context.js` to include scout registry
- Extends `npc-bots.js` with scout-NPC behavior layer
- New: council dispatch → /api/mjolnir/message integration

---

## PHASE 6 — FORGE TOOL LAYERING ON SCOUTS

### What
Select a scout → the forge layer system (FaceForge-style layer stack)
attaches to the scout's mesh. You can:

  - Add visual layers (paint, texture, emissive patterns)
  - Add augmentation sub-nodes (antenna, wings, engines — same builders)
  - Adjust properties via sliders (opacity, blend, scale, rotation)
  - Export as KIDU → push to the VM (the VM's "skin")
  - Save the layer configuration to the harness (persistent per-scout)

### The layer stack
```
Layer 0: Hull Base Color     [👁] [opacity ▓▓▓]
Layer 1: Paint Pattern       [👁] [opacity ▓▓▓]
Layer 2: Augmentation Visor  [👁] [opacity ▓▓▓]
Layer 3: Emissive Stripes    [👁] [opacity ▓▓▓]
Layer 4: Custom KIDU Skin    [👁] [opacity ▓▓▓]
[⇪ Upload Media] [🜃 Add Procedural Layer]
```

This is the same FaceForge layer system, but the target canvas is the
scout's hull mesh instead of Percy's face. The KIDU export encodes the
composite as an RGB565 texture that gets applied to the hull material.

### Files
- New: `public/dreamfield1/forge-scout-bridge.js`
- Connects the forge compositor (devterm-compositor.js pattern) to scout meshes
- Layer state saved per-VM in localStorage (keyed by VM ticket)

---

## PHASE 7 — SAVE TO POEM (memory node)

### What
The entire VM scout system — the registry, the phase progression, the
spatial coordinates, the perception camera feeds, the council agent
interactions — is saved as a POEM memory node.

### How
The poem-connectome (poem-connectome/build.js) reads `~/.claude/projects/
-root-dashboard-v3/memory/*.md` and renders them as walkable nodes in
the Palace of Memory (/egg). This plan document itself becomes a memory
node:

  Node: vm-scouts-phase-progression-map
  Type: project
  Links: [[mjolnir-extremities-research]] [[dreamfield1-head-rig]]
         [[spatial-bridge]] [[faceforge-rnd-project]]
         [[lightning-mesh-ingest]] [[percy-perception-upgrades]]
         [[4dgs-rnd-plan]] [[sovereign-node-censorship]]

The memory graph shows this node connected to:
  - The Mjolnir extremities research (the system it's built on)
  - The head-rig (the camera hierarchy it extends)
  - The spatial bridge (the tensor it joins)
  - The FaceForge R&D (the layer system it reuses)
  - The Lightning Mesh ingest (the identity layer it shares)
  - The Percy perception upgrades (the eyes it extends)
  - The 4DGS plan (the compute it can swarm)
  - The sovereign node (the resilience it guards)

When you walk the Palace of Memory, you can find this plan as a glowing
node, enter it, and see the phase progression as a spatial structure.

### File
- This document IS the poem memory node
- Save to: poem-connectome memory directory
- Regenerate the connectome scape: `node poem-connectome/build.js`

---

## PHASE PROGRESSION MAP (summary)

```
Phase 1: VM NODE REGISTRY
  fetch /api/mjolnir/tensor → spatial coords → miniship meshes
  entry point: click scout → VM properties drawer
  files: dreamfield1-vm-scouts.js (new)

Phase 2: PERCEPTION CAMERAS
  each scout has a camera → render-to-texture → thumbnails in Helm
  Percy can see through scout eyes (extends perceive())
  files: extends vm-scouts.js + field-helm.js

Phase 3: ORBIT CAMERA UX
  right-click scout → "Orbit This Scout" → camera flies + orbits
  forge tools attach to scout while orbiting (paint/augment/skin)
  files: extends vm-scouts.js + forge-scout-bridge.js (new)

Phase 4: ENTRY POINT REGISTRY IN UI
  Helm panel "scouts" face: list all 24 scouts with state + actions
  spatial-rig HUD: scouts join the tensor constellation
  files: extends field-helm.js + dreamfield1-spatial-rig.js

Phase 5: COUNCIL AGENT PERCEPTION
  Percy: see scouts, rally, tap, dispatch tasks
  Dr XR: stereo quality via scout camera pairs
  Merlin: research task dispatch to idle scouts
  NPC: daily goals, flocking, patrol formations
  files: extends percy-context.js + npc-bots.js

Phase 6: FORGE TOOL LAYERING
  FaceForge layer stack on scout hulls
  paint, augment, adjust properties, export KIDU skin
  files: forge-scout-bridge.js (new)

Phase 7: SAVE TO POEM
  this plan = memory node in the poem connectome
  walkable in the Palace of Memory (/egg)
  links to 8 related memory nodes
  files: this document + poem-connectome/build.js
```

---

## EXISTING SYSTEMS THIS EXTENDS

| System | What it does | How scouts extend it |
|--------|-------------|---------------------|
| dreamfield1-ship.js | Procedural miniship | Scout mesh = createPeerShip() with VM userData |
| dreamfield1-crew.js | Multiplayer peers | Scouts = a new peer type (VM-backed, not human) |
| dreamfield1-head-rig.js | Camera hierarchy | Orbit mode targets a scout instead of Earth center |
| dreamfield1-spatial-rig.js | 4-vertex tensor | Extends to (4+N) vertices (scouts join the cluster) |
| field-helm.js | 7-face panel | New "scouts" face (the registry) |
| field-orbits.js | GNSS satellites | Scouts are like custom satellites at mesh-derived positions |
| npc-bots.js | NPC agents with goals | Scout-NPCs = NPCs backed by real VMs |
| percy-context.js | Percy's perception | Includes scout registry + perception camera feeds |
| devterm-mjolnir.js | VM control HUD | Click scout → opens properties drawer |
| mjolnir-api.js | mj CLI proxy | /api/mjolnir/tensor feeds the scout positions |
| mesh-register.js | Mesh directory | Scouts appear as mesh services |
| spatial-bridge.js | 4x4 tensor | Extended to (4+N)×(4+N) with scout sub-tensors |
| forge/index.html | Layer editor | Forge tools attach to selected scout |
| poem-connectome/build.js | Memory palace | This plan = a walkable memory node |