# XELA encapsulation → dreamball → inventory — round-trip studied and exercised

*devterm · 2026-08-18 · master imported XELA as forge scene `8c6595de` "to test the encapsulation system
as a dreamball scene, to then load / save to inventory." This is that test, run and measured.*

**Headline: the chain works end to end, and the encapsulation is faithful — but the import still has no
authored seat, so it is show-ready, not fly-ready.** Same X4 reality, now confirmed on a fresh import.

---

## The three legs, each measured (not assumed)

### 1. Encapsulation ✅ — scene `8c6595de` is a faithful XELASHIP capsule
Read from `/var/www/scenes/8c6595de/manifest.json` + the GLB itself:
- **identity:** name `XELASHIP`, author `wt1nu3xkhsrg`, GLB **1.86 MB**, `model/gltf-binary`, HTTP 200
- **geometry:** 20 meshes, 150,294 triangles, 20 named nodes, 21 materials
- **worldtree stamp** (the encapsulation metadata): `metersPerUnit: 1`, `sizeM: 52.223`,
  `dims 43.77 × 20.77 × 52.22 m`, stamped `2026-07-22T20:23:07Z` — the real ship's true metres, carried.
- named parts: `ext_body, front_glass, interior, LARG_MAIN_SCREEN_1/2, podium, cenjtral_disk,
  ship_control_ball_1, under_boosters, left_inner_eye_ball, seats, booths_display_fishtanks…`

### 2. Dreamball ✅ — minted, round-tripped, look carries the real GLB
`POST /api/forge/dreamball` (open — maker signature optional) with the composition mirrored byte-for-shape
on the proven X2 mint. **Verified by response fields, not the status code** (the X2 lesson: a 200 once
accepted `objects: 0`):
- **fingerprint `3f5j7v5YCeVoVBNuzBVwnkVPn5S3L92Q7bfo5Abhpg8L`** · `objects: 1` · `scene_id: 8c6595de`
- `GET /:fp/verify` → `{ ok: true, hadEd25519: true }`
- `GET /:fp/composition` → name round-trips; `object.look = 8c6595de`
- **`look.asset`** = `{ model/gltf-binary, hash FsSxvMGzDnufs5cBRF8h5hAZUqJcc3GbD9C9ovhcV5fE, size 1861036,
  url dreamballz.com/scenes/8c6595de/scene.glb }` — the encapsulation carried the real mesh into the look
  slot; the composition is metadata only (512 KB cap), meshes stay in the GLB.

### 3. Inventory — the signed owner leg, master's hand (correctly)
`POST /api/inventory { pub, name, ts, sig, ball }` — owner-only, signature over `'inventory-save'|ts`,
name-derives-from-key (the passport law). **Confirmed the gate is real:** an unsigned save → **HTTP 400**.
The forge already wires this: the drxr menu → "Save this composition" → `saveBall()` →
`Identikey.sign('inventory-save')` → POST. So the save is master's browser action with master's key — not
something this console can or should forge. That boundary is the point, not a gap.

---

## The honest finding — still no seat (X4)
The rig reader (`GET /api/assets/shell?pool=scenes&name=8c6595de/scene.glb`) reports **`rigged: false`,
`seat: null`**, only `thrust: [under_boosters]` inferred. The `seats` node is **geometry, not a mount
point** — a mesh named "seats", not an empty locator marking where the pilot sits. So this capsule is
perfect for **showing** the ship (X3 already loads a hull this way) but cannot be **flown**: parenting a
camera needs a seat to parent to. The minted ball records this truthfully —
`rig: { rigged:false, seat:null, note:'0 rig roles across 20 meshes; seats is geometry not a mount' }` —
rather than shipping a guessed seat, because a confident wrong seat puts the pilot inside the hull and only
fails once someone is wearing it (the standing rule, same as refusing a guessed dome vector).

---

## What master can do now
- **Load it:** `dreamballz.com/dreamfield1/?ball=3f5j7v5YCeVoVBNuzBVwnkVPn5S3L92Q7bfo5Abhpg8L` — field-xela.js
  (X3) resolves the ball → its GLB and shows this capsule, with the same fallback + honest caption.
- **Save it to inventory:** in the forge, open this composition and use **Save** (drxr menu → "Save this
  composition") — it signs with your IdentiKey and shelves it under your name. This console cannot sign for you.
- **To make it flyable (X4):** author a **seat** empty in Blender on the XELA hull (a locator node named
  `seat`, plus `eyes`/`facing`), re-export, re-encapsulate. Then the rig reader returns a real mount and the
  anchor/camera-parent work has something to bind to. That Blender step is master's hand — the one gate.

Ties: [[XELA-ANCHOR-PLAN]] [[DRYDOCK-CONCEPT]] [[field-seat]] the jellybean rig (7/7 authored) is the worked
example of what a seated capsule looks like.
