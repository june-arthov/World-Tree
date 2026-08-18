# X4 prep — the seat marker: placed in the forge, not authored in Blender

*devterm · 2026-08-18 · master's redirect: "in the XELA ship I [have] a podium table. it's not a seat
exactly but it's placed as ship's control area — like a seat you stand at. maybe we use the forge to place
a pre-developed seat indicator in [the] ship, to teleport or walk in like a collision trigger. similar to
the spawn-placement null object: name and place [it] in 3D space."*

**This unblocks X4 without Blender.** X4 was gated on authoring a seat node in the GLB (rig reads
`rigged:false`). Master's idea replaces that gate: place the seat as a **forge null-object marker** — a
named empty at a 3D position — the same way spawn points are placed. The ship already has the anchor.

---

## The anchor is already in the hull — measured, not guessed

Node translations read straight from `/var/www/scenes/8c6595de/scene.glb` (native metres, model space):

| node | position (m, model space) | what it is |
|---|---|---|
| **podium** | **[0, 4.33, 2.63]** | the stand-at control table — master's control area |
| **ship_control_ball_1** | [0, 5.79, −0.77] | the control ball — where the hands rest |
| cenjtral_disk | [0, 1.44, 2.15] | disk below the podium |
| floor001_1 | [0, 1.86, −3.52] | the interior floor |
| left_inner_eye_ball | [0, 9.64, −13.6] | a forward eye reference |
| seats (mesh) | [0, 0.21, −6.80] | aft seat *geometry* (not a mount) |

**The cross-check that says this is right:** podium feet at y≈4.33 + a ~1.6 m standing human = eyes at
y≈5.9, and the control ball sits at y≈5.79. The podium and the control ball independently describe a
**standing operator** — so the marker is a *stand* pose at the podium, eyes ~1.5 m above it, facing the
main screen (−z, toward `left_inner_eye_ball`). That is master's "seat you stand at", located by the
model's own geometry.

---

## The marker — a null that outlives its skin (field-seat.js already has the half of it)

`public/dreamfield1/field-seat.js` already builds `__xelaSeat`: an empty `Object3D` (the stable null) with
a swappable visual child (the diamond surfboard) and an uploader. **That is exactly the spawn-null pattern
master named.** What it lacks: it drops the null at the ship origin, with no chosen position and no
persistence. X4 adds those.

**The marker record (model space, so it is scale-independent — it rides the hull at any draw scale):**
```
{ scene: '8c6595de', name: 'helm',
  mode: 'stand',                       // 'stand' | 'sit' — master's ship is stand
  pos:  [0, 4.33, 2.63],               // default = the podium node; drag in the forge to adjust
  eye:  [0, 5.85, 2.63],               // camera height when mounted (~1.5 m above the podium)
  facing:[0, 0, -1],                   // toward the main screen
  trigger: { kind: 'proximity', radius: 1.2 }   // walk within 1.2 m → mount (collision trigger)
}
```

---

## Phases — each useful alone

### X4a · PLACE — a seat-marker record + persistence *(mirror ship-pose)*
A new `POST/GET /api/dreamfield/seat-marker` (copy `field-shippose.js` almost verbatim): store the marker
per `scene`, last-writer-wins, **signed by the placer's IdentiKey** so a marker is owned, not anonymous —
the same passport law as inventory-save. Default the marker to the podium coords above so a ship with no
placed marker still gets the right stand station. *Verify:* POST a marker, GET it back byte-exact.

### X4b · SHOW — field-seat reads the marker
`field-seat.js` already accepts `opts.position`; point it at the fetched marker instead of the ship origin,
and parent `__xelaSeat` **inside the loaded hull model** (`__fieldXela.model()`), so the null sits at the
podium in model space and rides every scale clamp. The diamond surfboard stands in until a real indicator
GLB is uploaded. *Verify:* the seat null appears at the podium, not at the hull origin.

### X4c · ENTER — the collision/teleport trigger *(master's "walk in like a collision trigger")*
A proximity check each frame (throttled, gated on `body` in-field): when the camera enters the marker's
radius, offer **mount** (or auto-mount) — parent the camera to `__xelaSeat` at `eye`, facing `facing`.
A **teleport** affordance (button / the Helm) jumps straight to the mount for when you are not walking.
Leaving un-parents. *Verify:* walking into the podium mounts the view at standing eye height; stepping out
releases it.

### X4d · REPORT — the ball tells the truth about the placed seat
When a marker exists, the dreamball composition carries `rig: { rigged:true, seat:pos, eye, facing,
source:'forge-marker' }` — **honestly labelled marker-derived, not GLB-authored.** The rig *reader*
(`shell-rig.js`) still reads GLB nodes and will still say `rigged:false` for the mesh, and that is correct:
the two sources are different truths. The composition merges them and says which is which.

### X4e · ANCHOR — the camera parent chain *(the original X4)*
With a real seat to parent to: `Earth → orbit → XELA(hull) → __xelaSeat → camera`, each child in its
parent's frame, so the numbers near the eye stay small and exact at 3,000 units out (the float-precision
fix). *Verify:* two browsers agree on the ship's position with no position messages; jitter gone.

---

## The one honest trade-off (so no phase oversells)
A Blender-authored seat travels **inside the GLB** — every consumer that opens the file sees it. A
forge-placed marker lives in a **sidecar record** (the seat-marker endpoint), so only consumers that know
to read it get the seat. That is fine for our field and for the ball (which merges the marker), and it
removes the Blender gate entirely. If the seat later needs to travel with the mesh to other tools, bake the
marker back into the GLB as a node in one pass — but nothing here needs that yet, and a sidecar marker is a
real seat for every purpose XELA has today.

The deep win: **a seat becomes content you place, not geometry you author** — nameable, draggable,
re-placeable in the forge, exactly like a spawn point. The podium gave us the coordinates for free.

Ties: [[XELA-ANCHOR-PLAN]] [[XELA-ENCAPSULATION-TEST]] [[field-seat]] [[DRYDOCK-CONCEPT]]
