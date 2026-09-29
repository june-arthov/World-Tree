# MJOLNIR EXTREMITIES — R&D Plan: VM Properties, Tensor Mind Map, Hypersigil Composing, Poem Memory, 27-Dimensional Field

*Compiled 2026-09-01 by the devterm agent. A living plan for exploring the full
extremities of what Mjolnir can achieve, with UI/UX for every dimension.*

---

## WHAT MJOLNIR CAN DO (the full command surface)

28 distinct capabilities, grouped into 7 clusters:

### 1. VM Lifecycle (spawn → kill)
- `mj spawn` — create a VM (memory, snapshot, connect flags)
- `mj list` — enumerate running VMs (JSON: id, state, ticket, guest_ip, iroh_node_id, web_url, generation)
- `mj info <ID>` — detailed VM info (resources, timing, connection, iroh node)
- `mj kill <ID>` — destroy a VM (or `--all`)
- `mj reboot <ID>` — reboot guest in place (recover wedged VM)
- `mj retire <ID>` — retire stranded VM to state=failed (stops auto-resume)
- `mj revive <ID>` — revive failed VM back to running
- `mj forget <ID>` — permanently dispose of failed VM (soft-delete rootfs to @trash)
- `mj message <ID> <JSON>` — send payload into VM (wakes dormant VM)

### 2. Connectivity (dial-by-key, NAT traversal)
- `mj connect <ID>` — interactive shell (VM id → gateway WebSocket, ticket → P2P)
- `mj ssh <ID>` — SSH over Iroh tunnel
- `mj proxy <ID>` — TCP proxy over Iroh (for ssh ProxyCommand)
- `mj url <ID>` — get the web gateway URL
- `mj ticket get` — fetch connection ticket (--wait blocks for PTY readiness)
- `mj ticket decode/encode` — convert between iroh JSON and compact z32 ticket

### 3. Snapshots (checkpoint/restore)
- `mj snapshot create <ID> <NAME>` — checkpoint a running VM (--compact to reclaim)
- `mj snapshot list` — list all snapshots
- `mj snapshot show <NAME>` — snapshot metadata
- `mj snapshot rm <NAME>` — delete a snapshot
- Spawn from snapshot: `mj spawn --snapshot <NAME>`

### 4. Deployment
- `mj deploy <PATH>` — deploy an app source tree (tar+gzip → POST /api/deploy)
- `mj domain set/rm/ls` — bind custom domains to deployed apps or IdentiKey sites
- `mj sites publish` — publish a directory as an IdentiKey-owned public site
- `mj sites keygen` — generate an Ed25519 keypair (same as our IdentiKey!)

### 5. Identity
- `mj login` — authenticate with Mjolnir identity provider
- `mj status` — show current auth + config status
- `mj sites keygen` — generate IdentiKey keypair (Ed25519, base58 fingerprint)

### 6. Host Administration
- `mj server setup` — bootstrap a fresh Linux server with Mjolnir
- `mj server deploy` — deploy code to the server
- `mj server status/logs/restart/start/stop` — manage the mjolnir service
- `mj server shell` — remote IEx console
- `mj server ssh` — SSH into the server
- `mj server networking` — VM networking status (TAPs, NAT, forwarding)
- `mj server build-agent` — rebuild guest agent

### 7. Infrastructure
- `mj doctor` — diagnose VM/host health (--fix to repair)
- `mj storage` — disk usage (whole-disk + per-area: base/vms/snapshots/trash)
- `mj trash` — soft-deleted VMs (list + restore within GC window)
- `mj config set` — set config values
- `mj config profiles` — list profiles
- `mj forge plan/apply/state/events/hosts/tui` — host config reconciler
- `mj mcp-serve` — MCP server over stdio (for Claude Code integration)

---

## THE 27-DIMENSIONAL TENSOR

Each Mjolnir VM node has 27 properties we can represent as a tensor:

```
DIMENSIONS (27):
  [identity]
  0  vm_id           UUID
  1  iroh_node_id    Ed25519 public key (mesh identity)
  2  owner_id        UUID (who owns this VM)
  3  ticket          z32 P2P address (dial-by-key)

  [state]
  4  state           running | pending | failed | stopped
  5  generation      int (how many times respawned)
  6  pty_ready       bool (shell available)
  7  shell_ready     bool
  8  uptime          seconds since boot

  [network]
  9  guest_ip        10.x mesh IP (Iroh-derived)
  10 web_url         https://{ticket}.vm.worldtree.network
  11 hypervisor      cloud-hypervisor | other
  12 iroh_tunnel     bool (NAT traversal active)

  [resources]
  13 memory_allocated MB
  14 memory_used     MB (if available)
  15 vcpus           int
  16 disk_used       GB
  17 base_image      ubuntu-24.04 | other

  [mesh]
  18 mesh_services   count (services this VM hosts)
  19 mesh_peers      count (connected peers)
  20 spatial_tensor  4x4 sub-tensor (if this VM runs the tensor engine)

  [lifecycle]
  21 snapshot_count  int
  22 has_snapshot    bool
  23 custom_domain   string | null
  24 deployed_app    string | null

  [identity layer]
  25 identikey_fp    base58 fingerprint (if VM has IdentiKey)
  26 hypersigil      { tonal, bija, glyph } (derived from IdentiKey)
  27 poem_node       memory node ID (if VM hosts a poem connectome)
```

### THE RHOMBIC DODECAHEDRAL CLUSTER

The 27 dimensions map to a 3D lattice — the rhombic dodecahedron is the
Voronoi cell of the FCC (face-centered cubic) lattice, which is the diamond
lattice's dual. Each VM is a node in this lattice; the 12 faces of the
rhombic dodecahedron represent the 12 nearest-neighbor connections.

The cluster visualization:
- Each VM = a rhombic dodecahedron positioned at its 10.x mesh coordinate
- Face color = state (green=running, yellow=pending, red=failed)
- Size = resource allocation (memory + vcpus)
- Glow = uptime (brighter = older)
- Edges = Iroh tunnels between VMs (the mesh connections)
- The 27 dimensions are the 27 properties you can adjust via sliders/fields

---

## THE UI/UX PLAN — 7 MODULES

### MODULE 1: VM Properties Panel (adjustable fields)

For each VM, a properties panel with sliders, number fields, dropdowns, and
toggle buttons for every adjustable dimension:

```
┌──────────────────────────────────────────────┐
│ ⚡ VM f9eb045b — Properties                   │
│                                                │
│ IDENTITY                                       │
│   ID: f9eb045b-8ffa-4a53-99db-e5450660913b     │
│   Iroh Node: 6b2837318df2… [copy]               │
│   Owner: bfd22745-3ca8-44da-8cca-916092684262  │
│   Ticket: pcwdqccp6ehu… [copy] [connect]        │
│                                                │
│ STATE                          [● running]      │
│   Generation: 13               [- 13 +]        │
│   PTY Ready: ✓                [toggle]          │
│   Uptime: 39h 12m              [display]        │
│                                                │
│ NETWORK                                         │
│   Guest IP: 10.220.233.9       [copy]           │
│   Web URL: https://pcwd…       [open ↗]         │
│   Iroh Tunnel: ✓               [toggle]         │
│                                                │
│ RESOURCES                                       │
│   Memory: ████████ 1024 MB     [slider 128-8192]│
│   vCPUs: ██ 2                   [slider 1-8]    │
│   Disk: 1.3 GB                 [display]        │
│   Base Image: ubuntu-24.04 ▼    [dropdown]      │
│                                                │
│ LIFECYCLE                                       │
│   Snapshots: 0                 [create ▼]      │
│   Custom Domain: —             [set ▼]          │
│   Deployed App: —              [deploy ▼]      │
│                                                │
│ ACTIONS                                        │
│   [▶ Connect] [⌘ Exec] [⟳ Reboot] [✕ Kill]    │
│   [📸 Snapshot] [📤 Message] [🔍 Info]         │
└──────────────────────────────────────────────┘
```

Right-click context menu: Connect, Exec, Snapshot, Reboot, Retire, Forget, Kill.

### MODULE 2: Hypersigil Composer (media upload + layer stack)

Like FaceForge's layer stack, but for composing Hypersigils:

```
┌──────────────────────────────────────────────┐
│ ✶ Hypersigil Composer                         │
│                                                │
│ IDENTITY                                        │
│   IdentiKey: Somnio8 (pub: a3f2…) [load]       │
│   Tonal: 🦉 Owl                [regenerate]     │
│   Bija: x7k3m2                 [copy]           │
│   Glyph: [canvas preview]      [export KIDU]    │
│                                                │
│ LAYER STACK (like FaceForge)                    │
│   ▸ Layer 0: Base Color     [👁] [opacity ▓▓▓] │
│   ▸ Layer 1: Tonal Glyph    [👁] [opacity ▓▓▓] │
│   ▸ Layer 2: Bija Pattern   [👁] [opacity ▓▓▓] │
│   ▸ Layer 3: Poem Memory    [👁] [opacity ▓▓▓] │
│   [⇪ Upload Media] [🜃 Add Web Layer]            │
│                                                │
│ MEDIA UPLOAD                                    │
│   [drag image/audio/video here]                 │
│   Supported: PNG, JPG, GIF, WEBM, MP3, WAV     │
│   → auto-converts to KIDU for device display    │
│                                                │
│ EXPORT                                          │
│   [💾 Save to Harness] [📤 Push to VM]         │
│   [🎨 Export Sigil PNG] [🎞 Export KIDU Anim]   │
└──────────────────────────────────────────────┘
```

Right-click on a layer: Upload, Duplicate, Delete, Blend Mode, Send to VM.

### MODULE 3: Poem Memory System (time + identity)

Each VM can host a memory node — the poem connectome:

```
┌──────────────────────────────────────────────┐
│ 🏺 Poem Memory — VM f9eb045b                  │
│                                                │
│ TIME                                           │
│   Created: 2026-07-04 04:35                    │
│   Last Active: 2026-09-01 08:28                │
│   Memory Age: 59 days                          │
│   Timeline: [────────●─────────]  [scroll]    │
│                                                │
│ IDENTITY                                        │
│   Node ID: poem-f9eb045b                       │
│   Linked IdentiKey: Somnio8                    │
│   Hypersigil: 🦉 Owl / x7k3m2                  │
│                                                │
│ MEMORY GRAPH                                    │
│   Nodes: 142  Synapses: 387  Hubs: 8          │
│   [◉ Open in SkyGraph 3D ↗]                   │
│   [🏺 Open Palace Walk ↗]                     │
│                                                │
│ MEMORY STREAM                                   │
│   ▸ 08:28 VM rebooted by devterm4               │
│   ▸ 04:17 Percy field patrol completed          │
│   ▸ 02:30 Spatial tensor lock achieved          │
│   [+ Add Memory] [🔍 Search]                    │
└──────────────────────────────────────────────┘
```

### MODULE 4: SkyGraph 3D Mind Map (27D tensor field)

A 3D visualization of ALL VMs as a rhombic dodecahedral cluster:

```
                    ◇ running VMs
                   / | \
                  ◇──◇──◇  (rhombic dodecahedra)
                 / | \ | \
                ◇──◇──◇──◇
                 \ | / | /
                  ◇──◇──◇
                   \ | /
                    ◇

  Each ◇ = a VM node with 27 properties
  Edges = Iroh tunnels (mesh connections)
  Colors = state (green/yellow/red)
  Size = resources
  Glow = uptime

  Click a node → opens MODULE 1 (VM properties)
  Right-click → context menu (connect/exec/snapshot/kill)

  Controls:
    drag = orbit the cluster
    wheel = zoom
    click = select VM
    shift+drag = pan
    VR button = enter immersive mode (grab nodes)
```

The 3D field uses the existing `nodegraph.js` engine (already in the codebase)
with `foldergraph-core.js` as the node model. Each VM becomes a node with 27
dimensions of userData. The lattice is laid out as an FCC cluster (each VM at
its 10.x mesh coordinate, scaled to the visualization).

### MODULE 5: Tensor Indicators (aspect sliders + number fields)

Below the 3D field, a tensor control bar with sliders for each of the 27
dimensions. Group into 7 clusters (identity, state, network, resources, mesh,
lifecycle, identity layer). Each slider adjusts the visualization:

```
┌──────────────────────────────────────────────┐
│ TENSOR CONTROLS                                │
│                                                │
│ IDENTITY    [ID ▓▓▓] [Iroh ▓▓▓] [Owner ▓▓▓]    │
│ STATE       [Gen ▓▓▓] [Uptime ▓▓▓] [Ready ▓▓▓] │
│ NETWORK     [IP ▓▓▓] [URL ▓▓▓] [Tunnel ▓▓▓]    │
│ RESOURCES   [Mem ▓▓▓] [CPU ▓▓▓] [Disk ▓▓▓]     │
│ MESH        [Svcs ▓▓▓] [Peers ▓▓▓] [Tensor ▓▓▓]│
│ LIFECYCLE   [Snap ▓▓▓] [Domain ▓▓▓] [App ▓▓▓]  │
│ IDENTITY    [Key ▓▓▓] [Sigil ▓▓▓] [Poem ▓▓▓]  │
│                                                │
│ DISPLAY                                         │
│   Layout: ○ Rhombic Dodec  ○ FCC  ○ Force      │
│   Color by: State ▼  Size by: Memory ▼          │
│   Glow: Uptime ▼   Edges: Iroh ▼               │
│                                                │
│ FILTER                                          │
│   Show: ☑ Running  ☑ Pending  ☐ Failed          │
│   Min Memory: [0 ────● 512 ──── 8192] MB       │
│   Min Uptime:  [0 ──● 1h ─────── 100h]         │
└──────────────────────────────────────────────┘
```

### MODULE 6: Right-Click Pulldown Features

Every VM node in the 3D field + every entry in the VM list has a right-click
context menu with nested pulldowns:

```
Right-Click on VM node:
├── ▶ Connect
│   ├── Web Shell (open URL)
│   ├── SSH (copy command)
│   └── Proxy (copy ProxyCommand)
├── ⌘ Execute
│   ├── Quick Commands ▼
│   │   ├── uname -a
│   │   ├── df -h
│   │   ├── free -m
│   │   ├── ps aux
│   │   └── uptime
│   └── Custom Command... (prompt)
├── 📸 Snapshot
│   ├── Create... (prompt name)
│   ├── List
│   └── Restore from... ▼
├── ⟳ Lifecycle
│   ├── Reboot
│   ├── Retire
│   ├── Revive
│   └── Forget (permanent)
├── 📤 Deploy
│   ├── Deploy App... (prompt path)
│   ├── Set Domain... (prompt)
│   └── Publish Site... (prompt)
├── 🔑 Identity
│   ├── View IdentiKey
│   ├── Submit to Mesh
│   └── Generate Hypersigil
├── 🏺 Memory
│   ├── View Poem Node
│   ├── Add Memory
│   └── Open Palace
├── ✶ Hypersigil
│   ├── Compose (open Module 2)
│   ├── Export KIDU
│   └── Push to Device
├── 📊 Info (detailed)
└── ✕ Kill
```

### MODULE 7: Empty Fields of the Tensor (the 27D void)

The "empty fields" concept: the 27-dimensional tensor has positions where NO
VM exists yet. These are empty lattice points — potential VMs waiting to be
spawned. The 3D field shows them as ghost nodes (wireframe dodecahedra):

```
  ● = running VM (solid)
  ○ = empty lattice point (potential VM, wireframe)
  ✕ = failed VM (red wireframe)

  Right-click on an empty point:
  ├── ✦ Spawn Here (creates VM at this lattice position)
  ├── 📸 Spawn from Snapshot ▼
  ├── 📤 Deploy to This Point...
  └── 🔗 View Connections (shows which VMs would connect)
```

This is the "empty fields" concept — the 27D tensor isn't just a display of
what exists, it's a MAP of what COULD exist. Each empty lattice point is a
potential VM with a specific 10.x IP, a potential IdentiKey, a potential
hypersigil. The user can spawn into any empty field, filling that tensor
position.

---

## BUILD ORDER

1. MODULE 1 (VM Properties Panel) — extend devterm-mjolnir.js with a properties
   drawer that opens when a VM is selected. Sliders, number fields, dropdowns.
   Right-click context menu.

2. MODULE 4 (SkyGraph 3D Mind Map) — new file using nodegraph.js +
   foldergraph-core.js. Renders all 23 VMs as rhombic dodecahedra in a 3D
   cluster. Click → open MODULE 1. Right-click → context menu.

3. MODULE 5 (Tensor Indicators) — control bar below the 3D field. 27 sliders
   grouped into 7 clusters. Display filters (layout, color, size, glow, edges).

4. MODULE 6 (Right-Click Pulldowns) — nested context menus on every node.
   Quick commands, snapshot management, deploy, identity, memory.

5. MODULE 2 (Hypersigil Composer) — layer stack with media upload. Derives
   tonal/bija/glyph from IdentiKey. Exports KIDU. Pushes to VMs.

6. MODULE 3 (Poem Memory System) — time-based memory per VM. Linked to the
   poem connectome. Memory stream + graph view.

7. MODULE 7 (Empty Fields) — ghost nodes in the 3D lattice. Right-click to
   spawn into empty tensor positions. The tensor as a MAP of potential.

---

## SERVER API EXTENSIONS NEEDED

```
GET  /api/mjolnir/vms          — list (DONE)
POST /api/mjolnir/spawn        — spawn (DONE, add --snapshot flag)
POST /api/mjolnir/connect      — connect (DONE)
POST /api/mjolnir/exec         — exec (DONE)
POST /api/mjolnir/reboot       — reboot (DONE)
POST /api/mjolnir/kill         — kill (DONE)
POST /api/mjolnir/deploy       — deploy (DONE)

GET  /api/mjolnir/info/:id     — detailed info (DONE)
GET  /api/mjolnir/doctor       — health (DONE)

NEW NEEDED:
GET  /api/mjolnir/snapshots         — list all snapshots
POST /api/mjolnir/snapshot/create  — create snapshot {id, name}
POST /api/mjolnir/snapshot/restore — spawn from snapshot {snapshot}
POST /api/mjolnir/snapshot/rm      — delete snapshot {name}
GET  /api/mjolnir/storage          — disk usage
GET  /api/mjolnir/trash            — soft-deleted VMs
POST /api/mjolnir/revive           — revive failed VM {id}
POST /api/mjolnir/retire           — retire VM {id}
POST /api/mjolnir/forget           — forget VM {id}
POST /api/mjolnir/message          — send JSON payload to VM {id, payload}
GET  /api/mjolnir/domains          — list custom domains
POST /api/mjolnir/domain/set       — set domain {app, domain}
POST /api/mjolnir/domain/rm        — remove domain {app}
GET  /api/mjolnir/tensor           — the 27D tensor (all VM properties)
GET  /api/mjolnir/lattice          — empty lattice points (potential VMs)
POST /api/mjolnir/sites/publish    — publish IdentiKey site {path, site, fp}
POST /api/mjolnir/sites/keygen     — generate IdentiKey keypair
```

---

## EXISTING SYSTEMS THAT FEED IN

- `nodegraph.js` — the 3D node-graph engine (renders spheres + links in THREE)
- `foldergraph-core.js` — the node model (state lifecycle: wish→folder→built→learned)
- `hypersigil.js` — deterministic IdentiKey derivation (tonal/bija/glyph)
- `identikey.js` — Ed25519 keygen + signing (same as mj sites keygen)
- `skygraph3d/index.html` — existing 3D folder-VR (the base for MODULE 4)
- `poem-connectome/build.js` — memory graph renderer
- `devterm-mjolnir.js` — the HUD panel (already built, MODULE 1 extends it)
- `mesh-register.js` — mesh directory registration
- `spatial-bridge.js` — the 4x4 tetrahedral tensor (sub-tensor of the 27D)