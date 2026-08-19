# The camera layer stack — one onion grammar for seats, cameras, teleports, and HUDL

*devterm · 2026-08-19 · master's frame: the seat markers "are like camera layer assignment position points,
in relation to center of origin, both forward and backward kinematic, parented to layer 0 — the base
IdentiKey node. Then camera layer 2 is head… up the list all the standardised camera systems (Metroid
Prime, 3rd person), then location sub-cameras of teleportations to addresses. This is somehow related to
the aepinoia onion — omni-spherical layer systems — where we augment spherical / planar UI HUDL modules
for UI/UX, media, and websockets."*

**The insight: a camera rig is a layer stack in the same grammar as everything else on this box.** aepinoia
(media layers), devterm-layers (UI panels), env-layers (skydome) all speak *show · order · blend · radius*.
A camera rig speaks *parent · position · kinematic · mode* — the same idea (an ordered stack of nodes
composited from a root outward), applied to where the eye is. X4a builds the first real layers of it.

---

## The stack (built: `server/services/camera-rig.js`, `GET/POST /api/dreamfield/camera-rig/:scene`)

| layer | kind | what it is | parented to |
|---|---|---|---|
| **0** | `origin` | **the base IdentiKey node** — identity IS the root. A signed placement stamps the verified pub/name here. | — (the root) |
| **1** | `seat` | a position marker — XELA's **podium** `[0, 4.33, 2.63]`, a *stand-at* control station. **IK** (placed backward, toward the hull). | 0 |
| **2** | `head` | the eye, relative to the seat. **FK** off the seat. | 1 |
| **3+** | `mode` | standardised camera systems: **first-person (Metroid-Prime)**, **third-person chase**, orbit, fixed. | 2 |
| any | `teleport` | a sub-camera bound to an **address** — a scene id or a **12-digit friend address** (friendcode.js) — jump-to. | any |

The parent field can only reference an *earlier* layer, so the chain is a **DAG rooted at the origin** and
can never cycle. Forward kinematic (FK) = a layer sits in its parent's frame; inverse kinematic (IK) = a
layer is solved toward a target (the seat toward the podium). Each layer names which it is.

**Proven live:** the default rig for scene `8c6595de` returns origin→seat(podium)→head→first-person; a
placed override stores third-person + a teleport layer (address `e806cf45`) at `ver 1`; reset restores the
default. Self-test green (DAG chain, capped, addresses cleaned, always rooted).

---

## Why this is the onion, not a new system

- **Same shape.** The onion composites media layers from the outside in; the camera rig composites transform
  layers from the origin out. Both are an ordered stack of typed nodes with per-layer properties, both
  serialise to plain JSON, both are placed not authored.
- **Same identity spine.** Layer 0 is the IdentiKey base node — the *same* Ed25519 identity that signs the
  bus, the forge mint, inventory-save, and the skroll board. Your rig is yours because its root is your key.
- **Same teleport addresses.** A teleport layer points at an address — a scene id or the 12-digit friend
  address the friendcode system already derives. Jumping the camera to a place and finding a friend's corner
  are the *same lookup*.

## Where it augments HUDL (spherical + planar UI/UX, media, websockets)
The rig produces, each frame, a **head pose** (layer 2 resolved through the chain). That pose is the natural
origin for two HUDL surfaces master named:
- **spherical** — an omni HUD wrapped on a sphere around the head (the onion's radius layers), for ambient
  media / presence.
- **planar** — flat HUDL panels (hudl-kit's CINEMA/PLAY/BUILD tiers) docked to the head's forward.

A camera **mode** switch (first ↔ third) is just a HUDL tier change wearing a camera hat — which is why the
same grammar drives UI, media, and (over the ui-layouts / bus transports already built) websocket-shared
state. One stack, many surfaces.

---

## Phases from here (X4 continues)
- **X4a · THE STACK** ✅ *built* — `camera-rig.js`, the layer record, default = podium seat, signed origin.
- **X4b · FIELD READS IT** — `field-seat.js` fetches the rig, places `__xelaSeat` at layer 1 inside the hull
  model, mounts the head (layer 2) as the camera parent. (spec: [[XELA-X4-SEAT-PREP]] X4b)
- **X4c · ENTER** — the seat's proximity trigger (walk-in / teleport) mounts the camera. (X4c)
- **X4d · MODES** — a HUDL control cycles layer-3 camera modes (first ⇄ third ⇄ orbit), Metroid-Prime style.
- **X4e · TELEPORT** — teleport layers jump the camera to scene ids / friend addresses; the anchor chain
  `Earth → orbit → XELA → seat → head` keeps the near-eye numbers exact at 3,000 units.

**The deep win master named:** seats, cameras, teleports, and HUD are not four systems — they are **layers in
one onion**, rooted at your identity, placed like spawn points, shared over the transports already built.

Ties: [[XELA-X4-SEAT-PREP]] [[XELA-ANCHOR-PLAN]] [[DEVTERM-UI-COMPOSITIONS]] aepinoia/onion.js · hudl-kit.js
· friendcode.js · identikey.js
