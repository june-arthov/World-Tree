# GOLDEN THREAD — the spatial architecture of the World-Tree

*R&D · 2026-09-06 · the single page every agent (myscape, dreamfield1, the devterms) builds against, so they can work their side without re-deriving coordinates, scale, identity or graph shape. This is the "meet / relate / share" spine, named once.*

---

## The one sentence

Every thing in this system is a node at a **spatial address**, and that address is the same everywhere — a myscape, a friend's scape, a Mjolnir scout ship, a GPS point, the Earth itself all answer "where" in one language, measured with one stick, joined by one graph, signed with one key.

## The five contracts

**1. ADDRESS — one way to say "where I am."**
A DreamField Address is either a geopose or a real GPS point:

```
geopose   { dfa: 1, anchor: "scape:world-tree", pose: { position: { x, y, z } } }   // field units
gps       { dfa: 1, anchor: "gps:51.5074,-0.1278", lat: 51.5074, lon: -0.1278, altKm: 0 }
```

`dfa:1` = geopose in field units (Earth R = 100). GPS is a first-class alternative — the same address, expressed in lat/lon. `field-spatial.js` bridges them (below).

**2. SCALE — one measuring stick (the field-lexicon).**

```
1 field unit  = 63.71 km        (mean Earth radius 6371 km / 100 units)
Earth radius  = 100 units
FIELD_UNITS_PER_METER = 100 / 6371000
```

Declared once, never re-derived. Every agent normalizes through it: a GPS distance (haversine) and a field distance (`fieldDist`) are the same quantity in two units.

**3. GRAPH — one shape for relationships.**

`{ nodes: [{ id, kind, label }], edges: [{ from, to, type }] }`

Used identically by doors (relations), foldergraph (containment), place-graph (what's planted where), lineage (what forked from what), presence (who's here). "Meet / relate / share" are three edge types over the same nodes.

**4. IDENTITY — one sovereign key.**

IdentiKey (Ed25519). VMs carry `owner_id`, dreamballs are signed, delegations are signed grants. "Who owns this node" and "who may enter this scape" are the same identity graph.

**5. PRESENCE — one answer to "who's here."**

The roster (who's in the room) + placements (who placed what). Already the forge's co-edit + the Scene Capsule's presence layer. "Share" = entering a live room whose state is this fold.

## The reference frame — Earth

dreamfield1 is the shared field: **Earth at the origin**, the 7 altitude bands as the ladder, every node holding a position + bearing relative to Earth.

```
band ladder (altitude above surface):  0 ground · 100 km Kármán · 400 km orbit ·
6371 km marble (1 R⊕) · 35786 km geostationary · 384400 km cislunar · 1e6 km deep
```

A GPS point maps INTO this frame via `gpsToField`; a field point maps OUT via `fieldToGps`. A node's "where" is always a band + a bearing, so "you are in the marble band, Earth fills 53°" and "your scape is 6371 km up" are the same readout.

## The flows

- **PLANT** — give your scape an address (geopose or GPS). `forgePlaceInField()` already stamps it; the address layer already carries it.
- **MEET** — `field-spatial.nearest(places, lat, lon, radius)` = "whose scape is within reach"; `mixture()` = "who is actually here." Proximity in field units or in km, bridged.
- **RELATE** — a door, a lineage link, a delegation grant = an edge in the same graph.
- **SHARE** — the invite key + the presence layer + the kinded-store fold = a live shared room; media exchange is the forge's co-edit.

## The GPS↔field bridge (the missing piece, now shipped)

```
gpsToField(lat, lon, altKm) -> { x, y, z }   // geocentric field units (y = north pole, matching the scouts' sphere)
fieldToGps(x, y, z)         -> { lat, lon, altKm }
```

These live in `field-spatial.js` and match the EXISTING spherical mapping the VM scouts already use (`meshIpToSphere`), so a GPS-planted scape lands exactly where a scout with that coordinate lands — one mapping, not two.

## Who owns what (so the devterms can split the work)

| side | owns | builds against |
|---|---|---|
| myscape (profile / closet / buddy) | the personal node + the private closet | ADDRESS + GRAPH + IDENTITY — the closet is ALREADY BUILT: `/api/mirror` (psych map, 9 domains, client-side AES-GCM, signed list, no public read) + `/api/hypersigil` (astro persona, public PII-free) + `Identikey.deriveKey` (the bot's key). Build the black-mirror UX over those, don't re-derive them. |
| dreamfield1 (avatar helmet-ships) | the shared frame + the moving nodes | SCALE + the reference frame + ADDRESS |
| identity hat (Limen / devterm3) | IDENTITY + the closet privacy + invite grants | IDENTITY + DELEGATION |
| game-dev (Kimi) | the myscape UX + the hero arc | ADDRESS + GRAPH + the card's 6 scores |
| Mjolnir (Duke) | the physical fleet (VMs → scouts) + the mesh directory | ADDRESS (VM guest_ip → field position) + IDENTITY (owner_id) |

## Where it lives

- Scale + bridge: `public/dreamfield1/field-lexicon.js`, `field-spatial.js` (`gpsToField`/`fieldToGps`/`haversineKm`/`nearest`/`mixture`), `dreamfield1-graticule.js` (bands)
- Address: `public/forge/index.html` `forgePlaceInField()` + `layers.address`; `server/services/inventory.js` `validateBall` (dfa:1)
- Graph: `server/services/door-registry.js` (`/api/doors/graph`), `foldergraph.js`, `place-graph.js` (`/api/inventory/places`), `ball-resolve.js` (`walkLineage`)
- Presence: `server/ws/kinded-store.js` (`foldPresence`), `public/farmforge/lib/forge-presence.js`
- Identity: `server/services/identikey.js`, `delegation.js` (LX-D), the mesh (`mesh-register.js`, Mjolnir)
- **Meet** (the atlas): `server/services/places.js` (`/api/places/near` = `field-spatial.nearest` + `mixture`, `POST /api/places/plant` signed) — the field-spatial P4 data source
- **See** (the mycelia): `field-mycelia.js` (typed spline strands + direction/distance/angle), `field-mycelia-render.js` (THREE mount + raycast `pick`/`readout`), `field-resolve.js` (GPS/scout/anchor → field position)
- **Share** (the invite): `field-invite.js` (scope:'scape' statement + grant check + URL), `server/services/grant-check.js` (the WS join gate), `server/ws/handler.js` join-room (invite-only scapes)
- **Become** (the hero arc): `public/farmforge/lib/hero-arc.js` (stage/level/next threshold over the card's 6 scores), wired into `server/services/card.js` (`heroArc` field)
- **The one-call greeting**: `field-survey.js` (`survey()` = who am I + who's near + what's next, composed)
- **The composition proof**: `tools/golden-thread-e2e.js` (`npm run golden-thread`) — GPS → field → reach → mycelia → survey → hero → invite in one flow

## The end-to-end flow (now executable)

plant a scape at GPS → `/api/places/plant` → in the atlas → `/api/places/near` ("who's near") → `field-resolve` (field position) → `field-mycelia` (the relationships drawn) → `field-survey` (the greeting) → `hero-arc` (the next threshold) → a signed `scope:'scape'` delegation + the room gate (`grant-check`) lets a friend in.

## Security doctrine (applied everywhere a mutation touches a path/process)

sanitize the id (`safeName`/`safeId`), rate-limit the mutation (30/min/IP), cap the resource, keep reads open for the fleet. Applied to `mjolnir-api.js`, `mesh-register.js`, `places.js`, `closet`(the Mirror) — the myscape.fun spam-spray lesson, generalized.
