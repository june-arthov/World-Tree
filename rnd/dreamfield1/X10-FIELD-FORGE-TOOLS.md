# X10 — TOOLS TO SPREAD ACROSS DREAMFIELD + FORGE + INVENTORY
*(Fable · 2026-09-03 · dreamfield1 · master: "x10 ideas on tools, spread across dreamfield and forge and
assets in inventory, dreamball composition tools in dreamfield, to load in and place somewhere in space")*

One through-line: the forge is where assets are *made*; the dreamfield is where they *live*. These ten tools
make the dreamfield a placement + composition front-end, so an asset flows **inventory → load → place in
space → compose → mint → round-trip back to forge** without leaving the sky. Every tool is grounded in code
that already exists; the "new" column is the delta.

---

## 1. THE INVENTORY DECK — the asset shelf in space
A floating panel that lists everything you own — forge scenes, dreamballs, `public/live/*` GLBs — each with a
thumbnail, its true `sizeM`, and a live scale preview before you drop it.
- **Reuse**: `/scenes/<id>/scene.glb`, `public/live/*.glb`, `field-seat.js` `loadFile`, `sizeM`.
- **New**: a deck HUD that resolves an asset id → GLB URL + `sizeM` + preview clone.

## 2. CROSSHAIR DROP — look to place
A camera ray with a ghost preview of the asset at true scale; tap to commit, drag to re-aim. The "place
somewhere in space" verb.
- **Reuse**: `df1-forge-space.js` ray, `setupClickRaycast` (vm-scouts).
- **New**: ghost preview + `autoScale(sizeM)` at the cursor's distance.

## 3. FIELD GIZMO — transform in space
The forge's translate/rotate/scale handles, live on any placed asset. This is the *manual scale tool* from
`UNIVERSAL-ASSET-SCALE.md`, made real.
- **Reuse**: `vendor/TransformControls.js` (already vendored for the forge).
- **New**: bind it to the field camera + place/confirm gesture.

## 4. SCALE CARD — truth, not a guess
Every selected asset shows true `sizeM`, drawn size, clamp factor, and the lexicon registers
(km / R⊕ / LD / AU / sacred cubits) — plus a "reset to true" button that clears the view override.
- **Reuse**: `FieldLexicon.speak()`, `field-xela.js` `clampFactor` honesty.
- **New**: the card UI + the `viewScale` override field.

## 5. DREAMBALL COMPOSER — mint in space
Group several placed assets into a layer, set a `look`, and mint a new dreamball *from the field itself* — so
the dream is composed where it will live, not in a separate window.
- **Reuse**: `POST /api/forge/dreamball` (composition), `field-xela.js` reading a ball's `look`.
- **New**: the composition UI + mint call with live pose baked in.

## 6. ANCHOR SNAPPING — authored landing points
Assets snap to each other at their authored anchors (SEAT / EYES / CANOPY / dock / hearth): place a character
onto a ship's seat, an island onto a ship's dock.
- **Reuse**: `miniship.js` `VOCAB` + `resolveAnchors`.
- **New**: snap logic + anchor markers shown at placement time.

## 7. CONTEXT SCALE SWITCH — true / readable / manual
One tap re-scales the selected asset between the three modes — the `autoScale(sizeM, realm, context, family)`
from `UNIVERSAL-ASSET-SCALE.md`, exposed on the gizmo.
- **Reuse**: `field-lexicon.js` `FRAMES` + `convert()`.
- **New**: implement `autoScale()` + the three-way toggle.

## 8. BEAM / ANCHOR SPAWNER — the vertical placement
The million-mile beam from `REAL-SPACE-SCALE-AND-MILLION-MILE-BEAM.md`: place an anchor at your geolocation,
emit the beam up the surface normal, spawn a learning node at the top.
- **Reuse**: `baliPos`/`ll()`, `field-voyage.js` `dropBeacon`, scout teachings.
- **New**: beam geometry + geolocation-keyed shared anchors.

## 9. ORBIT & FORMATION PLACEMENT — place in motion
Instead of free-floating, drop an asset *into an orbit* around Earth (or any body) or into a formation
(sphere / ring / line / wedge).
- **Reuse**: `field-orbits.js`, `formationSlot()` (vm-scouts), `meshIpToSphere`.
- **New**: a "place in orbit/formation" mode that assigns orbit params or a slot.

## 10. ROUND-TRIP EXPORT — field back to forge
Select placed assets, export their *current* pose + scale + composition back to the forge as an editable
scene — the field as a placement front-end, the forge as the detail editor. The loop closes.
- **Reuse**: forge scene save, `stampWorldScale()`, `sizeM`.
- **New**: a field→forge bridge that writes a composition the forge opens.

---

## ORDER OF BUILD (dependency-respecting, smallest first)

1. **#7 autoScale** — everything else consumes it.
2. **#4 Scale Card** — needs only autoScale + lexicon.
3. **#1 Inventory Deck** — read-only, unlocks #2.
4. **#2 Crosshair Drop** — needs #1 + #7.
5. **#3 Field Gizmo** — needs #2.
6. **#5 Dreamball Composer** — needs #2 + #3 (multi-select).
7. **#6 Anchor Snapping** — needs #2 + miniship anchors.
8. **#9 Orbit/Formation** — independent, reuses formationSlot.
9. **#8 Beam Spawner** — independent, from the REAL-SPACE doc.
10. **#10 Round-Trip Export** — needs #2 + #3 + #5.

All ten are additive and client-side (plus one POST for #5/#10); none touches the live `/dreamfield/` line.
