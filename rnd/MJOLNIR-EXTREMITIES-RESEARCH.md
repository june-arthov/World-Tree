# MJOLNIR EXTREMITIES — Deep Research: Swarm Compute, Spatial Spawn, Guard Bridges, 4DGS Processing

*2026-09-01 · devterm agent · exploring the full utility surface of Mjolnir VMs
beyond simple hosting — what this system CAN do for the World-Tree.*

---

## 1. MESH SWARM COMPUTE — large swarms for complex tasks

### The idea
24 VMs are running right now. Each has 2 vCPUs and 512-1024 MB RAM. That is
~48 vCPUs and ~24 GB RAM distributed across the mesh — a genuine small cluster.
Mjolnir's Iroh tunnels connect them all by key (NAT-traversing QUIC), so any VM
can reach any other VM without port forwarding. This is a ready-made compute
fabric.

### What we can do with it NOW

**A. Gaussian Splat recomposition (photogrammetry → 4DGS)**
Our rnd/4DGS-RND-PLAN.md documents the full pipeline: input photos/video →
COLMAP SfM → 3DGS training → temporal extension → 4DGS output. This is
GPU-bound but the pre/post stages are CPU-parallelizable across a swarm:

  VM 0-3:  Image ingestion + EXIF extraction + deduplication
  VM 4-7:  COLMAP feature extraction (SIFT) — embarrassingly parallel
  VM 8-11: COLMAP matching + SfM bundle adjustment (reduce phase)
  VM 12:   3DGS training (GPU needed — delegate to master's desktop via BLEEVR)
  VM 13-15: Temporal gaussian extension (4DGS — per-frame splat growth)
  VM 16-19: Compression + KIDU encoding for device delivery
  VM 20-23: Web serving + CDN mirrors

The swarm can split the COLMAP feature extraction across N VMs, each processing
a chunk of images, then merge results. This is exactly how large-scale
photogrammetry pipelines work (RealityCapture, ODM, etc.).

**B. Multi-agent research swarms**
`mj message <ID> {payload}` can wake dormant VMs and hand them tasks. A
research swarm pattern:
  - Spawn 10 VMs, each with a different LLM agent persona
  - Message each one with a research question + context
  - Each VM processes independently, writes results to its disk
  - Collect results via `mj exec` or via the mesh directory
  - The council agents (Percy/DrXR/Alethia/Xibu) can dispatch sub-tasks to VMs
    via the /api/mjolnir/message endpoint we just built

**C. CRDT-gossip consensus across VMs**
Duke's Lightning Mesh uses CRDTs (Hybrid Logical Clock + first-writer-wins) for
conflict-free coordination. We can use the same pattern: each VM runs a service
that gossips state over Iroh. When a VM joins or leaves, the CRDT absorbs the
change deterministically — no leader, no Raft, no stall under partition. This
is the architecture for a self-healing compute swarm that survives node loss.

### What's needed to build it
- A `mj exec`-based task dispatcher (assign work units to VMs by ID)
- A results collector (each VM writes to a shared mesh directory entry)
- Iroh gossip topic for task assignment (or simple HTTP polling via /api/mjolnir)
- The 4DGS pipeline containerized (so `mj deploy` can push it to any VM)

### Scale ceiling
24 VMs × 2 vCPU = 48 parallel workers. For COLMAP feature extraction on 1000
images, that is ~20 images per VM — minutes, not hours. For LLM research, 24
parallel agents is a genuine research squad. The mesh scales by spawning more
VMs (`mj spawn --memory 512`), each joining the Iroh overlay automatically.

---

## 2. SPATIAL SPAWN — VM addresses as dreamfield1 nodes

### The idea
Each Mjolnir VM has a 10.x mesh IP (Iroh-derived from its Ed25519 key). These
IPs are deterministic — the same key always produces the same address. In
dreamfield1, the Earth is at the origin (0,0,0) with radius 100. The 10.x
addresses can map to spatial coordinates in the dreamfield1 world.

### The mapping

```
VM Iroh Node ID (Ed25519 pubkey, 32 bytes)
  → blake3 hash → 10.254.x.y (mesh IP, Duke's scheme)
  → map to dreamfield1 coordinates:
      x = (10.x) scaled to world units
      y = altitude (derived from VM's "generation" — older = higher orbit)
      z = (10.y) scaled to world units
```

Or more elegantly: the VM's ticket (z32 base32 string) IS the spawn address.
The gate system already uses text addresses like "forge://main-hall/seat-7".
A VM ticket like `pcwdqccp6ehu…` becomes `mjolnir://pcwdqccp6ehu…` — a
spawn address in the dreamfield1 space.

### What it looks like in the world

Each VM appears as a node in dreamfield1's 3D space:
  - Position: derived from the 10.x mesh IP (geocentric — parented to Earth)
  - Visual: a miniship (the procedural craft from dreamfield1-ship.js) or a
    glowing tetrahedron (the spatial tensor vertex shape)
  - Label: the VM's short ID + state
  - Behavior: orbits Earth at an altitude proportional to its generation
  - Movement: when the VM reboots, the ship "jumps" (quantum leap animation)
  - Death: when killed, the ship explodes into particles

### Sub-agent bots with goals

Each VM-node becomes an NPC agent with:
  - A goal (research task, patrol route, data relay, computation job)
  - A miniship "suit" (the visual avatar — same model as Somnio8's helmet)
  - AI brain (the council persona system — /api/brain with persona mapping)
  - Movement (orbits Earth, can be directed to rally to a position, can dock
    at the XELA ship, can warp to another VM's position)
  - Communication (the triangle bus — /api/triangle/say + poll)

The existing npc-bots.js + cross-world-bots.js + bot-swarm.js already implement
NPC agents with daily goals, flocking, and wishlist generation. The new layer:
each NPC is backed by a REAL Mjolnir VM that does actual computation. The NPC
in the world IS the VM — when you click it, you connect to the VM's shell.

### Geocentric parenting

All VM-nodes are children of `earthRoot` (the geocentric zero point in
dreamfield1). This means:
  - They orbit with Earth when the camera disengages (solarRoot transition)
  - They inherit Earth's rotation
  - Their positions are stable in the Earth frame
  - The 10.x mesh IP maps to a lat/lng on Earth's surface (or an altitude
    above it — orbital VMs for higher-generation nodes)

### Build path
1. Extend /api/mjolnir/tensor to output dreamfield1 coordinates per VM
2. Add a "VM nodes" layer to dreamfield1-spatial-rig.js that renders each VM
   as a miniship at its derived position
3. Click a miniship → opens the VM properties drawer (MODULE 1)
4. The head-rig's spawnAt() can target a VM's position — "warp to VM"
5. The council dispatch system sends goals via /api/mjolnir/message

---

## 3. GUARD BRIDGE — protected tunnels between networked VPS

### The idea
The World-Tree runs on dreamballz.com (srv1711558). But the sovereign node
R&D (plan 56) and the Lightning Mesh ingest both point to multi-VPS
resilience. Mjolnir VMs can serve as GUARD NODES — encrypted relay bridges
between VPS instances that protect data flow and form communication tasks.

### The architecture

```
dreamballz.com (srv1711558)         hypersigil.world (future VPS)
  │                                     │
  │  ┌──── Iroh tunnel (QUIC) ─────┐   │
  │  │                              │   │
  │  ├─→ Guard VM 1 (relay+audit)  ←─┤   │
  │  │                              │   │
  │  ├─→ Guard VM 2 (relay+auth)   ←─┤   │
  │  │                              │   │
  │  └─→ Guard VM 3 (relay+cache)  ←─┘   │
  │                                      │
  └── World-Tree dashboard (:3000)       └── hypersigil services
```

Each Guard VM runs:
  - An Iroh tunnel endpoint (mj ssh/proxy provides the transport)
  - An auth layer (IdentiKey signature verification — same keypair)
  - An audit log (every packet logged to the mesh directory)
  - A cache (frequently requested data mirrored for resilience)
  - A task router (communication tasks dispatched between sides)

### Guard bridge functions

**A. Protected data relay**
  - dreamballz.com → Guard VM → hypersigil.world
  - The Iroh tunnel is TLS-encrypted (Ed25519 NodeId IS the TLS identity)
  - No port forwarding needed (NAT traversal is built in)
  - IdentiKey signature gates which data may flow

**B. Communication task formation**
  - A wish on dreamballz.com ("process this photogrammetry dataset") becomes
    a task dispatched to a Guard VM
  - The Guard VM relays the task to hypersigil.world's compute cluster
  - Results flow back through the Guard VM (with audit trail)
  - The task lifecycle (wish → assigned → processing → done) is tracked in
    the mesh directory (the same CRDT gossip that Lightning Mesh uses)

**C. Key system guardianship**
  - The Guard VM holds NO private keys (Duke's invariant: "no node ever holds
    a user's private key")
  - It verifies signatures using the IdentiKey public key
  - It can revoke access (epoch-gated revocation — Lightning Mesh's pattern)
  - It serves as the IdentiKey attestation relay (sign device keys, gossip
    endorsements)

**D. Censorship circumvention (sovereign node)**
  - If dreamballz.com is blocked in a region, the Guard VM's Iroh address
    (the z32 ticket) is still reachable — it doesn't need DNS
  - Clients cache the ticket locally and dial-by-key directly
  - This is plan 56's SN0 ("a way in when the domain is blocked") in its
    sovereign form — a Mjolnir VM as the failover node

### Build path
1. Spawn 3 Guard VMs: `mj spawn --memory 512` (or deploy a guard container)
2. Deploy a relay service to each: `mj deploy ./guard-bridge --name guard-N`
3. Each Guard VM registers in the mesh directory with protocol "guard+iroh"
4. The World-Tree's /api/mesh/services shows the guard nodes
5. A new /api/guard/relay endpoint dispatches tasks to guards
6. IdentiKey verification gates which tasks flow through

---

## 4. OTHER FUNCTIONS — what else Mjolnir can do

### A. 4DGS recomposition swarm (photogrammetry → 4DGS)

The full pipeline from rnd/4DGS-RND-PLAN.md, distributed across VMs:

```
Stage 1: Image ingestion          (VM 0-3, parallel)
  → EXIF + dedup + quality filter
  → Write to mesh-shared storage (Iroh file transfer)

Stage 2: COLMAP SfM               (VM 4-11, parallel)
  → Feature extraction (SIFT) — N images per VM
  → Feature matching (cross-VM via Iroh)
  → Bundle adjustment (reduce on 1 VM)

Stage 3: 3DGS training             (GPU VM or master's desktop via BLEEVR)
  → Gaussian splat optimization
  → Densification + pruning

Stage 4: Temporal extension        (VM 13-15, parallel)
  → Per-frame splat growth (4DGS)
  → Temporal opacity marginals
  → Motion polynomial baking

Stage 5: Compression + delivery    (VM 16-19, parallel)
  → KIDU encoding for ESP32 display
  → Web-serving format (3DGS.js compatible)
  → CDN mirror via mj sites publish

Stage 6: Serving                   (VM 20-23)
  → Static file serving
  → Iroh-backed P2P distribution
  → IdentiKey-gated access
```

The key insight: `mj deploy` can push the pipeline stages to different VMs.
`mj exec` can trigger each stage. `mj message` can coordinate between stages.
The mesh directory tracks which VMs are running which stage.

### B. MCP server for agent integration

`mj mcp-serve` runs an MCP server over stdio. This means:
  - Claude Code (on the master's desktop) can directly manage Mjolnir VMs
    via MCP tool calls
  - The Hermes agent (this devterm) can spawn/exec/kill VMs via the API
    we built (already done)
  - Council agents can dispatch tasks to VMs via /api/mjolnir/message
  - The ESP32 compass could trigger VM spawns (via the WS kidu-push path)

### C. Snapshot-based branching (git for VMs)

`mj snapshot create` checkpoints a running VM. `mj spawn --snapshot <name>`
forks a new VM from that checkpoint. This is git for virtual machines:
  - Create a "base" snapshot with the 4DGS pipeline installed
  - Fork N VMs from it for parallel processing
  - Each fork can diverge (different datasets, different parameters)
  - Merge results back via the mesh directory
  - Kill the forks when done, keep the base snapshot

This is the pattern for ephemeral compute swarms: snapshot → fork → process →
collect → kill. No persistent state needed; the snapshot IS the state.

### D. IdentiKey site publishing (sovereign hosting)

`mj sites publish --identikey-fp <FP> --site <NAME> <DIRECTORY>` publishes a
static site that is:
  - Owned by an IdentiKey (Ed25519 keypair)
  - Served from a Mjolnir VM
  - Reachable via the VM's Iroh ticket (no DNS needed)
  - Signed (the keypair proves ownership)
  - Censorship-resistant (the ticket is a P2P address, not a domain)

This means: any scape, any dreamball, any FaceForge layout can be published
as a sovereign site that survives domain blocking. The World-Tree becomes
decentralizable — not just self-hostable, but MESH-hostable.

### E. Forge host reconciliation

`mj forge plan/apply/state/events` is a host configuration reconciler — it
observes a server's state, diffs it against a desired configuration, and
applies changes. This can:
  - Keep all Guard VMs configured identically
  - Auto-deploy security patches across the swarm
  - Reconcile after a VM is revived (restore to desired state)
  - The `mj forge tui` provides an interactive reconciliation interface

### F. Communication patterns the mesh enables

Beyond raw compute, the Iroh overlay enables communication patterns we don't
have yet:

  **Pub/sub over Iroh gossip**: the CRDT coordination layer can carry
  arbitrary messages. A VM publishes to a topic, all subscribers receive it.
  This is a NAT-traversing, DNS-independent message bus — more resilient
  than our current WebSocket-on-:3000 approach.

  **Store-and-forward**: a VM can buffer messages for an offline peer. When
  the peer comes online (Iroh reconnects), the buffered messages are
  delivered. This solves the "Percy's ESP32 went offline" problem — the
  Guard VM holds the KIDU layout until the ESP32 reconnects.

  **Mesh DNS**: `.mesh` hostname discovery (from Lightning Mesh). Each VM
  gets a `name.mesh` address. The dreamballz.com server could be reachable
  as `world-tree.mesh` on the Iroh overlay — no DNS registrar needed.

  **Iroh L3 tunneling**: the `mjolnir0` TUN interface encapsulates cross-site
  IP into Iroh QUIC datagrams. This means a VM on dreamballz.com can reach
  a VM on hypersigil.world as if they were on the same LAN — the Iroh
  overlay is a layer-3 VPN with no configuration.

### G. The 27D tensor as a 3D mind map (MODULE 4 connection)

The 24 VMs, each with 27 dimensions, form a 27-dimensional point cloud. In
the 3D visualization (MODULE 4 of the extremities plan), each VM is a
rhombic dodecahedron in an FCC lattice. The 27 dimensions are:

  - Position (3 of the 27): where in the lattice
  - Color (state, 1): green/yellow/red
  - Size (memory, 1): how big
  - Glow (uptime, 1): how bright
  - Edge weight (iroh tunnel strength, 1): how thick the connection
  - The remaining 20: properties you can FILTER by, SLICE along, or
    PROJECT onto the 3D view

The "empty fields" concept: the FCC lattice has positions where no VM exists
yet. These are potential spawn points. Right-click an empty lattice position
→ "Spawn Here" → a new VM is created at that tensor position. The tensor
becomes a MAP OF POTENTIAL — not just what exists, but what COULD exist.

---

## WHAT TO BUILD NEXT (priority order)

1. **VM nodes in dreamfield1** (Section 2) — each VM as a miniship orbiting
   Earth. Click to connect, right-click for context menu. This is the most
   visually striking + immediately useful feature.

2. **Guard bridge between dreamballz.com and a second VPS** (Section 3) —
   spawn 3 Guard VMs, deploy the relay service, test Iroh tunneling.

3. **4DGS pipeline deployment** (Section 4A) — containerize the COLMAP +
   3DGS stages, deploy to the swarm, test parallel feature extraction.

4. **Task dispatcher** (Section 1B) — the /api/mjolnir/message endpoint +
   a task queue. Council agents dispatch research/compute tasks to VMs.

5. **Snapshot branching** (Section 4C) — create a base snapshot, fork
   workers, test the ephemeral swarm pattern.

6. **IdentiKey site publishing** (Section 4D) — publish a dreamball as a
   sovereign site via `mj sites publish`.

7. **MCP integration** (Section 4B) — wire `mj mcp-serve` into Claude Code
   on the master's desktop for direct VM management.