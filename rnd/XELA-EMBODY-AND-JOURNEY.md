# XELA — the journey to the ship, and embodying it as a seeing agent

*devterm · 2026-08-20 · master, from dreamfield1: "I see nothing yet… can I not see the XELA ship because
it's behind me? …bring more of the forge UI/UX tools into the BUILD-button module to teleport across the
dreamfield… entering XELA needs to be more bold… can you embody this ship like an NPC/MCP and look through
[an] eye-camera / binocular / OpenXR view, and get feedback on where the user is in relation to the ship
and the planet."*

## First, the honest diagnosis of "I see nothing" (measured)
Not a sign-in, not behind you, not an editor camera. **XELA is a distant speck.** The field starts the
camera near Bali (Earth surface, `R = 100u`), and the ship sits at the vantage `halfwayPos` — **~3,000u out**
toward the Moon (HALFWAY = MOON_DIST·0.5 ≈ 192,200 km ≈ 3,017u at 1u = 63.71 km) — drawn at the 0.4u view
clamp. A 0.4u object at 3,000u subtends ~0.008° — invisible. Nothing was broken; the ship was just far away.

## Shipped now (field-seat.js) — the bold journey + "where am I"
- **🛸 fly to XELA** — one bold, always-visible button (48px, cyan, `data-tier-keep`, bottom-right) that
  flies the camera to 4u off the hull, facing it, via the field's own `__dfFly` — so the ship fills the
  view instead of being a speck. It is **adaptive**: far → *fly to XELA*; within 8u → *🪑 board XELA*;
  seated → *🚪 leave seat*. One control carries the whole journey.
- **relation readout** — a live line under the button: `🛸 XELA <dist> · 🜨 alt <km>`, so you always know
  where you are relative to the ship and the planet. (master's "feedback on where the user is".)
- boarding still tightens the near-clip so the sub-unit bridge renders, and drag looks around the seat.

## The RnD — bigger asks, mapped to what exists

### A · BOLDER ENTRY (largely shipped, more to do)
The journey button is the bold entry. Next: a **screen-space beacon/arrow** pointing to XELA when it is
off-screen or a speck (like a waypoint marker), so you can find it before flying. The golden halo
(`__xelaRing`) already marks the berth but is itself invisible at 3,000u — a HUD-space marker fixes that.

### B · EMBODY XELA AS A SEEING AGENT (NPC / MCP) — the real vision
The camera-layer stack (rnd/CAMERA-LAYER-STACK.md) already makes the ship's **head (layer 2)** a real
`Object3D` eye. Embodiment = let something *look through that eye*:
- **You** inhabit it — boarding already parents the view to the head. A **binocular / zoom** mode is a
  camera FOV narrowing on the head (a layer-3 'mode'); an **OpenXR** view parents the XR dolly to the head
  (index.html already moves `dfDolly` on `sessionstart` — the seam exists).
- **An agent** inhabits it — Merlin is the only real-AI bot here (`/api/merlin/vision` takes an image).
  "Embody as NPC/MCP" = render the head's view to an offscreen buffer, hand that frame to `merlin/vision`,
  and let Merlin *report what XELA sees* (a seeing agent, not a canned NPC). The MCP angle: expose the
  head-camera frame + the relation readout as an MCP resource so an external agent can look through XELA's
  eye and answer "what is off the port bow." **Blocked on the Anthropic credit P0** (Merlin is down).
- The seat's IdentiKey origin (layer 0) means an embodied XELA has an **identity** — it sees *as someone*.

### C · FORGE TOOLS IN THE BUILD-BUTTON MODULE + TELEPORT ACROSS THE FIELD
Master wants the forge's UI/UX placement tools in the field's BUILD tier, and teleport across the dreamfield.
This is **X4e teleport-to-address** made general: a `teleport` camera layer already carries an address (a
scene id or a 12-digit friend address). The build: a BUILD-tier panel that lists teleport targets (waypoints,
other ships, friend corners) and flies/teleports there via the same `__dfFly`/`__dfTarget` lever `flyToXELA`
uses. Placing a new waypoint = the forge null-object placement master already described for the seat — one
grammar (rnd/XELA-X4-SEAT-PREP.md) for seats, cameras, and teleport waypoints alike.

## Honest limits
- Being *inside* the bridge at 0.4u depends on the near-clip fix; a true walkable interior at 1:1 metres is
  a separate scene, not the field speck.
- Embodied-agent vision needs Merlin (credit P0). The head-camera-to-image plumbing can be built now; the
  *seeing* waits on the key.
- Teleport-to-friend-address is discovery/placement, not a private tunnel (friendcode.js is a doorway).

Ties: [[CAMERA-LAYER-STACK]] [[XELA-X4-SEAT-PREP]] [[XELA-ANCHOR-PLAN]] [[DEVTERM-UI-COMPOSITIONS]]
