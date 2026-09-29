# THE DREAMFORGE IN SPACE — a localized forge, anchored over Bali, halfway to the Moon

*R&D plan · drafted 2026-08-26 · master ("a Crow" 🐦) · executor Fable*

Master's ask, verbatim intent: place a **localized forge out in space**, anchored as a pin over
Bali at the radius of halfway-to-the-Moon, with a **ray of light** emanating from the Earth through
Bali to that radius, and a **"pinkey"** — a pink Dream Seed in space — that, when planted, brings
the `/forge/` menus, modules, tools, UI/UX into the dreamfield **with multiplayer consistency**.

This is not a new system. It is the moment the three things we already built — the tether, the
Dream Seed, and the Forge — become one place. This doc grounds the concept in what exists, names
the hard problems honestly, and lays out the phases.

---

## 1 · What already exists (this is NOT greenfield)

| Piece | Where | Status |
|-------|-------|--------|
| **The tether** | dreamfield1 `index.html` — `baliPos`, `HALFWAY = MOON_DIST*0.5`, tether line `[baliPos, halfwayPos, moonPos]` | ✅ live |
| **The anchor point** | `halfwayPos = baliPos + moonDir * HALFWAY` — the XELA ship already sits there | ✅ live |
| **The Dream Seed** | `farmforge/lib/dreamseeds.js` — drop/pickup, server-authoritative single-owner transfer | ✅ live |
| **The Forge UI** | `public/forge/index.html` — `#drxr-menubar`, `#outliner`, `#toolbar`, properties editor | ✅ live |
| **The Dreamforge entry** | `/dreamforge/` — one account, one memory, two surfaces (Plan 21) | ✅ live |
| **The asset bridge** | `df3-inventory.js` — forge balls render in the field | ✅ live |
| **Multiplayer** | `forge-relay.js` (forge room) + `field-crew.js` (field room) | ✅ live, separate rooms |

The anchor, the seed, and the forge all exist. What's missing is **the place that fuses them** —
and the honest answer to the scale problem that has been deferred until now.

---

## 2 · The concept, made precise

### The anchor — a real, computable position

Bali is `{lat: -8.525464, lon: 115.256483}`. In dreamfield3's scale (R = 6371 scene units, the
true Earth radius), the Moon sits at `MOON_DIST = 384400` units, so **halfway is 192200 units**
from Earth's centre along the Bali direction.

```
anchor = normalize(baliPos) * (R + 192200)     // ~198,571 units from centre
```

The **ray of light** is the line from Earth's centre, through Bali, out to the anchor — the same
tether dreamfield1 already draws, extended to the forge's radius. It is the *axis* of the whole
thing: a visible "this is where the forge lives" beam that any traveler can see from anywhere.

### The "pinkey" — a pink Dream Seed that plants the forge

The pinkey is a **Dream Seed** (reusing `dreamseeds.js` verbatim) whose carried item is the forge
itself — a `{ kind: 'forge', ... }` payload. Planting it at the anchor is the ceremony that
**materializes the forge UI** at that location. The seed mechanic already gives us the hard part
for free: server-authoritative single-owner transfer, so exactly one forge exists, and it can be
picked up and re-planted (the forge is *portable* — a thing you carry, not a fixed building).

### The forge, localized

The forge's UI (`#drxr-menubar`, `#outliner`, `#toolbar`, properties) is a **DOM overlay**, not a
3D object. "Localizing" it means: when a traveler is within the forge's radius (a few hundred
units of the anchor), the forge UI mounts; when they leave, it unmounts. The forge is a *place you
stand in*, not a page you navigate to.

---

## 3 · The hard problems (named honestly, not hand-waved)

### P1 — The scale boundary (the one we've been deferring)

The forge is metre-scale; the field is 63.71 km units. `server/index.js:66` already warns that
mixing them "put peers inside the Earth." The forge-in-space resolves this *by location, not by
conversion*: the forge is a **local pocket** at the anchor — a metre-scale island floating in
kilometre-scale space, exactly like `df3-inventory.js`'s "shelf" already does for balls. The
traveler flies to the anchor, then *enters* the pocket, and inside it the forge is metre-scale
and the forge's own multiplayer room (`world-tree-forge`) applies.

### P2 — Two multiplayer rooms, one place

The forge room (`world-tree-forge`) and the field room (`world-tree-field`) are separate. A
traveler standing at the forge-in-space is in the *field* room, but the forge's co-editing
(`forge-transform`, `forge-select`, `forge-cursors`) lives in the *forge* room. The bridge: when
you enter the forge pocket, you join the forge room; when you leave, you rejoin the field room.
This is the "full-stack multiplayer consistency" master asked for — one traveler, two rooms,
switched by proximity, not by navigation.

### P3 — The forge UI is a desktop tool, not a HUD

`#drxr-menubar` is a top bar; `#outliner` is a right panel; `#toolbar` is a bottom bar. In a 3D
field these need to become a **spatial HUD** — the same DOM, but mounted as an overlay that
appears when you're in the pocket, and (ideally) billboarded in 3D so it reads as "the forge's
control surface" rather than "a webpage floating in space."

### P4 — The pinkey's payload

A Dream Seed carries `{ type, name, data, seedKind, mp }`. The forge seed needs a new `seedKind`
(`forge`) and a `data` payload that names the forge's modules to mount. This is a *vocabulary
addition*, not a new system — same shape as the `ball` noun in `DREAMFORGE-LAYERS-X10.md`.

---

## 4 · Phases

Ordered so each is useful alone, and nothing waits on a decision that hasn't been made.

**P1 · The anchor + the ray.** Place the forge anchor at `normalize(baliPos) * (R + 192200)`,
draw the ray from Earth through Bali to it (reuse the tether line, extended). A visible, findable
"the forge lives here" beam. No UI yet — just the place.

**P2 · The pinkey (forge seed).** Add `seedKind: 'forge'` to `dreamseeds.js`'s `SEED_KINDS`, with
a pink hue. Planting it at the anchor materializes a forge marker. Server-authoritative single
owner, portable, re-plantable — the forge is a thing you carry.

**P3 · The localized forge UI.** When a traveler is within the forge pocket's radius, mount the
forge's DOM UI (`#drxr-menubar` + `#outliner` + `#toolbar`) as a spatial overlay; unmount on
leave. This is the "bring the forge's menus/modules/tools into the field" moment.

**P4 · Multiplayer consistency.** Entering the pocket joins `world-tree-forge`; leaving rejoins
`world-tree-field`. The forge's co-editing (transform/select/cursors) works inside the pocket,
and the field's presence (beacons/roster) works outside. One traveler, two rooms, switched by
proximity.

**P5 · The game.** "How to make a game of making the most awesome game ever" — the forge-in-space
becomes the *goal*: travelers find the ray, fly to the anchor, plant the pinkey, and the forge
materializes. The Dream Seed economy (MP, single-owner transfer) makes the forge itself a
contested, portable prize. This is where the R&D becomes a game.

---

## 5 · What I am deliberately NOT doing

- **Not converting scales.** The forge stays metre-scale inside its pocket; the field stays
  kilometre-scale outside. The boundary is *location*, not a unit conversion.
- **Not merging the two rooms.** They stay separate; proximity switches between them.
- **Not rebuilding the forge UI.** It's already built; I mount it, I don't rewrite it.
- **Not a new seed system.** The pinkey is a `seedKind` addition to `dreamseeds.js`, not a
  parallel mechanic.

---

## 6 · The one-line test

> A traveler flies to the ray, plants the pinkey, and the forge materializes — and a second
> traveler, arriving later, sees the *same* forge, edits the *same* objects, and the *same* ball
> they make appears in the field. One forge, one place, one multiplayer, one identity.
